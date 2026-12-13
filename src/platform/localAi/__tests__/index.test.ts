import * as FileSystem from 'expo-file-system/legacy';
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

  it('fails closed when device RAM cannot be read', async () => {
    setDeviceCapabilitiesForTesting({ ramMb: null });

    await expect(
      localAiManager.importModelFile('smollm2-360m-q4', 'file:///tmp/model.gguf'),
    ).resolves.toMatchObject({
      success: false,
      error: expect.stringContaining('RAM could not be read'),
    });
    expect(FileSystem.createDownloadResumable).toBeUndefined();
  });

  it('refuses inference when device RAM is unknown', async () => {
    const bridge = {
      loadModelAsync: jest.fn(),
      generateAsync: jest.fn(),
      unloadAsync: jest.fn(),
    };
    registerLocalSlmBridge(bridge);
    setDeviceCapabilitiesForTesting({ ramMb: null });

    await expect(
      localAiManager.runInference({
        modelId: 'smollm2-360m-q4',
        systemPrompt: 'system',
        userPrompt: 'prompt',
      }),
    ).resolves.toBeNull();
    expect(bridge.loadModelAsync).not.toHaveBeenCalled();
    expect(bridge.generateAsync).not.toHaveBeenCalled();
  });
});
