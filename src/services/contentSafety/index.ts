/**
 * Content safety for generated images. This fork does not classify or blur generated images and
 * allows adult prompts; the prompt filter only refuses sexualised depictions of minors.
 */
export {
  checkImagePrompt,
  BLOCKED_IMAGE_MESSAGE,
  BLOCKED_PROMPT_MESSAGE,
  BLOCKED_VIDEO_MESSAGE,
  BLOCKED_VIDEO_PROMPT_MESSAGE,
} from './promptFilter';

/** In-progress previews show unblurred. */
export const UNCHECKED_PREVIEW_BLUR_RADIUS = 0;

/**
 * The cause of a failure the safety check made on purpose. The failure card says the image was not
 * made and why, and offers no Retry: the same request would be refused again.
 */
export class ContentBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContentBlockedError';
  }
}

/** Finished images are no longer classified: every image may be shown and is never deleted here. */
export async function screenGeneratedImage(
  _imagePath: string,
  _removeFile: () => Promise<unknown>,
): Promise<boolean> {
  return true;
}
