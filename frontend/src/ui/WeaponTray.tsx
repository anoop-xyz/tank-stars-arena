import { useEffect, useRef, useState } from 'react';
import { WEAPONS, type WeaponDef } from '@shared';
import { useAim } from '@/store/aim';
import { sound } from '@/audio/sound';

function stats(w: WeaponDef): string {
  if (w.kind === 'repair') return `Heals ${w.heal} HP`;
  if (w.kind === 'dirt') return 'No damage, builds terrain';
  if (w.kind === 'split' || w.kind === 'airstrike') return `${w.childCount} × ${w.childDamage} dmg`;
  const n = w.projectiles > 1 ? `${w.projectiles} × ` : '';
  return `${n}${w.baseDamage} dmg · ${w.radius}px blast`;
}

export function WeaponTray({ cooldowns, disabled }: { cooldowns: Record<string, number>; disabled: boolean }) {
  const weaponId = useAim((s) => s.weaponId);
  const set = useAim((s) => s.set);
  const [hover, setHover] = useState<WeaponDef | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the selected weapon scrolled into view (keyboard switching).
  useEffect(() => {
    listRef.current?.querySelector('.weapon.selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [weaponId]);

  const shown = hover ?? WEAPONS.find((w) => w.id === weaponId)!;

  return (
    <div className="weapon-tray panel-glass">
      <div className="weapon-info">
        <b>{shown.name}</b>
        <span className="muted">{stats(shown)}</span>
        <span className="weapon-desc">{shown.description}</span>
      </div>
      <div className="weapon-list" ref={listRef}>
        {WEAPONS.map((w, i) => {
          const cd = cooldowns[w.id] ?? 0;
          return (
            <button
              key={w.id}
              className={`weapon ${w.id === weaponId ? 'selected' : ''} ${cd ? 'cooling' : ''}`}
              disabled={disabled || cd > 0}
              onClick={() => {
                sound.select();
                set({ weaponId: w.id });
              }}
              onPointerEnter={() => setHover(w)}
              onPointerLeave={() => setHover(null)}
              aria-label={`${w.name}${cd ? `, ready in ${cd} turns` : ''}`}
            >
              <span className="weapon-icon">{w.icon}</span>
              {i < 10 && <span className="weapon-key">{(i + 1) % 10}</span>}
              {cd > 0 && <span className="weapon-cd">{cd}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
