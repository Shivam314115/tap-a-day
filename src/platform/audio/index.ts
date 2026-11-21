export interface IAudioRecordingResult {
  uri: string;
  durationSec: number;
}

export interface IAudio {
  requestPermissionsAsync(): Promise<boolean>;
  startRecordingAsync(): Promise<void>;
  stopRecordingAsync(): Promise<IAudioRecordingResult>;
  playAsync(uri: string): Promise<void>;
  pauseAsync(): Promise<void>;
  stopAsync(): Promise<void>;
}

class DefaultAudio implements IAudio {
  async requestPermissionsAsync(): Promise<boolean> {
    return true;
  }

  async startRecordingAsync(): Promise<void> {
    // Stub
  }

  async stopRecordingAsync(): Promise<IAudioRecordingResult> {
    return {
      uri: 'file:///mock/recording.m4a',
      durationSec: 15,
    };
  }

  async playAsync(uri: string): Promise<void> {
    // Stub
  }

  async pauseAsync(): Promise<void> {
    // Stub
  }

  async stopAsync(): Promise<void> {
    // Stub
  }
}

export const audio: IAudio = new DefaultAudio();
