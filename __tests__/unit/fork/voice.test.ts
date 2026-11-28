/**
 * Spoken replies with the system voice: markdown is stripped, long replies are split for the
 * engine, a finished reply is read once when spoken replies are on, and stop clears the queue.
 */
const mockListeners: Record<string, Array<() => void>> = {};
const mockTts = {
  getInitStatus: jest.fn(async () => 'success'),
  setIgnoreSilentSwitch: jest.fn(),
  setDefaultRate: jest.fn(),
  addEventListener: jest.fn((event: string, fn: () => void) => { (mockListeners[event] ??= []).push(fn); }),
  speak: jest.fn(),
  stop: jest.fn(),
};
jest.mock('react-native-tts', () => ({ __esModule: true, default: mockTts }));

const mockMessages: Array<{ id: string; role: string; content: string }> = [];
jest.mock('../../../src/stores/chatStore', () => ({
  useChatStore: { getState: () => ({ getConversationMessages: () => mockMessages }) },
}));

jest.mock('../../../src/utils/messageContent', () => ({
  // The app's own markdown stripper lives here; a stand-in that marks what it was given.
  prepareMessageForSpeech: (text: string) => text.replace(/[#*`]/g, '').trim(),
}));

import { NativeModules } from 'react-native';
NativeModules.TextToSpeech = {};

import { useForkSettings } from '../../../src/fork/forkSettingsStore';
import { chunkForSpeech, isSpeaking, speak, stopSpeaking } from '../../../src/fork/voice/systemSpeech';
import { speakLatestReply } from '../../../src/fork/voice/voiceHooks';

const finish = () => mockListeners['tts-finish']?.forEach(fn => fn());

beforeEach(() => {
  mockTts.speak.mockClear();
  mockTts.stop.mockClear();
  stopSpeaking();
  useForkSettings.setState({ speakReplies: true, speechRate: 0.5 });
});

it('speaks the text without markdown, at the chosen rate', async () => {
  await speak('## Title\n**Bold** and `code`');
  expect(mockTts.setDefaultRate).toHaveBeenCalledWith(0.5, true);
  expect(mockTts.speak.mock.calls.map(c => c[0]).join(' ')).toBe('Title\nBold and code');
  expect(isSpeaking()).toBe(true);
  finish();
  expect(isSpeaking()).toBe(false);
});

it('splits long text at sentence ends under the limit', () => {
  const chunks = chunkForSpeech('One. Two. Three. Four.', 10);
  expect(chunks).toEqual(['One. Two.', 'Three.', 'Four.']);
  expect(chunkForSpeech('x'.repeat(25), 10).every(c => c.length <= 10)).toBe(true);
});

it('stop cancels what is queued', async () => {
  await speak('Hello there.');
  stopSpeaking();
  expect(mockTts.stop).toHaveBeenCalled();
  expect(isSpeaking()).toBe(false);
});

it('reads a finished reply once, and only while spoken replies are on', async () => {
  const id = 'c1';
  mockMessages.push({ id: 'u1', role: 'user', content: 'hi' }, { id: 'a1', role: 'assistant', content: 'Hello!' });
  speakLatestReply(id);
  await new Promise(r => setImmediate(r));
  expect(mockTts.speak).toHaveBeenCalledWith('Hello!');
  mockTts.speak.mockClear();
  speakLatestReply(id);
  await new Promise(r => setImmediate(r));
  expect(mockTts.speak).not.toHaveBeenCalled();

  mockMessages.push({ id: 'a2', role: 'assistant', content: 'Again' });
  useForkSettings.setState({ speakReplies: false });
  speakLatestReply(id);
  await new Promise(r => setImmediate(r));
  expect(mockTts.speak).not.toHaveBeenCalled();
});
