/**
 * The core's audio hooks (the chat-bubble Speak action, end of a streamed reply, leaving the chat,
 * the app going to the background), answered with the system voice.
 */
import { HOOKS, hasHook, registerHook } from '../../bootstrap/hookRegistry';
import { useChatStore } from '../../stores/chatStore';
import { useForkSettings } from '../forkSettingsStore';
import { canSpeak, isSpeaking, lastSpokenMessageId, speak, stopSpeaking } from './systemSpeech';

/** Speak the newest assistant reply of a chat when spoken replies are on. */
export function speakLatestReply(conversationId: string): void {
  if (!useForkSettings.getState().speakReplies) return;
  const messages = useChatStore.getState().getConversationMessages(conversationId);
  const reply = [...messages].reverse().find(m => m.role === 'assistant' && !m.isSystemInfo);
  if (!reply?.content || reply.id === lastSpokenMessageId()) return;
  speak(reply.content, reply.id).catch(() => undefined);
}

export function registerVoiceHooks(): void {
  // A real Pro voice, when present, keeps its own hooks.
  if (hasHook(HOOKS.audioSpeak)) return;
  registerHook(HOOKS.audioCanSpeak, () => canSpeak());
  registerHook(HOOKS.audioSpeak, (text: string, messageId?: string) => speak(text, messageId));
  registerHook(HOOKS.audioIsSpeaking, () => isSpeaking());
  registerHook(HOOKS.audioStop, () => stopSpeaking());
  registerHook(HOOKS.audioStopForExit, () => stopSpeaking());
  registerHook(HOOKS.audioOnAppBackground, () => stopSpeaking());
  registerHook(HOOKS.audioOnStreamingEnd, (conversationId: string) => speakLatestReply(conversationId));
}
