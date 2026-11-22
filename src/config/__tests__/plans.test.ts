import {
  canAddPhoto,
  canAddVoice,
  canAddVideo,
  BYTES_PER_GB,
} from '../plans';

describe('Plans & Entitlements Config (T5.3)', () => {
  it('enforces 1 GB free photo storage limit without silent drop', () => {
    // Exactly at 1 GB
    const halfGb = 500 * 1024 * 1024;
    const canAddFirst = canAddPhoto('free', 0, halfGb);
    expect(canAddFirst.allowed).toBe(true);

    // Over limit by 1 byte
    const overLimit = canAddPhoto('free', BYTES_PER_GB, 1);
    expect(overLimit.allowed).toBe(false);
    expect(overLimit.gentleMessage).toContain('1 GB photo storage limit');
  });

  it('allows expanded photo storage on paid plans', () => {
    const twoGb = 2 * BYTES_PER_GB;
    const checkPlus = canAddPhoto('plus', 0, twoGb);
    expect(checkPlus.allowed).toBe(true);
  });

  it('enforces 3-minute limit for voice notes on Free plan', () => {
    expect(canAddVoice('free', 180).allowed).toBe(true);
    const overVoice = canAddVoice('free', 181);
    expect(overVoice.allowed).toBe(false);
    expect(overVoice.gentleMessage).toContain('limited to 3 minutes');
  });

  it('enforces 1-minute limit for video notes on Free plan', () => {
    expect(canAddVideo('free', 60).allowed).toBe(true);
    const overVideo = canAddVideo('free', 61);
    expect(overVideo.allowed).toBe(false);
    expect(overVideo.gentleMessage).toContain('limited to 1 minute');
  });
});
