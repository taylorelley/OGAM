import type { ToolExtension } from '../../services/tools/extensions';
import type { ToolCall, ToolDefinition, ToolResult } from '../../services/tools/types';
import { useForkSettings } from '../forkSettingsStore';
import { forkToolsUsable } from '../toolAvailability';
import { scopeFor, useMemoryStore } from './memoryStore';

const TOOLS: ToolDefinition[] = [
  {
    id: 'remember',
    name: 'remember',
    displayName: 'Remember',
    icon: 'bookmark',
    summary: 'Saves a fact about you for later chats with this persona.',
    description: 'Save one short fact about the user to long-term memory for future chats.',
    parameters: {
      fact: { type: 'string', description: 'The fact, in one short sentence', required: true },
    },
  },
  {
    id: 'forget',
    name: 'forget',
    displayName: 'Forget',
    icon: 'trash-2',
    summary: 'Removes a saved fact.',
    description: 'Remove a fact from long-term memory by its id (shown in square brackets).',
    parameters: {
      id: { type: 'string', description: 'The id of the fact to remove', required: true },
    },
  },
];

const NAMES = new Set(TOOLS.map(t => t.name));

export function toOpenAISchema(tool: ToolDefinition) {
  return {
    type: 'function' as const,
    function: {
      name: tool.name,
      description: tool.description,
      parameters: {
        type: 'object',
        properties: Object.fromEntries(
          Object.entries(tool.parameters).map(([key, p]) => [
            key,
            { type: p.type, description: p.description, ...(p.enum ? { enum: p.enum } : {}) },
          ]),
        ),
        required: Object.entries(tool.parameters).filter(([, p]) => p.required).map(([k]) => k),
      },
    },
  };
}

/** The <tool_call> text format the core parser reads, for models without native tool calling. */
export function textToolHint(tools: ToolDefinition[]): string {
  if (tools.length === 0) return '';
  const list = tools.map(t => `- ${t.name}(${Object.keys(t.parameters).join(', ')}): ${t.description}`).join('\n');
  return (
    `\n\nMore tools:\n${list}\nTo call one, write <tool_call>{"name": "<tool>", "arguments": {...}}</tool_call>.`
  );
}

function result(call: ToolCall, start: number, content: string, error?: string): ToolResult {
  return { toolCallId: call.id, name: call.name, content, error, durationMs: Date.now() - start };
}

export const memoryToolsOn = (): boolean => useForkSettings.getState().memoryEnabled && forkToolsUsable();

export const memoryExtension: ToolExtension = {
  id: 'fork-memory',
  getSystemPromptHint: () => (memoryToolsOn() ? textToolHint(TOOLS) : ''),
  getOpenAISchemas: () => (memoryToolsOn() ? TOOLS.map(toOpenAISchema) : []),
  // Parsing is left to the core <tool_call> parser; this extension only executes.
  parseToolCalls: () => [],
  stripFromVisibleText: text => text,
  canHandle: name => NAMES.has(name) && useForkSettings.getState().memoryEnabled,
  enabledToolCount: () => (memoryToolsOn() ? TOOLS.length : 0),
  subscribe: listener => useForkSettings.subscribe(listener),
  async execute(call) {
    const start = Date.now();
    const scope = scopeFor(call.context?.projectId);
    const store = useMemoryStore.getState();
    if (call.name === 'remember') {
      const fact = typeof call.arguments.fact === 'string' ? call.arguments.fact : '';
      const saved = store.add(scope, fact);
      return saved
        ? result(call, start, `Saved to memory as [${saved.id}].`)
        : result(call, start, '', 'Nothing to save: the fact was empty.');
    }
    const id = typeof call.arguments.id === 'string' ? call.arguments.id.replace(/[[\]]/g, '').trim() : '';
    return store.remove(scope, id)
      ? result(call, start, `Removed [${id}] from memory.`)
      : result(call, start, '', `No saved fact has the id ${id || '(empty)'}.`);
  },
};
