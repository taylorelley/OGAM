import { useForkSettings } from '../forkSettingsStore';
import { scopeFor, useMemoryStore } from './memoryStore';
import { memoryToolsOn } from './memoryExtension';

/**
 * The system prompt with this persona's saved facts appended. Unchanged when memory is off.
 * Each fact carries its id so the model can forget it.
 */
export function withPersonaMemory(systemPrompt: string, projectId?: string | null): string {
  if (!useForkSettings.getState().memoryEnabled) return systemPrompt;
  const memories = useMemoryStore.getState().list(scopeFor(projectId));
  const guidance = !memoryToolsOn() ? '' :
    'You have a long-term memory. When the user tells you something worth keeping across chats ' +
    '(their name, preferences, ongoing work), save it with the remember tool. Remove facts that are ' +
    'wrong or outdated with the forget tool. Do not save secrets such as passwords.';
  const lines = memories.map(m => `- [${m.id}] ${m.text}`).join('\n');
  const facts = memories.length ? `What you remember about the user:\n${lines}` : '';
  const added = [guidance, facts].filter(Boolean).join('\n\n');
  return added ? `${systemPrompt}\n\n${added}` : systemPrompt;
}
