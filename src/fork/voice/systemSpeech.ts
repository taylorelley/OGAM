/**
 * Spoken replies through the phone's own text-to-speech voice (Android TextToSpeech, iOS
 * AVSpeechSynthesizer, via react-native-tts). Nothing to download, and it runs offline once the
 * system voice is installed. Without the native module (a build made before it was added) every
 * call is a no-op and canSpeak says false.
 */
import { NativeModules, Platform } from 'react-native';
import logger from '../../utils/logger';
import { prepareMessageForSpeech } from '../../utils/messageContent';
import { useForkSettings } from '../forkSettingsStore';

type TtsModule = typeof import('react-native-tts').default;

/** Android refuses input longer than its limit (about 4000 characters); stay well under it. */
export const MAX_CHUNK = 3000;

let tts: TtsModule | null | undefined;
let ready: Promise<boolean> | null = null;
let pending = 0;
let lastMessageId: string | null = null;

function module(): TtsModule | null {
  if (tts === undefined) {
    try {
      tts = NativeModules.TextToSpeech ? require('react-native-tts').default : null;
    } catch {
      tts = null;
    }
  }
  return tts ?? null;
}

function init(): Promise<boolean> {
  const engine = module();
  if (!engine) return Promise.resolve(false);
  ready ??= (async () => {
    try {
      await engine.getInitStatus();
      if (Platform.OS === 'ios') engine.setIgnoreSilentSwitch('ignore');
      const settle = () => { pending = Math.max(0, pending - 1); };
      engine.addEventListener('tts-finish', settle);
      engine.addEventListener('tts-cancel', settle);
      engine.addEventListener('tts-error', settle);
      return true;
    } catch (error: any) {
      // Android without an engine installed: the system offers to install one.
      if (error?.code === 'no_engine') engine.requestInstallEngine?.().catch(() => undefined);
      logger.warn(`[ForkVoice] text-to-speech not ready: ${error?.message ?? error}`);
      ready = null;
      return false;
    }
  })();
  return ready;
}

/** Split at sentence ends so each piece fits the engine's limit. */
export function chunkForSpeech(text: string, max = MAX_CHUNK): string[] {
  const sentences = text.match(/[^.!?\n]+[.!?]*\s*|\n+/g) ?? [text];
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if ((current + sentence).length > max && current) {
      chunks.push(current.trim());
      current = '';
    }
    if (sentence.length > max) {
      for (let i = 0; i < sentence.length; i += max) chunks.push(sentence.slice(i, i + max).trim());
    } else {
      current += sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.filter(Boolean);
}

export function canSpeak(): Promise<boolean> {
  return init();
}

export function isSpeaking(): boolean {
  return pending > 0;
}

export function stopSpeaking(): void {
  if (pending === 0) return;
  pending = 0;
  module()?.stop();
}

export async function speak(content: string, messageId?: string): Promise<void> {
  const text = prepareMessageForSpeech(content);
  if (!text || !(await init())) return;
  const engine = module()!;
  stopSpeaking();
  lastMessageId = messageId ?? null;
  engine.setDefaultRate(useForkSettings.getState().speechRate, true);
  for (const chunk of chunkForSpeech(text)) {
    pending += 1;
    try {
      engine.speak(chunk);
    } catch (error) {
      pending -= 1;
      logger.warn('[ForkVoice] speak failed', error);
    }
  }
}

/** The id of the message last read aloud, so a reply is never read twice. */
export function lastSpokenMessageId(): string | null {
  return lastMessageId;
}
