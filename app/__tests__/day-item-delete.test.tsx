import React, { useEffect } from 'react';
import { render, fireEvent, waitFor, cleanup, act } from '@testing-library/react-native';
import { Alert } from 'react-native';
import DayScreen from '../day/[date]';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { photoUploadQueue } from '@/src/features/photos/photoUploadQueue';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import * as storageLib from '@/src/lib/storage';
import { audio } from '@/src/platform/audio';
import { useArchiveUnlockStore } from '@/src/utils/dateLimits';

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

describe('DayScreen Deletions and Item Edits (T8.1)', () => {
  let lastAlertButtons: any[] = [];

  beforeEach(() => {
    jest.useFakeTimers({
      doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'],
    });
    jest.setSystemTime(new Date('2026-11-25T12:00:00Z'));
    jest.clearAllMocks();
    mockParams.date = '2026-11-22';
    lastAlertButtons = [];

    jest.spyOn(Alert, 'alert').mockImplementation((title, msg, buttons) => {
      lastAlertButtons = buttons || [];
    });

    jest.spyOn(audio, 'stopAsync').mockResolvedValue();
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
    useArchiveUnlockStore.getState().reset();
  });

  const confirmAlert = async () => {
    const destructiveBtn = lastAlertButtons.find((b) => b.style === 'destructive');
    if (destructiveBtn?.onPress) {
      await destructiveBtn.onPress();
    }
  };

  it('allows editing and deleting a text note (T8.1)', async () => {
    mockParams.date = '2026-11-20';
    const memory = {
      id: 'mem-edit-del',
      owner_id: 'user-1',
      date: '2026-11-20',
      title: 'A Good Day',
      mood: 'happy' as const,
      is_highlight: false,
      sync_status: 'synced' as const,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const textItem = {
      id: 'item-note-1',
      memory_id: 'mem-edit-del',
      item_type: 'text' as const,
      text_content: 'Memorable coffee with friends',
      media_path: null,
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: 0,
      sync_status: 'synced' as const,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(memory);
    jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([textItem]);
    jest.spyOn(localMemoryRepository, 'deleteItem').mockResolvedValue();

    const { getByText, getByLabelText } = await render(<DayScreen />);

    await waitFor(() => {
      expect(getByText('Memorable coffee with friends')).toBeTruthy();
      expect(getByLabelText('Edit note')).toBeTruthy();
      expect(getByLabelText('Delete note')).toBeTruthy();
    });

    await act(async () => {
      fireEvent.press(getByLabelText('Edit note'));
    });
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/write',
      params: { date: '2026-11-20' },
    });

    await act(async () => {
      fireEvent.press(getByLabelText('Delete note'));
    });
    await act(async () => {
      await confirmAlert();
    });

    expect(localMemoryRepository.deleteItem).toHaveBeenCalledWith('item-note-1');
  });

  it('allows deleting photo and voice note items (T8.1)', async () => {
    mockParams.date = '2026-11-21';
    const memory = {
      id: 'mem-media-del',
      owner_id: 'user-1',
      date: '2026-11-21',
      title: 'Media Day',
      mood: 'excited' as const,
      is_highlight: false,
      sync_status: 'synced' as const,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const photoItem = {
      id: 'item-photo-del',
      memory_id: 'mem-media-del',
      item_type: 'photo' as const,
      text_content: 'Sunset photo',
      media_path: 'file:///local_photo.jpg',
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: 0,
      sync_status: 'synced' as const,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const voiceItem = {
      id: 'item-voice-del',
      memory_id: 'mem-media-del',
      item_type: 'voice' as const,
      text_content: 'Voice reflection',
      media_path: 'file:///local_voice.m4a',
      duration_sec: 45,
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: 1,
      sync_status: 'synced' as const,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(memory);
    jest
      .spyOn(localMemoryRepository, 'getItemsByMemoryId')
      .mockResolvedValue([photoItem, voiceItem]);
    jest.spyOn(localMemoryRepository, 'deleteItem').mockResolvedValue();

    const { getByLabelText } = await render(<DayScreen />);

    await waitFor(() => {
      expect(getByLabelText('Delete photo')).toBeTruthy();
      expect(getByLabelText('Delete voice note')).toBeTruthy();
    });

    await act(async () => {
      fireEvent.press(getByLabelText('Delete photo'));
    });
    await act(async () => {
      await confirmAlert();
    });
    expect(localMemoryRepository.deleteItem).toHaveBeenCalledWith('item-photo-del');

    await act(async () => {
      fireEvent.press(getByLabelText('Delete voice note'));
    });
    await act(async () => {
      await confirmAlert();
    });
    expect(localMemoryRepository.deleteItem).toHaveBeenCalledWith('item-voice-del');
  });

  it('allows deleting day memory with confirmation (T8.1)', async () => {
    mockParams.date = '2026-11-22';
    const memory = {
      id: 'mem-day-del',
      owner_id: 'user-1',
      date: '2026-11-22',
      title: 'To be deleted',
      mood: 'calm' as const,
      is_highlight: false,
      sync_status: 'synced' as const,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(memory);
    jest.spyOn(localMemoryRepository, 'deleteMemory').mockResolvedValue();

    const { getByLabelText } = await render(<DayScreen />);

    await waitFor(() => {
      expect(getByLabelText('Delete day entry')).toBeTruthy();
    });

    await act(async () => {
      fireEvent.press(getByLabelText('Delete day entry'));
    });
    await act(async () => {
      await confirmAlert();
    });

    expect(localMemoryRepository.deleteMemory).toHaveBeenCalledWith('mem-day-del');
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
  });

  it('opens entries older than 30 days as Archived read-only and allows explicit Unlock to Edit', async () => {
    mockParams.date = '2026-09-15';
    const memory = {
      id: 'mem-archived-1',
      owner_id: 'user-1',
      date: '2026-09-15',
      title: 'Autumn Walk',
      mood: 'calm' as const,
      is_highlight: false,
      sync_status: 'synced' as const,
      created_at: '2026-09-15T10:00:00Z',
      updated_at: '2026-09-15T10:00:00Z',
    };
    const textItem = {
      id: 'item-arch-1',
      memory_id: 'mem-archived-1',
      item_type: 'text' as const,
      text_content: 'Crisp September air in the park',
      media_path: null,
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: 0,
      sync_status: 'synced' as const,
      created_at: '2026-09-15T10:00:00Z',
      updated_at: '2026-09-15T10:00:00Z',
    };

    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(memory);
    jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([textItem]);
    jest.spyOn(localMemoryRepository, 'deleteItem').mockResolvedValue();

    const { getByText, getByLabelText, queryByLabelText } = await render(<DayScreen />);

    await waitFor(() => {
      expect(getByText('Archived')).toBeTruthy();
      expect(getByLabelText('Unlock archived memory to edit')).toBeTruthy();
      expect(queryByLabelText('Edit note')).toBeNull();
      expect(queryByLabelText('Delete note')).toBeNull();
    });

    await fireEvent.press(getByLabelText('Unlock archived memory to edit'));
    await waitFor(() => {
      expect(getByText('Unlock Archived Memory?')).toBeTruthy();
      expect(getByText('This memory is over 30 days old. Unlock to make changes?')).toBeTruthy();
    });

    await fireEvent.press(getByLabelText('Confirm unlock archived memory'));
    await waitFor(() => {
      expect(getByLabelText('Edit note')).toBeTruthy();
      expect(getByLabelText('Delete note')).toBeTruthy();
    });

    await fireEvent.press(getByLabelText('Delete note'));
    await act(async () => {
      await confirmAlert();
    });
    expect(localMemoryRepository.deleteItem).toHaveBeenCalledWith('item-arch-1');
  });
});
