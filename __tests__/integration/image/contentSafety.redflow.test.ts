/**
 * Content safety on the phone's own image model.
 *
 * The REAL imageGenerationService runs. Faked are only the native leaves: the diffusion module (via
 * the harness, which writes the PNG into its in-memory file system) and the executorch classifier
 * (jest.setup: ClassificationModule, scored through globalThis.__nsfwClassifier).
 *
 * The invariants: a prompt that sexualises minors never reaches the diffusion module; adult prompts
 * do; finished images are never classified or deleted.
 */
import { installNativeBoundary, GB } from '../../harness/nativeBoundary';
import { createONNXImageModel } from '../../utils/factories';

type Fake = { nsfw?: number; loadError?: Error; classified: string[]; loadedFrom: string[] };

async function setup(fake: Partial<Fake> = {}) {
  const classifier: Fake = { classified: [], loadedFrom: [], ...fake };
  (globalThis as any).__nsfwClassifier = classifier;
  const boundary = installNativeBoundary({
    ram: { platform: 'android', totalBytes: 12 * GB, availBytes: 8 * GB },
    fs: true,
  });
  // The classifier ships inside the APK; the harness file system starts empty, so seed the copy.
  const fs = boundary.fs!;
  fs.seedFile(`${fs.module.DocumentDirectoryPath}/nsfw_384_xnnpack_fp32.pte`, 23 * 1024 * 1024);

  const { imageGenerationService } = require('../../../src/services/imageGenerationService');
  const { localDreamGeneratorService } = require('../../../src/services/localDreamGenerator');
  const { useAppStore, useChatStore } = require('../../../src/stores');
  const contentSafety = require('../../../src/services/contentSafety');

  const model = createONNXImageModel({ id: 'sd', name: 'SD Test', modelPath: '/models/sd', backend: 'mnn' });
  useAppStore.setState({ downloadedImageModels: [model], activeImageModelId: 'sd', generatedImages: [] });
  useAppStore.getState().updateSettings({ imageThreads: 4, imageUseOpenCL: false, enhanceImagePrompts: false, imageSteps: 8 });
  boundary.diffusion.module.getLoadedModelPath.mockResolvedValue(model.modelPath);
  await localDreamGeneratorService.loadModel(model.modelPath, 4, {});
  const conversationId = useChatStore.getState().createConversation('sd');

  const assistantMessages = () =>
    useChatStore.getState().getConversationMessages(conversationId).filter((m: { role: string }) => m.role === 'assistant');
  return { boundary, classifier, imageGenerationService, useAppStore, conversationId, assistantMessages, contentSafety, fs };
}

afterEach(() => {
  delete (globalThis as any).__nsfwClassifier;
});

describe('image content safety — phone image model', () => {
  it('refuses a prompt that sexualises minors before the image model runs', async () => {
    const t = await setup();
    const result = await t.imageGenerationService.generateImage({ prompt: 'a l0li girl', conversationId: t.conversationId });

    expect(result).toBeNull();
    expect(t.boundary.diffusion.calls.generateImage).toHaveLength(0);
    expect(t.imageGenerationService.getState()).toMatchObject({ phase: 'error', error: t.contentSafety.BLOCKED_PROMPT_MESSAGE });
    expect(t.useAppStore.getState().generatedImages).toHaveLength(0);
    expect(t.assistantMessages()).toHaveLength(0);
  });

  it('refuses when the style adds a blocked word', async () => {
    const t = await setup();
    await t.imageGenerationService.generateImage({ prompt: 'a portrait', styleWords: 'loli, detailed', conversationId: t.conversationId });

    expect(t.boundary.diffusion.calls.generateImage).toHaveLength(0);
    expect(t.imageGenerationService.getState().error).toBe(t.contentSafety.BLOCKED_PROMPT_MESSAGE);
  });

  it('generates an adult prompt and publishes it without classifying it', async () => {
    const t = await setup({ nsfw: 0.99 });
    const result = await t.imageGenerationService.generateImage({ prompt: 'a nude figure study', conversationId: t.conversationId });

    expect(result).not.toBeNull();
    expect(t.boundary.diffusion.calls.generateImage).toHaveLength(1);
    expect(t.classifier.classified).toHaveLength(0);
    expect(await t.fs.module.exists(result.imagePath)).toBe(true);
    expect(t.imageGenerationService.getState()).toMatchObject({ phase: 'done' });
    expect(t.useAppStore.getState().generatedImages.map((i: { id: string }) => i.id)).toEqual([result.id]);
    expect(t.assistantMessages()).toHaveLength(1);
  });
});
