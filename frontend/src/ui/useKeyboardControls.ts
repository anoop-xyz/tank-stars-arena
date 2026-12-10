import { useEffect } from 'react';
import { WEAPONS } from '@shared';
import { net } from '@/net/client';
import { useAim } from '@/store/aim';
import { useDisplay, useSession } from '@/store/session';
import { sound } from '@/audio/sound';

export function canAct(): boolean {
  const { room, playerId } = useSession.getState();
  return (
    !!room && room.phase === 'playing' && room.currentTurn === playerId &&
    !useAim.getState().firing && !useDisplay.getState().animating
  );
}

/** Pick the next ready weapon in `dir` from the current one. */
export function cycleWeapon(dir: 1 | -1) {
  const { room, playerId } = useSession.getState();
  if (!room || !playerId) return;
  const cds = room.tanks[playerId].cooldowns;
  const aim = useAim.getState();
  let i = WEAPONS.findIndex((w) => w.id === aim.weaponId);
  for (let n = 0; n < WEAPONS.length; n++) {
    i = (i + dir + WEAPONS.length) % WEAPONS.length;
    if (!cds[WEAPONS[i].id]) {
      aim.set({ weaponId: WEAPONS[i].id });
      sound.select();
      return;
    }
  }
}

export function useKeyboardControls(toggleMenu: () => void, menuOpen: boolean) {
  useEffect(() => {
    const held = new Set<string>();

    const onDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        toggleMenu();
        return;
      }
      if (menuOpen || !canAct()) return;
      const aim = useAim.getState();
      const fine = e.shiftKey ? 0.2 : 1;
      const k = e.key.toLowerCase();
      switch (k) {
        case 'arrowleft':
          aim.set({ angleDeg: aim.angleDeg + fine });
          break;
        case 'arrowright':
          aim.set({ angleDeg: aim.angleDeg - fine });
          break;
        case 'arrowup':
          aim.set({ power: aim.power + fine });
          break;
        case 'arrowdown':
          aim.set({ power: aim.power - fine });
          break;
        case 'a':
        case 'd':
          if (!e.repeat && !held.has(k)) {
            held.add(k);
            net.startMove(k === 'a' ? -1 : 1);
          }
          break;
        case 'q':
          if (!e.repeat) cycleWeapon(-1);
          break;
        case 'e':
          if (!e.repeat) cycleWeapon(1);
          break;
        case ' ':
        case 'enter':
          if (!e.repeat) net.fire();
          break;
        default: {
          const n = Number(e.key);
          if (Number.isInteger(n) && e.key !== ' ') {
            const w = WEAPONS[n === 0 ? 9 : n - 1];
            const { room, playerId } = useSession.getState();
            if (w && room && playerId && !room.tanks[playerId].cooldowns[w.id]) {
              aim.set({ weaponId: w.id });
              sound.select();
            }
          } else return;
        }
      }
      e.preventDefault();
    };

    const onUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (held.delete(k)) {
        if (held.size === 0) net.stopMove();
        else net.startMove(held.has('a') ? -1 : 1);
      }
    };
    const onBlur = () => {
      held.clear();
      net.stopMove();
    };

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
      net.stopMove();
    };
  }, [toggleMenu, menuOpen]);
}
