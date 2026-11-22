import { PlatformAudio } from '../index';

describe('PlatformAudio Service (T6.1 & T6.2)', () => {
  let audio: PlatformAudio;

  beforeEach(() => {
    jest.clearAllMocks();
    audio = new PlatformAudio();
  });

  afterEach(async () => {
    await audio.stopAsync();
    await audio.cancelRecordingAsync();
  });

  it('checks and requests recording permissions', async () => {
    expect(await audio.requestPermissionsAsync()).toBe(true);
    expect(await audio.getPermissionsAsync()).toBe(true);
  });

  it('records audio and provides duration and size metrics', async () => {
    const onStatus = jest.fn();
    await audio.startRecordingAsync(onStatus, 'free');
    expect(audio.isRecording()).toBe(true);

    const result = await audio.stopRecordingAsync();
    expect(audio.isRecording()).toBe(false);
    expect(result.uri).toContain('recording.m4a');
    expect(result.durationSec).toBeGreaterThanOrEqual(1);
    expect(result.sizeBytes).toBeGreaterThan(0);
  });

  it('handles playback lifecycle and status updates', async () => {
    const onStatus = jest.fn();
    await audio.playAsync('file:///mock/test_audio.m4a', onStatus);

    await audio.pauseAsync();
    await audio.resumeAsync();
    await audio.seekToAsync(5);
    await audio.stopAsync();

    expect(onStatus).toHaveBeenCalled();
  });
});
