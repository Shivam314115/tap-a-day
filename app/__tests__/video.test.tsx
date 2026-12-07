import React from 'react';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import VideoScreen from '../video';
import { imagePicker } from '@/src/platform/imagePicker';
import { photoUploadQueue } from '@/src/features/photos/photoUploadQueue';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockParams: Record<string, string> = { date: '2026-12-07' };

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    push: jest.fn(),
    replace: mockReplace,
  }),
  useLocalSearchParams: () => mockParams,
}));

describe('VideoScreen (Local-First Video Capture & Gallery Linking)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams.date = '2026-12-07';
    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(null);
    jest.spyOn(localMemoryRepository, 'saveMemory').mockResolvedValue();
    jest.spyOn(photoUploadQueue, 'queueVideo').mockResolvedValue({
      success: true,
      itemId: 'vid-item-1',
      uploadId: 'vid-up-1',
      localUri: 'file:///storage/emulated/0/Movies/clip.mp4',
      mediaSource: 'external_gallery',
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders camera record and gallery choose options', async () => {
    const { getByText, getByLabelText } = await render(<VideoScreen />);

    await waitFor(() => {
      expect(getByText('Add Video')).toBeTruthy();
      expect(getByLabelText('Record Video with Camera')).toBeTruthy();
      expect(getByLabelText('Choose Video from Gallery')).toBeTruthy();
    });
  });

  it('attaches video from gallery without duplication and saves to Day', async () => {
    jest.spyOn(imagePicker, 'launchVideoLibraryAsync').mockResolvedValueOnce({
      uri: 'file:///mock-cache-directory/picked_vid.mp4',
      assetId: 'gal-vid-88',
      type: 'video',
      durationSec: 14,
      width: 1280,
      height: 720,
      fileSize: 1500000,
      mimeType: 'video/mp4',
    });

    const { getByLabelText, getByPlaceholderText, getByText, getByDisplayValue } =
      await render(<VideoScreen />);

    fireEvent.press(getByLabelText('Choose Video from Gallery'));

    await waitFor(() => {
      expect(getByText('Linked from gallery (no copy)')).toBeTruthy();
      expect(getByPlaceholderText('What happened in this clip?')).toBeTruthy();
    });

    fireEvent.changeText(
      getByPlaceholderText('What happened in this clip?'),
      'Evening walk clip',
    );
    await waitFor(() => {
      expect(getByDisplayValue('Evening walk clip')).toBeTruthy();
    });
    fireEvent.press(getByLabelText('Save Video'));

    await waitFor(() => {
      expect(photoUploadQueue.queueVideo).toHaveBeenCalledWith(
        expect.objectContaining({
          uri: 'file:///mock-cache-directory/picked_vid.mp4',
          assetId: 'gal-vid-88',
          origin: 'gallery',
          durationSec: 14,
          caption: 'Evening walk clip',
        }),
      );
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: '/day/[date]',
        params: { date: '2026-12-07' },
      });
    });
  });
});
