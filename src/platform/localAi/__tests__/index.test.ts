import {
  LOCAL_SLM_CATALOG,
  localAiManager,
  registerLocalSlmBridge,
} from '../index';
import { setDeviceCapabilitiesForTesting } from '@/src/platform/deviceCapabilities';

describe('Local SLM catalog and hardware gate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    registerLocalSlmBridge(null);
    setDeviceCapabilitiesForTesting(null);
  });

  afterEach(() => {
    registerLocalSlmBridge(null);
    setDeviceCapabilitiesForTesting(null);
  });

  it('does not offer Qwen 2.5 1.5B', () => {
    expect(LOCAL_SLM_CATALOG.map((model) => model.id)).not.toContain(
      'qwen2.5-1.5b-q4',
    );
    expect(localAiManager.getCatalog()).toHaveLength(3);
  });

  it('provides downloadUrl for every curated model and never blocks on unread RAM', () => {
    for (const model of LOCAL_SLM_CATALOG) {
      expect(model.downloadUrl).toMatch(/^https:\/\/huggingface\.co\/.+\.gguf$/);
    }
    setDeviceCapabilitiesForTesting({ ramMb: null });
    expect(LOCAL_SLM_CATALOG.every((m) => localAiManager.getCatalog().includes(m))).toBe(true);
  });

  it('allows inference when device RAM is not read (user chooses model)', async () => {
    const bridge = {
      loadModelAsync: jest.fn(),
      generateAsync: jest.fn(),
      unloadAsync: jest.fn(),
    };
    registerLocalSlmBridge(bridge);
    setDeviceCapabilitiesForTesting({ ramMb: null });

    // No model file exists on disk yet -> returns null cleanly without throwing
    await expect(
      localAiManager.runInference({
        modelId: 'smollm2-360m-q4',
        systemPrompt: 'system',
        userPrompt: 'prompt',
      }),
    ).resolves.toBeNull();
  });
});
