/**
 * Persona memory: short facts the assistant saved, kept per persona (project). Chats outside a
 * project share the general scope.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { generateId } from '../../utils/generateId';

export const GENERAL_SCOPE = 'general';
/** Facts kept per persona. The oldest is dropped past this, so the prompt stays small. */
export const MAX_MEMORIES_PER_SCOPE = 50;
export const MAX_MEMORY_LENGTH = 300;

export interface Memory {
  id: string;
  text: string;
  createdAt: string;
}

interface MemoryState {
  memories: Record<string, Memory[]>;
  add: (scope: string, text: string) => Memory | null;
  remove: (scope: string, id: string) => boolean;
  clear: (scope: string) => void;
  list: (scope: string) => Memory[];
}

export const scopeFor = (projectId?: string | null): string => projectId || GENERAL_SCOPE;

export const useMemoryStore = create<MemoryState>()(
  persist(
    (set, get) => ({
      memories: {},
      add: (scope, raw) => {
        const text = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_MEMORY_LENGTH);
        if (!text) return null;
        const existing = get().memories[scope] ?? [];
        const duplicate = existing.find(m => m.text.toLowerCase() === text.toLowerCase());
        if (duplicate) return duplicate;
        const memory: Memory = { id: generateId(), text, createdAt: new Date().toISOString() };
        set(state => ({
          memories: { ...state.memories, [scope]: [...existing, memory].slice(-MAX_MEMORIES_PER_SCOPE) },
        }));
        return memory;
      },
      remove: (scope, id) => {
        const existing = get().memories[scope] ?? [];
        if (!existing.some(m => m.id === id)) return false;
        set(state => ({ memories: { ...state.memories, [scope]: existing.filter(m => m.id !== id) } }));
        return true;
      },
      clear: scope =>
        set(state => {
          const { [scope]: _dropped, ...rest } = state.memories;
          return { memories: rest };
        }),
      list: scope => get().memories[scope] ?? [],
    }),
    { name: 'fork-persona-memory', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
