import React from 'react';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import PhotosScreen from '../photos';
import { imagePicker } from '@/src/platform/imagePicker';
import { photoUploadQueue } from '@/src/features/photos/photoUploadQueue';
import { photoUploadRepository } from '@/src/features/photos/photoUploadRepository';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { BYTES_PER_GB } from '@/src/config/plans';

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

describe('PhotosScreen (T5.1 & T5.3)', () => {
  beforeEach(() => {
    jest.useFakeTimers({
      doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'],
    });
    jest.setSystemTime(new Date('2026-11-25T12:00:00Z'));
    jest.clearAllMocks();
    mockParams.date = '2026-11-22';

    jest.spyOn(photoUploadRepository, 'getTotalStorageUsed').mockResolvedValue(0);
    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(null);
    jest.spyOn(localMemoryRepository, 'saveMemory').mockResolvedValue();
    jest.spyOn(syncQueueRepository, 'enqueue').mockResolvedValue(1);
    jest.spyOn(photoUploadQueue, 'queuePhoto').mockResolvedValue({
      success: true,
      itemId: 'item-1',
      uploadId: 'up-1',
    });
  });

  afterEach(async () => {
    await cleanup();
    jest.useRealTimers();
  });

  it('renders photo capture options (Camera & Library)', async () => {
    const { getByText, getByLabelText } = await render(<PhotosScreen />);

    await waitFor(() => {
      expect(getByText('Add Photo')).toBeTruthy();
      expect(getByLabelText('Take Photo with Camera')).toBeTruthy();
      expect(getByLabelText('Choose from Library')).toBeTruthy();
    });
  });

  it('picks an image from library, fills caption, and saves to Day', async () => {
    jest.spyOn(imagePicker, 'launchImageLibraryAsync').mockResolvedValueOnce({
      uri: 'file:///chosen.jpg',
      width: 1920,
      height: 1080,
    });

    const { getByLabelText, getByPlaceholderText, getByText, getByDisplayValue } =
      await render(<PhotosScreen />);

    // Pick from library
    const pickBtn = getByLabelText('Choose from Library');
    fireEvent.press(pickBtn);

    await waitFor(() => {
      expect(getByPlaceholderText('What was special about this moment?')).toBeTruthy();
      expect(getByText('Save Photo')).toBeTruthy();
    });

    // Enter caption
    fireEvent.changeText(
      getByPlaceholderText('What was special about this moment?'),
      'Family picnic at the park',
    );

    await waitFor(() => {
      expect(getByDisplayValue('Family picnic at the park')).toBeTruthy();
    });

    // Save
    fireEvent.press(getByText('Save Photo'));

    await waitFor(() => {
      expect(photoUploadQueue.queuePhoto).toHaveBeenCalledWith(
        expect.objectContaining({
          uri: 'file:///chosen.jpg',
          caption: 'Family picnic at the park',
          origin: 'gallery',
        }),
      );
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: '/day/[date]',
        params: { date: '2026-11-22' },
      });
    });
  });

  it('allows adding photos even above 1 GB when in local-first storage mode', async () => {
    jest
      .spyOn(photoUploadRepository, 'getTotalStorageUsed')
      .mockResolvedValue(2 * BYTES_PER_GB);

    const { queryByText, getByLabelText } = await render(<PhotosScreen />);

    await waitFor(() => {
      expect(getByLabelText('Take Photo with Camera')).toBeTruthy();
      expect(queryByText(/You've reached your 1 GB photo storage limit/i)).toBeNull();
    });
  });
});
