export const BYTES_PER_MB = 1024 * 1024;
export const BYTES_PER_GB = 1024 * 1024 * 1024;

export type PlanType = 'free' | 'plus' | 'family';

export interface PlanLimits {
  photoBytes: number;
  videoSeconds: number;
  voiceSeconds: number;
  sharedMemories: number;
}

export const PLANS: Record<PlanType, PlanLimits> = {
  free: {
    photoBytes: 1 * BYTES_PER_GB, // 1 GB
    videoSeconds: 60, // 1 minute
    voiceSeconds: 180, // 3 minutes
    sharedMemories: 3,
  },
  plus: {
    photoBytes: 50 * BYTES_PER_GB, // 50 GB
    videoSeconds: 300, // 5 minutes
    voiceSeconds: 600, // 10 minutes
    sharedMemories: Infinity,
  },
  family: {
    photoBytes: 200 * BYTES_PER_GB, // 200 GB
    videoSeconds: 600, // 10 minutes
    voiceSeconds: 1200, // 20 minutes
    sharedMemories: Infinity,
  },
} as const;

export function canAddPhoto(
  plan: PlanType = 'free',
  usedBytes: number,
  newBytes: number,
): { allowed: boolean; remainingBytes: number; gentleMessage?: string } {
  const limit = PLANS[plan]?.photoBytes ?? PLANS.free.photoBytes;
  const remainingBytes = Math.max(0, limit - usedBytes);

  if (usedBytes + newBytes > limit) {
    return {
      allowed: false,
      remainingBytes,
      gentleMessage: `You've reached your ${Math.round(limit / BYTES_PER_GB)} GB photo storage limit. Upgrade to Memory Plus to keep capturing photos.`,
    };
  }

  return {
    allowed: true,
    remainingBytes: remainingBytes - newBytes,
  };
}

export function canAddVoice(
  plan: PlanType = 'free',
  seconds: number,
): { allowed: boolean; maxSeconds: number; gentleMessage?: string } {
  const limit = PLANS[plan]?.voiceSeconds ?? PLANS.free.voiceSeconds;

  if (seconds > limit) {
    return {
      allowed: false,
      maxSeconds: limit,
      gentleMessage: `Voice notes on the Free plan are limited to ${Math.round(limit / 60)} minutes.`,
    };
  }

  return {
    allowed: true,
    maxSeconds: limit,
  };
}

export function canAddVideo(
  plan: PlanType = 'free',
  seconds: number,
): { allowed: boolean; maxSeconds: number; gentleMessage?: string } {
  const limit = PLANS[plan]?.videoSeconds ?? PLANS.free.videoSeconds;

  if (seconds > limit) {
    return {
      allowed: false,
      maxSeconds: limit,
      gentleMessage: `Videos on the Free plan are limited to ${Math.round(limit / 60)} minute.`,
    };
  }

  return {
    allowed: true,
    maxSeconds: limit,
  };
}
