// The local player's aim. Written by the HUD, keyboard and pointer; read by
// the scene (turret, preview arc) and sent to the server as intents.

import { create } from 'zustand';
import { DEFAULT_WEAPON_ID } from '@shared';

interface AimState {
  angleDeg: number;
  power: number;
  weaponId: string;
  firing: boolean; // fire sent, waiting for the server's shot
  set: (patch: Partial<Pick<AimState, 'angleDeg' | 'power' | 'weaponId' | 'firing'>>) => void;
}

export const useAim = create<AimState>((set) => ({
  angleDeg: 50,
  power: 60,
  weaponId: DEFAULT_WEAPON_ID,
  firing: false,
  set: (patch) =>
    set((s) => ({
      ...patch,
      angleDeg: clamp(patch.angleDeg ?? s.angleDeg, 0, 180),
      power: clamp(patch.power ?? s.power, 0, 100),
    })),
}));

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, Math.round(v * 10) / 10));
}
