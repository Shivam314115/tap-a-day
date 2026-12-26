import { NativeModules, Platform } from 'react-native';

export interface FaceBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectedFace {
  boundingBox: FaceBoundingBox;
  embedding: number[] | null;
  confidence: number;
}

export interface FaceMatchProvider {
  isAvailable(): boolean;
  extractFaceEmbedding(imageUri: string): Promise<number[] | null>;
  detectFacesInPhoto(imageUri: string): Promise<DetectedFace[]>;
  cosineSimilarity(vecA: number[], vecB: number[]): number;
}

/**
 * L2-normalizes a face embedding vector so cosine similarity stays numerically stable.
 * Returns an empty array if input is empty or zero-norm.
 */
export function normalizeEmbedding(vector: number[]): number[] {
  if (!Array.isArray(vector) || vector.length === 0) return [];
  let sumSq = 0;
  for (let i = 0; i < vector.length; i++) {
    const v = vector[i];
    if (!Number.isFinite(v)) return [];
    sumSq += v * v;
  }
  if (sumSq <= 0) return [];
  const norm = Math.sqrt(sumSq);
  return vector.map((v) => v / norm);
}

/**
 * Computes cosine similarity between two embedding vectors clamped to [-1, 1].
 * Returns 0 on empty, mismatched-length, non-finite, or zero-norm inputs.
 */
export function computeCosineSimilarity(vecA: number[], vecB: number[]): number {
  if (
    !Array.isArray(vecA) ||
    !Array.isArray(vecB) ||
    vecA.length === 0 ||
    vecA.length !== vecB.length
  ) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    const a = vecA[i];
    const b = vecB[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  if (normA <= 0 || normB <= 0) return 0;
  const raw = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.max(-1, Math.min(1, raw));
}

export class NoopFaceMatchProvider implements FaceMatchProvider {
  isAvailable(): boolean {
    return false;
  }

  async extractFaceEmbedding(_imageUri: string): Promise<number[] | null> {
    return null;
  }

  async detectFacesInPhoto(_imageUri: string): Promise<DetectedFace[]> {
    return [];
  }

  cosineSimilarity(vecA: number[], vecB: number[]): number {
    return computeCosineSimilarity(vecA, vecB);
  }
}

interface NativeFaceMatchModuleLike {
  extractFaceEmbedding?: (imageUri: string) => Promise<number[] | null>;
  detectFacesInPhoto?: (imageUri: string) => Promise<DetectedFace[]>;
}

let testOverrideProvider: FaceMatchProvider | null = null;
const fallbackProvider = new NoopFaceMatchProvider();

function getNativeFaceMatchModule(): NativeFaceMatchModuleLike | null {
  if (Platform.OS === 'web') return null;
  const mod = (NativeModules as Record<string, unknown> | undefined)?.TapADayFaceMatch as
    | NativeFaceMatchModuleLike
    | undefined;
  if (
    mod &&
    typeof mod.extractFaceEmbedding === 'function' &&
    typeof mod.detectFacesInPhoto === 'function'
  ) {
    return mod;
  }
  return null;
}

export function setFaceMatchProviderForTesting(provider: FaceMatchProvider | null): void {
  testOverrideProvider = provider;
}

function resolveActiveProvider(): FaceMatchProvider {
  if (testOverrideProvider) return testOverrideProvider;
  const nativeMod = getNativeFaceMatchModule();
  if (!nativeMod) return fallbackProvider;

  return {
    isAvailable: () => true,
    extractFaceEmbedding: async (imageUri: string) => {
      try {
        const vec = await nativeMod.extractFaceEmbedding!(imageUri);
        return vec ? normalizeEmbedding(vec) : null;
      } catch {
        return null;
      }
    },
    detectFacesInPhoto: async (imageUri: string) => {
      try {
        const list = await nativeMod.detectFacesInPhoto!(imageUri);
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
    cosineSimilarity: (vecA: number[], vecB: number[]) =>
      computeCosineSimilarity(vecA, vecB),
  };
}

export const faceMatch: FaceMatchProvider = {
  isAvailable: () => resolveActiveProvider().isAvailable(),
  extractFaceEmbedding: (imageUri: string) =>
    resolveActiveProvider().extractFaceEmbedding(imageUri),
  detectFacesInPhoto: (imageUri: string) =>
    resolveActiveProvider().detectFacesInPhoto(imageUri),
  cosineSimilarity: (vecA: number[], vecB: number[]) =>
    resolveActiveProvider().cosineSimilarity(vecA, vecB),
};
