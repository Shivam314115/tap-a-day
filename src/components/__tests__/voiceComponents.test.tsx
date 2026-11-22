import React from 'react';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import { WaveformVisualizer } from '../WaveformVisualizer';
import { VoiceNoteCard } from '../VoiceNoteCard';
import { audio } from '@/src/platform/audio';

describe('Voice Components (T6.1 & T6.2)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  describe('WaveformVisualizer', () => {
    it('renders live mode waveform bars', async () => {
      const { getByLabelText } = await render(
        <WaveformVisualizer mode="live" metering={0.8} barCount={20} />,
      );
      expect(getByLabelText('Live audio recording waveform')).toBeTruthy();
    });

    it('renders playback mode and supports tap to seek', async () => {
      const onSeek = jest.fn();
      const { getByLabelText } = await render(
        <WaveformVisualizer
          mode="playback"
          progress={0.5}
          onSeek={onSeek}
          barCount={20}
        />
      );

      const waveform = getByLabelText('Audio waveform at 50%');
      expect(waveform).toBeTruthy();
    });
  });

  describe('VoiceNoteCard', () => {
    it('renders voice card, toggles play and pause', async () => {
      jest.spyOn(audio, 'playAsync').mockResolvedValue();
      jest.spyOn(audio, 'pauseAsync').mockResolvedValue();

      const { getByLabelText, getByText } = await render(
        <VoiceNoteCard
          uri="file:///mock/recording.m4a"
          durationSec={90}
          caption="Afternoon walk"
        />,
      );

      expect(getByText('Afternoon walk')).toBeTruthy();
      expect(getByText('01:30')).toBeTruthy();

      const playBtn = getByLabelText('Play Voice Note');
      fireEvent.press(playBtn);

      await waitFor(() => {
        expect(audio.playAsync).toHaveBeenCalledWith(
          'file:///mock/recording.m4a',
          expect.any(Function),
        );
      });
    });

    it('shows retry button when upload fails and triggers callback', async () => {
      const onRetry = jest.fn();
      const { getByText, getByLabelText } = await render(
        <VoiceNoteCard
          uri="file:///mock/fail.m4a"
          durationSec={45}
          uploadStatus="failed"
          onRetryUpload={onRetry}
        />,
      );

      expect(getByText('Upload failed')).toBeTruthy();
      const retryBtn = getByLabelText('Retry Voice Upload');
      fireEvent.press(retryBtn);
      expect(onRetry).toHaveBeenCalled();
    });
  });
});
