// Local player profile: chosen tank paint and battle record (localStorage).

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SKINS, getSkin } from '@shared';

interface ProfileState {
  skin: string;
  wins: number;
  losses: number;
  /** Keys of matches already counted, so a reload can't double-count. */
  counted: string[];
  setSkin: (id: string) => void;
  record: (key: string, won: boolean) => void;
}

export const useProfile = create<ProfileState>()(
  persist(
    (set, get) => ({
      skin: 'cobalt',
      wins: 0,
      losses: 0,
      counted: [],
      setSkin: (id) => {
        if (isUnlocked(id, get().wins)) set({ skin: id });
      },
      record: (key, won) => {
        const s = get();
        if (s.counted.includes(key)) return;
        set({
          wins: s.wins + (won ? 1 : 0),
          losses: s.losses + (won ? 0 : 1),
          counted: [...s.counted, key].slice(-50),
        });
      },
    }),
    { name: 'tsa-profile', version: 1 },
  ),
);

export const isUnlocked = (id: string, wins: number) => wins >= getSkin(id).unlockWins;

/** Skins unlocked by the given win count that weren't unlocked at wins - 1. */
export const newlyUnlocked = (wins: number) => SKINS.filter((s) => s.unlockWins === wins && wins > 0);

// Keep several open tabs in step (they share one localStorage record).
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'tsa-profile') void useProfile.persist.rehydrate();
  });
}
