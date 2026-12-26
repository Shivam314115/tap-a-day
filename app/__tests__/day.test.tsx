import React, { useEffect } from 'react';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import DayScreen from '../day/[date]';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { photoUploadQueue } from '@/src/features/photos/photoUploadQueue';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import * as storageLib from '@/src/lib/storage';

const mockUseEffect = useEffect;
const mockBack = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockParams: Record<string, string> = { date: '2026-11-22' };

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    push: mockPush,
    replace: mockReplace,
  }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void | (() => void)) => {
    mockUseEffect(cb, [cb]);
  },
}));

describe('DayScreen (T5.2)', () => {
  beforeEach(() => {
    jest.useFakeTimers({
      doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'],
    });
    jest.setSystemTime(new Date('2026-11-25T12:00:00Z'));
    jest.clearAllMocks();
    mockParams.date = '2026-11-22';

    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(null);
    jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([]);
    jest.spyOn(localMemoryRepository, 'saveMemory').mockResolvedValue();
    jest.spyOn(localMemoryRepository, 'deleteMemory').mockResolvedValue();
    jest.spyOn(localMemoryRepository, 'deleteItem').mockResolvedValue();
    jest.spyOn(syncQueueRepository, 'enqueue').mockResolvedValue(1);
    jest.spyOn(syncWorker, 'triggerSync').mockResolvedValue();
    jest.spyOn(photoUploadQueue, 'getUploadsForMemory').mockResolvedValue([]);
    jest.spyOn(photoUploadQueue, 'retryUpload').mockResolvedValue();
    jest.spyOn(photoUploadQueue, 'subscribe').mockReturnValue(() => {});
    jest.spyOn(storageLib, 'createMediaSignedUrl').mockResolvedValue({
      signedUrl: 'https://mock.supabase.co/storage/v1/object/sign/media/photo.jpg?token=abc',
      error: null,
    });
  });

  afterEach(async () => {
    await cleanup();
    jest.useRealTimers();
  });

  it('renders empty day state when no memory is found for date', async () => {
    const { getByText, getByLabelText } = await render(<DayScreen />);

    await waitFor(() => {
      expect(getByText('No Memory for This Day')).toBeTruthy();
      expect(getByLabelText('Write Memory')).toBeTruthy();
      expect(getByLabelText('Add Photo')).toBeTruthy();
    });
  });

  it('renders memory title, mood, text notes, and photos', async () => {
    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue({
      id: 'mem-1',
      owner_id: 'user-1',
      date: '2026-11-22',
      title: 'A Wonderful Afternoon',
      mood: 'grateful',
      is_highlight: false,
      sync_status: 'synced',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([
      {
        id: 'item-note',
        memory_id: 'mem-1',
        item_type: 'text',
        text_content: 'Walked through the autumn woods with family.',
        media_path: null,
        latitude: null,
        longitude: null,
        place_name: null,
        order_index: 0,
        sync_status: 'synced',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'item-photo',
        memory_id: 'mem-1',
        item_type: 'photo',
        text_content: 'Golden maple trees',
        media_path: 'user-1/mem-1/item-photo.jpg',
        latitude: null,
        longitude: null,
        place_name: null,
        order_index: 1,
        sync_status: 'synced',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'item-voice',
        memory_id: 'mem-1',
        item_type: 'voice',
        text_content: 'Bird songs in the canopy',
        media_path: 'user-1/mem-1/item-voice.m4a',
        duration_sec: 45,
        latitude: null,
        longitude: null,
        place_name: null,
        order_index: 2,
        sync_status: 'synced',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ]);

    const { getByText } = await render(<DayScreen />);

    await waitFor(() => {
      expect(getByText('A Wonderful Afternoon')).toBeTruthy();
      expect(getByText('Grateful')).toBeTruthy();
      expect(getByText('Walked through the autumn woods with family.')).toBeTruthy();
      expect(getByText('Photos')).toBeTruthy();
      expect(getByText('Golden maple trees')).toBeTruthy();
      expect(getByText('Voice Notes')).toBeTruthy();
      expect(getByText('Bird songs in the canopy')).toBeTruthy();
      // Local-first mode avoids Supabase Storage signed URL calls
      expect(storageLib.createMediaSignedUrl).not.toHaveBeenCalled();
    });
  });

  it('displays uploading indicator when photo upload is pending/in-progress', async () => {
    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue({
      id: 'mem-2',
      owner_id: 'user-1',
      date: '2026-11-22',
      title: 'Morning Walk',
      mood: 'calm',
      is_highlight: false,
      sync_status: 'synced',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([
      {
        id: 'item-up',
        memory_id: 'mem-2',
        item_type: 'photo',
        text_content: 'Morning mist',
        media_path: 'file:///local_mist.jpg',
        latitude: null,
        longitude: null,
        place_name: null,
        order_index: 0,
        sync_status: 'pending_insert',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ]);

    jest.spyOn(photoUploadQueue, 'getUploadsForMemory').mockResolvedValue([
      {
        id: 'upload-2',
        item_id: 'item-up',
        memory_id: 'mem-2',
        local_uri: 'file:///local_mist.jpg',
        storage_path: 'user-1/mem-2/item-up.jpg',
        status: 'uploading',
        size_bytes: 200000,
        error: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ]);

    const { getByText } = await render(<DayScreen />);

    await waitFor(() => {
      expect(getByText('Uploading...')).toBeTruthy();
      expect(getByText('Morning mist')).toBeTruthy();
    });
  });

  it('displays upload failed overlay and allows user to retry upload', async () => {
    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue({
      id: 'mem-3',
      owner_id: 'user-1',
      date: '2026-11-22',
      title: 'Sunset',
      mood: 'calm',
      is_highlight: false,
      sync_status: 'synced',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([
      {
        id: 'item-fail',
        memory_id: 'mem-3',
        item_type: 'photo',
        text_content: 'Red sky at night',
        media_path: 'file:///fail.jpg',
        latitude: null,
        longitude: null,
        place_name: null,
        order_index: 0,
        sync_status: 'pending_insert',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ]);

    jest.spyOn(photoUploadQueue, 'getUploadsForMemory').mockResolvedValue([
      {
        id: 'upload-fail-1',
        item_id: 'item-fail',
        memory_id: 'mem-3',
        local_uri: 'file:///fail.jpg',
        storage_path: 'user-1/mem-3/item-fail.jpg',
        status: 'failed',
        size_bytes: 200000,
        error: 'Network connection lost',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ]);

    const { getByText, getByLabelText } = await render(<DayScreen />);

    await waitFor(() => {
      expect(getByText('Upload failed')).toBeTruthy();
      expect(getByLabelText('Retry Upload')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Retry Upload'));

    await waitFor(() => {
      expect(photoUploadQueue.retryUpload).toHaveBeenCalledWith('upload-fail-1');
    });
  });

  it('allows toggling highlight on memory', async () => {
    const memory = {
      id: 'mem-hl',
      owner_id: 'user-1',
      date: '2026-11-22',
      title: 'Starry Night',
      mood: 'calm' as const,
      is_highlight: false,
      sync_status: 'synced' as const,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(memory);

    const { getByLabelText } = await render(<DayScreen />);

    await waitFor(() => {
      expect(getByLabelText('Set as Highlight')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Set as Highlight'));

    await waitFor(() => {
      expect(localMemoryRepository.saveMemory).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'mem-hl',
          is_highlight: true,
        }),
      );
    });
  });

  it('renders place section and allows editing or removing place (T7.1)', async () => {
    const memory = {
      id: 'mem-place',
      owner_id: 'user-1',
      date: '2026-11-22',
      title: 'Goa Holiday',
      mood: 'calm' as const,
      place_name: 'Anjuna Beach, Goa',
      latitude: 15.5828,
      longitude: 73.7431,
      is_highlight: false,
      sync_status: 'synced' as const,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(memory);
    jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([]);

    const { getByText, getByLabelText } = await render(<DayScreen />);

    await waitFor(() => {
      expect(getByText('Anjuna Beach, Goa')).toBeTruthy();
      expect(getByLabelText('Edit Place')).toBeTruthy();
      expect(getByLabelText('Remove Place')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Remove Place'));

    await waitFor(() => {
      expect(localMemoryRepository.saveMemory).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'mem-place',
          place_name: null,
        }),
      );
    });
  });
});
