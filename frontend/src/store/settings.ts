// Persisted player preferences (localStorage).

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { BotDifficulty } from '@shared';

export type Quality = 'low' | 'medium' | 'high';
export type AimGuide = 'short' | 'long';
export type HomeMode = 'bot' | 'quick' | 'friend';

interface SettingsState {
  name: string;
  volume: number; // 0..1
  muted: boolean;
  quality: Quality;
  screenShake: boolean;
  aimGuide: AimGuide;
  seenTutorial: boolean;
  /** Last mode picked on the home screen. */
  mode: HomeMode;
  difficulty: BotDifficulty;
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
      mode: 'bot',
      difficulty: 'normal',
      set: (patch) => set(patch),
    }),
    { name: 'tsa-settings', version: 1 },
  ),
);

export const particleScale = () => ({ low: 0.35, medium: 0.65, high: 1 })[useSettings.getState().quality];
