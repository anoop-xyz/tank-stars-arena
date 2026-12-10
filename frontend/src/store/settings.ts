// Persisted player preferences (localStorage).

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Quality = 'low' | 'medium' | 'high';
export type AimGuide = 'short' | 'long';

interface SettingsState {
  name: string;
  volume: number; // 0..1
  muted: boolean;
  quality: Quality;
  screenShake: boolean;
  aimGuide: AimGuide;
  seenTutorial: boolean;
  set: (patch: Partial<Omit<SettingsState, 'set'>>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      name: '',
      volume: 0.8,
      muted: false,
      quality: 'high',
      screenShake: true,
      aimGuide: 'short',
      seenTutorial: false,
      set: (patch) => set(patch),
    }),
    { name: 'tsa-settings', version: 1 },
  ),
);

export const particleScale = () => ({ low: 0.35, medium: 0.65, high: 1 })[useSettings.getState().quality];
