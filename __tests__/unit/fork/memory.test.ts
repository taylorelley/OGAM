/**
 * Persona memory: facts are kept per persona, the model saves and removes them through two tools,
 * and the system prompt carries them only while memory is on.
 */
jest.mock('../../../src/fork/toolAvailability', () => ({ forkToolsUsable: jest.fn(() => true) }));

import { useForkSettings } from '../../../src/fork/forkSettingsStore';
import { GENERAL_SCOPE, MAX_MEMORIES_PER_SCOPE, useMemoryStore } from '../../../src/fork/memory/memoryStore';
import { memoryExtension } from '../../../src/fork/memory/memoryExtension';
import { withPersonaMemory } from '../../../src/fork/memory/memoryPrompt';
import { forkToolsUsable } from '../../../src/fork/toolAvailability';

const call = (name: string, args: Record<string, unknown>, projectId?: string) =>
  memoryExtension.execute({ name, arguments: args, context: projectId ? { projectId } : {} });

beforeEach(() => {
  useMemoryStore.setState({ memories: {} });
  useForkSettings.setState({ memoryEnabled: true });
  (forkToolsUsable as jest.Mock).mockReturnValue(true);
});

describe('memory store', () => {
  it('keeps facts per persona, trims them and skips duplicates', () => {
    const store = useMemoryStore.getState();
    store.add('p1', '  likes   tea ');
    store.add('p1', 'Likes tea');
    store.add('p2', 'likes coffee');
    expect(store.list('p1').map(m => m.text)).toEqual(['likes tea']);
    expect(store.list('p2').map(m => m.text)).toEqual(['likes coffee']);
    expect(store.add('p1', '   ')).toBeNull();
  });

  it('drops the oldest fact past the cap', () => {
    const store = useMemoryStore.getState();
    for (let i = 0; i <= MAX_MEMORIES_PER_SCOPE; i += 1) store.add('p', `fact ${i}`);
    const list = store.list('p');
    expect(list).toHaveLength(MAX_MEMORIES_PER_SCOPE);
    expect(list[0].text).toBe('fact 1');
  });
});

describe('memory tools', () => {
  it('remember saves to the chat persona, and to General outside a project', async () => {
    await call('remember', { fact: 'name is Sam' }, 'proj');
    await call('remember', { fact: 'lives in Leeds' });
    expect(useMemoryStore.getState().list('proj').map(m => m.text)).toEqual(['name is Sam']);
    expect(useMemoryStore.getState().list(GENERAL_SCOPE).map(m => m.text)).toEqual(['lives in Leeds']);
  });

  it('forget removes by id, with or without brackets, and reports an unknown id', async () => {
    const saved = useMemoryStore.getState().add(GENERAL_SCOPE, 'x')!;
    expect((await call('forget', { id: `[${saved.id}]` })).error).toBeUndefined();
    expect(useMemoryStore.getState().list(GENERAL_SCOPE)).toEqual([]);
    expect((await call('forget', { id: 'nope' })).error).toMatch(/No saved fact/);
  });

  it('offers no tools while memory is off or the model cannot take tools', () => {
    expect(memoryExtension.getOpenAISchemas!().map((s: any) => s.function.name)).toEqual(['remember', 'forget']);
    useForkSettings.setState({ memoryEnabled: false });
    expect(memoryExtension.getOpenAISchemas!()).toEqual([]);
    expect(memoryExtension.canHandle('remember')).toBe(false);
    useForkSettings.setState({ memoryEnabled: true });
    (forkToolsUsable as jest.Mock).mockReturnValue(false);
    expect(memoryExtension.enabledToolCount()).toBe(0);
  });
});

describe('withPersonaMemory', () => {
  it('appends the guidance and this persona’s facts with their ids', () => {
    const m = useMemoryStore.getState().add('proj', 'prefers metric')!;
    const prompt = withPersonaMemory('Base.', 'proj');
    expect(prompt.startsWith('Base.\n\n')).toBe(true);
    expect(prompt).toContain('remember tool');
    expect(prompt).toContain(`- [${m.id}] prefers metric`);
    expect(withPersonaMemory('Base.', 'other')).not.toContain('prefers metric');
  });

  it('keeps the facts but drops the tool guidance when tools are unusable', () => {
    useMemoryStore.getState().add(GENERAL_SCOPE, 'prefers metric');
    (forkToolsUsable as jest.Mock).mockReturnValue(false);
    const prompt = withPersonaMemory('Base.');
    expect(prompt).not.toContain('remember tool');
    expect(prompt).toContain('prefers metric');
  });

  it('leaves the prompt alone when memory is off', () => {
    useMemoryStore.getState().add(GENERAL_SCOPE, 'prefers metric');
    useForkSettings.setState({ memoryEnabled: false });
    expect(withPersonaMemory('Base.')).toBe('Base.');
  });
});
