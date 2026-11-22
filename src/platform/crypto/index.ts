import * as Crypto from 'expo-crypto';

export interface ICrypto {
  hashPin(pin: string, salt: string): Promise<string>;
  generateSalt(byteCount?: number): Promise<string>;
  generateUUID(): string;
}

class DefaultCrypto implements ICrypto {
  generateUUID(): string {
    try {
      if (Crypto.randomUUID) {
        return Crypto.randomUUID();
      }
    } catch {
      // Fallback
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
  async hashPin(pin: string, salt: string): Promise<string> {
    const data = `${salt}:${pin}`;
    try {
      return await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, data);
    } catch {
      // Fallback simple hash for testing environments where expo-crypto native module may be absent
      let hash = 0;
      for (let i = 0; i < data.length; i++) {
        const char = data.charCodeAt(i);
        hash = (hash << 5) - hash + char;
        hash |= 0;
      }
      return Math.abs(hash).toString(16).padStart(64, '0');
    }
  }

  async generateSalt(byteCount = 16): Promise<string> {
    try {
      const bytes = await Crypto.getRandomBytesAsync(byteCount);
      return Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback pseudorandom hex for environments without crypto RNG
      let result = '';
      for (let i = 0; i < byteCount; i++) {
        result += Math.floor(Math.random() * 256)
          .toString(16)
          .padStart(2, '0');
      }
      return result;
    }
  }
}

export const crypto: ICrypto = new DefaultCrypto();
