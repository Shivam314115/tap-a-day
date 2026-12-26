import React from 'react';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import VoiceScreen from '../voice';
import { audio } from '@/src/platform/audio';
import { photoUploadQueue } from '@/src/features/photos/photoUploadQueue';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockParams: Record<string, string> = { date: '2026-11-22' };

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    push: jest.fn(),
    replace: mockReplace,
  }),
  useLocalSearchParams: () => mockParams,
}));

describe('VoiceScreen (T6.1, T6.2 & T6.3)', () => {
  beforeEach(() => {
    jest.useFakeTimers({
      doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'],
    });
    jest.setSystemTime(new Date('2026-11-25T12:00:00Z'));
    jest.clearAllMocks();
    mockParams.date = '2026-11-22';

    jest.spyOn(audio, 'requestPermissionsAsync').mockResolvedValue(true);
    jest.spyOn(audio, 'startRecordingAsync').mockResolvedValue();
    jest.spyOn(audio, 'stopRecordingAsync').mockResolvedValue({
      uri: 'file:///mock/recording.m4a',
      durationSec: 42,
      sizeBytes: 500000,
    });
    jest.spyOn(audio, 'cancelRecordingAsync').mockResolvedValue();
    jest.spyOn(audio, 'stopAsync').mockResolvedValue();

    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(null);
    jest.spyOn(localMemoryRepository, 'saveMemory').mockResolvedValue();
    jest.spyOn(syncQueueRepository, 'enqueue').mockResolvedValue(1);
    jest.spyOn(photoUploadQueue, 'queueVoiceNote').mockResolvedValue({
      success: true,
      itemId: 'item-voice-1',
      uploadId: 'up-voice-1',
    });
  });

  afterEach(async () => {
    await cleanup();
    jest.useRealTimers();
  });

  it('renders initial record interface with tap to record button', async () => {
    const { getByText, getByLabelText } = await render(<VoiceScreen />);

    await waitFor(() => {
      expect(getByText('Voice Note')).toBeTruthy();
      expect(getByLabelText('Start Recording')).toBeTruthy();
      expect(getByText('Tap to Record')).toBeTruthy();
      expect(getByText('Max 03:00')).toBeTruthy();
    });
  });

  it('starts recording, stops recording, and displays review preview', async () => {
    const { getByLabelText, getByText, findByText } = await render(<VoiceScreen />);

    // Start recording
    const recordBtn = getByLabelText('Start Recording');
    fireEvent.press(recordBtn);

    await waitFor(() => {
      expect(audio.startRecordingAsync).toHaveBeenCalled();
      expect(getByLabelText('Stop Recording')).toBeTruthy();
      expect(getByText('Tap to Stop')).toBeTruthy();
    });

    // Stop recording
    fireEvent.press(getByLabelText('Stop Recording'));

    const reviewHeader = await findByText('Review Your Voice Note');
    expect(reviewHeader).toBeTruthy();
    expect(getByText('Save Voice Note')).toBeTruthy();
    expect(getByLabelText('Discard and Record Again')).toBeTruthy();
  });

  it('saves recorded voice note with caption and navigates to Day page', async () => {
    const { getByLabelText, getByPlaceholderText, getByText, getByDisplayValue } =
      await render(<VoiceScreen />);

    // Record and stop
    fireEvent.press(getByLabelText('Start Recording'));
    await waitFor(() => expect(getByLabelText('Stop Recording')).toBeTruthy());
    fireEvent.press(getByLabelText('Stop Recording'));

    // Wait for review screen
    await waitFor(() => {
      expect(getByPlaceholderText('What did you talk about?')).toBeTruthy();
    });

    // Enter caption
    fireEvent.changeText(
      getByPlaceholderText('What did you talk about?'),
      'Reflections on my morning walk',
    );

    await waitFor(() => {
      expect(getByDisplayValue('Reflections on my morning walk')).toBeTruthy();
    });

    // Save
    fireEvent.press(getByText('Save Voice Note'));

    await waitFor(() => {
      expect(photoUploadQueue.queueVoiceNote).toHaveBeenCalledWith(
        expect.objectContaining({
          uri: 'file:///mock/recording.m4a',
          durationSec: 42,
          caption: 'Reflections on my morning walk',
        }),
      );
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: '/day/[date]',
        params: { date: '2026-11-22' },
      });
    });
  });

  it('displays cap warning when duration reaches 3-minute limit (T6.1)', async () => {
    jest
      .spyOn(audio, 'startRecordingAsync')
      .mockImplementationOnce(async (onStatus) => {
        if (onStatus) {
          // Immediately simulate hitting the 180s cap
          onStatus({
            isRecording: true,
            durationSec: 180,
            metering: 0.5,
            limitReached: true,
          });
        }
      });

    const { getByLabelText, findByText } = await render(<VoiceScreen />);

    fireEvent.press(getByLabelText('Start Recording'));

    const warning = await findByText(/limited to 3 minutes/i);
    expect(warning).toBeTruthy();
  });
});
