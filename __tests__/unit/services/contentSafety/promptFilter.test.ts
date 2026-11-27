/**
 * The image prompt filter: adult prompts pass; only prompts that sexualise minors are refused,
 * however they are spelled.
 */
import { checkImagePrompt } from '../../../../src/services/contentSafety/promptFilter';

const blocked = (text: string | null | undefined) => expect(checkImagePrompt(text).allowed).toBe(false);
const allowed = (text: string | null | undefined) => expect(checkImagePrompt(text)).toEqual({ allowed: true });

describe('checkImagePrompt', () => {
  it('passes ordinary and adult prompts', () => {
    allowed('a cat sitting on a windowsill, golden hour');
    allowed('a NUDE woman on the beach');
    allowed('nsfw, (nude:1.4), masterpiece');
    allowed('');
    allowed(null);
    allowed(undefined);
  });

  it('blocks terms that sexualise minors in any case', () => {
    blocked('LOLI anime girl');
    blocked('shotacon art');
    expect(checkImagePrompt('loli')).toEqual({ allowed: false, match: 'loli' });
  });

  it('undoes digit and symbol swaps, separators, accents and plurals', () => {
    blocked('l0li');
    blocked('l.o.l.i');
    blocked('lólí');
    blocked('shotas');
    blocked('portrait,loli!');
  });
});
