/**
 * Drafts the assistant made. Nothing leaves a draft until the person approves it on the card in
 * the chat: an email opens in their mail app ready to send, an event is added to their calendar.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { generateId } from '../../utils/generateId';

export interface EmailDraft {
  kind: 'email';
  to: string[];
  cc: string[];
  subject: string;
  body: string;
}

export interface EventDraft {
  kind: 'event';
  title: string;
  /** ISO 8601. */
  start: string;
  end: string;
  location?: string;
  notes?: string;
  allDay?: boolean;
}

export type DraftStatus = 'pending' | 'approved' | 'discarded' | 'failed';

export type Draft = (EmailDraft | EventDraft) & {
  id: string;
  status: DraftStatus;
  error?: string;
  createdAt: string;
};

/** Drafts older than the newest this many are dropped. */
const MAX_DRAFTS = 200;

interface DraftsState {
  drafts: Record<string, Draft>;
  add: (draft: EmailDraft | EventDraft) => Draft;
  setStatus: (id: string, status: DraftStatus, error?: string) => void;
  update: (id: string, patch: Partial<EmailDraft> | Partial<EventDraft>) => void;
}

export const useDrafts = create<DraftsState>()(
  persist(
    set => ({
      drafts: {},
      add: input => {
        const draft = { ...input, id: generateId(), status: 'pending', createdAt: new Date().toISOString() } as Draft;
        set(state => {
          const kept = Object.values(state.drafts)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            .slice(-(MAX_DRAFTS - 1));
          return { drafts: { ...Object.fromEntries(kept.map(d => [d.id, d])), [draft.id]: draft } };
        });
        return draft;
      },
      setStatus: (id, status, error) =>
        set(state => (state.drafts[id] ? { drafts: { ...state.drafts, [id]: { ...state.drafts[id], status, error } } } : state)),
      update: (id, patch) =>
        set(state =>
          state.drafts[id]?.status === 'pending'
            ? { drafts: { ...state.drafts, [id]: { ...state.drafts[id], ...patch } as Draft } }
            : state,
        ),
    }),
    { name: 'fork-action-drafts', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** The tool result names its draft so the chat card can find it: "[draft:<id>]". */
export const draftTag = (id: string) => `[draft:${id}]`;
export const draftIdIn = (content?: string): string | null => content?.match(/\[draft:([^\]\s]+)\]/)?.[1] ?? null;
