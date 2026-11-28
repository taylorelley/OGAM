/**
 * Draft-then-approve tools. The model can draft an email or a calendar event; the tool only saves
 * the draft and says it is waiting for the person. The card in the chat does the rest on Approve.
 */
import type { ToolExtension } from '../../services/tools/extensions';
import type { ToolCall, ToolDefinition, ToolResult } from '../../services/tools/types';
import { useForkSettings } from '../forkSettingsStore';
import { textToolHint, toOpenAISchema } from '../memory/memoryExtension';
import { forkToolsUsable } from '../toolAvailability';
import { draftTag, useDrafts, type EmailDraft, type EventDraft } from './draftsStore';

export const DRAFT_EMAIL = 'draft_email';
export const DRAFT_EVENT = 'draft_calendar_event';

const TOOLS: ToolDefinition[] = [
  {
    id: DRAFT_EMAIL,
    name: DRAFT_EMAIL,
    displayName: 'Draft an email',
    icon: 'mail',
    summary: 'Writes an email for you to check and send.',
    description:
      'Draft an email. It is NOT sent: the user reviews it and sends it from their mail app. Use when the user asks to write, send or reply to an email.',
    parameters: {
      to: { type: 'string', description: 'Recipient addresses, comma separated', required: true },
      subject: { type: 'string', description: 'Subject line', required: true },
      body: { type: 'string', description: 'Plain-text body', required: true },
      cc: { type: 'string', description: 'Cc addresses, comma separated' },
    },
  },
  {
    id: DRAFT_EVENT,
    name: DRAFT_EVENT,
    displayName: 'Draft a calendar event',
    icon: 'calendar',
    summary: 'Prepares an event for you to add to your calendar.',
    description:
      'Draft a calendar event. It is NOT added until the user approves it. Times are ISO 8601 with the user\'s UTC offset, e.g. 2026-03-04T15:00:00+01:00. Use get_current_datetime first if you do not know today\'s date.',
    parameters: {
      title: { type: 'string', description: 'Event title', required: true },
      start: { type: 'string', description: 'Start, ISO 8601', required: true },
      end: { type: 'string', description: 'End, ISO 8601 (defaults to one hour after start)' },
      location: { type: 'string', description: 'Where' },
      notes: { type: 'string', description: 'Notes' },
      all_day: { type: 'boolean', description: 'All-day event' },
    },
  },
];

const NAMES = new Set(TOOLS.map(t => t.name));
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

/** "Sam <sam@x.io>, b@y.com" → ["sam@x.io", "b@y.com"]; anything that is not an address is dropped. */
export function parseAddresses(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw.map(String) : String(raw ?? '').split(/[,;\n]/);
  return list
    .map(part => (part.match(/<([^>]+)>/)?.[1] ?? part).trim())
    .filter(address => EMAIL.test(address));
}

const actionsOn = () => useForkSettings.getState().actionsEnabled && forkToolsUsable();

function result(call: ToolCall, start: number, content: string, error?: string): ToolResult {
  return { toolCallId: call.id, name: call.name, content, error, durationMs: Date.now() - start };
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export function draftFromCall(call: ToolCall): { draft?: EmailDraft | EventDraft; error?: string } {
  const a = call.arguments ?? {};
  if (call.name === DRAFT_EMAIL) {
    const to = parseAddresses(a.to);
    if (to.length === 0) return { error: 'The email needs at least one valid recipient address. Ask the user for it.' };
    return { draft: { kind: 'email', to, cc: parseAddresses(a.cc), subject: text(a.subject), body: text(a.body) } };
  }
  const title = text(a.title);
  const start = new Date(text(a.start));
  if (!title) return { error: 'The event needs a title.' };
  if (Number.isNaN(start.getTime())) return { error: 'The start time is not a valid ISO 8601 date.' };
  const endRaw = new Date(text(a.end));
  const end = Number.isNaN(endRaw.getTime()) || endRaw <= start ? new Date(start.getTime() + 60 * 60 * 1000) : endRaw;
  return {
    draft: {
      kind: 'event',
      title,
      start: start.toISOString(),
      end: end.toISOString(),
      location: text(a.location) || undefined,
      notes: text(a.notes) || undefined,
      allDay: a.all_day === true || a.all_day === 'true',
    },
  };
}

export const actionsExtension: ToolExtension = {
  id: 'fork-actions',
  getSystemPromptHint: () => (actionsOn() ? textToolHint(TOOLS) : ''),
  getOpenAISchemas: () => (actionsOn() ? TOOLS.map(toOpenAISchema) : []),
  parseToolCalls: () => [],
  stripFromVisibleText: t => t,
  canHandle: name => NAMES.has(name) && actionsOn(),
  enabledToolCount: () => (actionsOn() ? TOOLS.length : 0),
  subscribe: listener => useForkSettings.subscribe(listener),
  async execute(call) {
    const start = Date.now();
    const { draft, error } = draftFromCall(call);
    if (!draft) return result(call, start, '', error);
    const saved = useDrafts.getState().add(draft);
    const what = saved.kind === 'email' ? 'The email draft' : 'The event draft';
    return result(
      call,
      start,
      `${what} is shown to the user, who will approve or discard it. It has NOT been sent or added yet; say so in one short line and do not repeat the draft. ${draftTag(saved.id)}`,
    );
  },
};
