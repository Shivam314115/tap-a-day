import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import HomeScreen from '../(tabs)/home';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { profileRepository } from '@/src/features/profile';

const mockPush = jest.fn();
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  return {
    useRouter: () => ({
      push: mockPush,
      replace: jest.fn(),
      back: jest.fn(),
    }),
    useFocusEffect: (cb: any) => {
      React.useEffect(() => {
        cb();
      }, [cb]);
    },
  };
});

describe('HomeScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(localMemoryRepository, 'getRecentMemories').mockResolvedValue([]);
    jest.spyOn(localMemoryRepository, 'getAllMemoryDates').mockResolvedValue([]);
    jest.spyOn(profileRepository, 'getProfile').mockResolvedValue({
      data: {
        id: 'user-1',
        display_name: 'Shivam',
        interests: ['trips', 'daily_life'],
        timezone: 'UTC',
        lock_enabled: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      error: null,
    });
  });

  it('renders greeting, date, and gentle streak pill when streak is 0', async () => {
    const { getByText, getByLabelText } = await render(<HomeScreen />);

    await waitFor(() => {
      expect(getByText(/Good (morning|afternoon|evening)/i)).toBeTruthy();
      expect(getByLabelText('Welcome back')).toBeTruthy();
      expect(getByText('Daily Reflection')).toBeTruthy();
    });
  });

  it('displays streak pill with active days when streak is greater than 0', async () => {
    // Current date in YYYY-MM-DD
    const todayStr = new Date().toISOString().split('T')[0];
    jest.spyOn(localMemoryRepository, 'getAllMemoryDates').mockResolvedValue([todayStr]);

    const { getByLabelText, getByText } = await render(<HomeScreen />);

    await waitFor(() => {
      expect(getByLabelText('1 day streak')).toBeTruthy();
      expect(getByText('1 day')).toBeTruthy();
    });
  });

  it('renders empty state when no memories are saved', async () => {
    const { getByText } = await render(<HomeScreen />);

    await waitFor(() => {
      expect(
        getByText(/No memories captured yet/i),
      ).toBeTruthy();
      expect(getByText("Write Today's Memory")).toBeTruthy();
    });
  });

  it('renders memory cards when recent memories exist', async () => {
    const todayStr = new Date().toISOString().split('T')[0];
    jest.spyOn(localMemoryRepository, 'getRecentMemories').mockResolvedValue([
      {
        id: 'mem-1',
        owner_id: 'user-1',
        date: todayStr,
        title: 'Walk in the pine forest',
        mood: 'calm',
        is_highlight: true,
        sync_status: 'synced',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ]);

    const { getByText } = await render(<HomeScreen />);

    await waitFor(() => {
      expect(getByText('Walk in the pine forest')).toBeTruthy();
    });
  });

  it('navigates to write with prompt params when Answer Prompt is tapped', async () => {
    const { getByText } = await render(<HomeScreen />);

    await waitFor(() => {
      expect(getByText('Answer Prompt')).toBeTruthy();
    });

    fireEvent.press(getByText('Answer Prompt'));

    expect(mockPush).toHaveBeenCalledWith(
      expect.objectContaining({
        pathname: '/write',
        params: expect.objectContaining({
          prompt: expect.any(String),
        }),
      }),
    );
  });

  it('opens add sheet on FAB press and navigates to write option', async () => {
    const { getByLabelText, getByText } = await render(<HomeScreen />);

    await waitFor(() => {
      expect(getByLabelText('Add memory')).toBeTruthy();
    });

    // Press FAB (+)
    fireEvent.press(getByLabelText('Add memory'));

    // Add sheet opens
    await waitFor(() => {
      expect(getByText('Capture a Memory')).toBeTruthy();
      expect(getByText('Write')).toBeTruthy();
      expect(getByText('Photo')).toBeTruthy();
      expect(getByText('Voice note')).toBeTruthy();
      expect(getByText('Place')).toBeTruthy();
      expect(getByText('Coming in V3')).toBeTruthy(); // Video disabled tile
    });

    // Tap Write tile
    fireEvent.press(getByText('Write'));

    expect(mockPush).toHaveBeenCalledWith('/write');
  });
});
