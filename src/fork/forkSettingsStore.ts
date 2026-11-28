/**
 * Settings for the features this fork adds (memory, MCP servers, spoken replies, actions).
 * Kept in their own persisted store so the upstream app settings stay untouched.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface ForkSettings {
  /** The assistant can save facts and sees what it saved in every chat of the same persona. */
  memoryEnabled: boolean;
  /** Replies are read aloud when they finish. */
  speakReplies: boolean;
  /** Speech rate, 0.3 (slow) to 1.0 (fast). */
  speechRate: number;
  /** Calendar and email draft tools are offered to the model. */
  actionsEnabled: boolean;
}

interface ForkSettingsState extends ForkSettings {
  update: (patch: Partial<ForkSettings>) => void;
}

export const DEFAULT_FORK_SETTINGS: ForkSettings = {
  memoryEnabled: true,
  speakReplies: false,
  speechRate: 0.5,
  actionsEnabled: true,
};

export const useForkSettings = create<ForkSettingsState>()(
  persist(
    set => ({
      ...DEFAULT_FORK_SETTINGS,
      update: patch => set(patch),
    }),
    {
      name: 'fork-settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ update: _update, ...settings }) => settings,
    },
  ),
);
