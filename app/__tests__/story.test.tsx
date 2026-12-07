import React, { useEffect } from 'react';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import { Share } from 'react-native';
import MemoryStoryScreen from '../story/[date]';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import * as storageLib from '@/src/lib/storage';

const mockUseEffect = useEffect;
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockParams: Record<string, string> = { date: '2026-11-22' };

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
  }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void | (() => void)) => {
    mockUseEffect(cb, [cb]);
  },
}));

describe('MemoryStoryScreen (T9.2)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams.date = '2026-11-22';

    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue({
      id: 'mem-story-1',
      owner_id: 'user-1',
      date: '2026-11-22',
      title: 'A Golden Sunset in Manali',
      mood: 'grateful',
      place_name: 'Solang Valley, Himachal Pradesh',
      latitude: 32.3166,
      longitude: 77.1578,
      is_highlight: true,
      sync_status: 'synced',
      created_at: '2026-11-22T10:00:00Z',
      updated_at: '2026-11-22T10:00:00Z',
    });

    jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([
      {
        id: 'item-text-1',
        memory_id: 'mem-story-1',
        item_type: 'text',
        text_content: 'The valley was painted in hues of orange and lilac. We stood quietly as the breeze swept past.',
        media_path: null,
        latitude: null,
        longitude: null,
        place_name: null,
        duration_sec: null,
        order_index: 0,
        sync_status: 'synced',
        created_at: '2026-11-22T10:05:00Z',
        updated_at: '2026-11-22T10:05:00Z',
      },
      {
        id: 'item-photo-1',
        memory_id: 'mem-story-1',
        item_type: 'photo',
        text_content: 'Hills reflecting the evening light',
        media_path: 'user-1/photos/sunset.jpg',
        latitude: null,
        longitude: null,
        place_name: null,
        duration_sec: null,
        order_index: 1,
        sync_status: 'synced',
        created_at: '2026-11-22T10:10:00Z',
        updated_at: '2026-11-22T10:10:00Z',
      },
      {
        id: 'item-voice-1',
        memory_id: 'mem-story-1',
        item_type: 'voice',
        text_content: 'Ambient river sounds',
        media_path: 'file:///local/voice.m4a',
        latitude: null,
        longitude: null,
        place_name: null,
        duration_sec: 25,
        order_index: 2,
        sync_status: 'synced',
        created_at: '2026-11-22T10:15:00Z',
        updated_at: '2026-11-22T10:15:00Z',
      },
    ]);

    jest.spyOn(storageLib, 'createMediaSignedUrl').mockResolvedValue({
      signedUrl: 'https://mock.supabase.co/storage/v1/object/sign/media/sunset.jpg?token=abc',
      error: null,
    });

    jest.spyOn(Share, 'share').mockResolvedValue({
      action: Share.sharedAction,
      activityType: undefined,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders story reading view with title, mood, date, place, photo, Lora text, and voice note', async () => {
    const { getByText, getAllByText, getByLabelText } = await render(<MemoryStoryScreen />);

    await waitFor(() => {
      // Title and place
      expect(getByText('A Golden Sunset in Manali')).toBeTruthy();
      expect(getAllByText('Solang Valley, Himachal Pradesh').length).toBeGreaterThanOrEqual(1);

      // Mood badge & highlight
      expect(getByText('Grateful')).toBeTruthy();
      expect(getByText('Highlight')).toBeTruthy();

      // Reading text in Lora
      expect(
        getByText(
          'The valley was painted in hues of orange and lilac. We stood quietly as the breeze swept past.',
        ),
      ).toBeTruthy();

      // Photo caption
      expect(getByText('Hills reflecting the evening light')).toBeTruthy();

      // Voice note caption
      expect(getByText('Ambient river sounds')).toBeTruthy();
    });

    // Share button
    const shareBtn = getByLabelText('Share story');
    fireEvent.press(shareBtn);
    expect(Share.share).toHaveBeenCalled();

    // Edit button
    const editBtn = getByLabelText('Edit memory');
    fireEvent.press(editBtn);
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/day/[date]',
      params: { date: '2026-11-22' },
    });
  });

  it('renders empty story state when date has no memory', async () => {
    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(null);
    jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([]);

    const { getByText, getByLabelText } = await render(<MemoryStoryScreen />);

    await waitFor(() => {
      expect(getByText('No Memory Story Yet')).toBeTruthy();
      expect(getByLabelText('Capture Memory')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Capture Memory'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/write',
      params: { date: '2026-11-22' },
    });
  });
});
