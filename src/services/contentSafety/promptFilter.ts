/**
 * Prompt filter for image prompts. This fork allows adult content; the only prompts refused are
 * ones that ask for sexualised depictions of minors.
 *
 * The match is on whole words after the text is folded: lower case, accents removed, common digit
 * and symbol swaps undone (l0li -> loli), and separators inside a word removed (l.o.l.i -> loli).
 */

/** Terms that ask for sexualised depictions of minors. */
const BLOCKED_WORDS = ['lolicon', 'loli', 'shota', 'shotacon'] as const;

const SWAPS: Record<string, string> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i',
};

/** Fold one word: swaps undone, everything but letters and digits removed. */
function foldWord(raw: string): string {
  return raw
    .split('')
    .map(ch => SWAPS[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]/g, '');
}

/** Lower case, accents removed. */
function plain(text: string): string {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const SEPARATORS = /[\s,;:/\\|()[\]{}"'`?<>+=_~^&#%*-]+/;

/** Other readings of the same text, so punctuation cannot hide a word. */
function readings(text: string): string[][] {
  const lower = plain(text);
  return [
    lower.split(SEPARATORS).map(foldWord).filter(Boolean),
    lower.split(SEPARATORS).map(word => word.replace(/[^a-z0-9]/g, '')).filter(Boolean),
    lower.split(/[^a-z0-9]+/).filter(Boolean),
  ];
}

const WORDS = new Set<string>(BLOCKED_WORDS);

export interface PromptVerdict {
  allowed: boolean;
  /** The word that blocked it, for logs only (never shown back to the person). */
  match?: string;
}

/** Whether an image prompt may go to an image model. */
export function checkImagePrompt(text: string | null | undefined): PromptVerdict {
  if (!text) return { allowed: true };
  for (const words of readings(text)) {
    for (const word of words) {
      if (WORDS.has(word)) return { allowed: false, match: word };
      const stem = word.replace(/(es|s)$/, '');
      if (WORDS.has(stem)) return { allowed: false, match: stem };
    }
  }
  return { allowed: true };
}

/** What the person sees when a prompt or an image is blocked. */
export const BLOCKED_PROMPT_MESSAGE =
  "Off Grid AI doesn't make sexual images of minors. Try a different description.";
export const BLOCKED_IMAGE_MESSAGE =
  "This image was blocked. Try a different description.";
export const BLOCKED_VIDEO_PROMPT_MESSAGE =
  "Off Grid AI doesn't make sexual videos of minors. Try a different description.";
export const BLOCKED_VIDEO_MESSAGE =
  "This video was blocked. Try a different description.";
