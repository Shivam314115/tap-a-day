import React from 'react';
import { render, fireEvent, waitFor, cleanup, act } from '@testing-library/react-native';
import CalendarScreen from '../(tabs)/calendar';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { format, subMonths, addMonths } from 'date-fns';

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  return {
    useRouter: () => ({
      push: mockPush,
      replace: mockReplace,
      back: jest.fn(),
    }),
    useFocusEffect: (cb: any) => {
      React.useEffect(() => {
        cb();
      }, [cb]);
    },
  };
});

describe('CalendarScreen (T8.2 & T8.3)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
  });

  it('renders Calendar screen title, Today jump button, and weekday headers (T8.2)', async () => {
    const { getByText, getByLabelText, queryByText } = await render(<CalendarScreen />);

    await waitFor(() => {
      expect(getByText('Calendar')).toBeTruthy();
      expect(getByLabelText('Jump to today')).toBeTruthy();
      expect(getByText('Sun')).toBeTruthy();
      expect(getByText('Mon')).toBeTruthy();
      expect(getByText('Tue')).toBeTruthy();
      expect(getByText('Wed')).toBeTruthy();
      expect(getByText('Thu')).toBeTruthy();
      expect(getByText('Fri')).toBeTruthy();
      expect(getByText('Sat')).toBeTruthy();
      expect(queryByText('Mood Palette')).toBeNull();
    });
  });

  it('renders month title and day cells with mood colors and semantic accessibility labels (T8.2)', async () => {
    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');
    const mockMemories = [
      {
        id: 'mem-cal-1',
        owner_id: 'user-1',
        date: todayStr,
        title: 'Joyful Day',
        mood: 'happy' as const,
        place_name: 'Central Park',
        latitude: 40.785091,
        longitude: -73.968285,
        is_highlight: true,
        sync_status: 'synced' as const,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue(mockMemories);

    const { getByText, getByLabelText } = await render(<CalendarScreen />);

    const currentMonthTitle = format(today, 'MMMM yyyy');
    await waitFor(() => {
      expect(getByText(currentMonthTitle)).toBeTruthy();
      // Accessibility label on the cell includes date, mood label, today, highlight, selected
      expect(getByLabelText(new RegExp(`${todayStr}.*Happy mood.*today.*highlight`, 'i'))).toBeTruthy();
    });

    // Selected day preview card displays details
    expect(getByText('Joyful Day')).toBeTruthy();
    expect(getByText('Central Park')).toBeTruthy();
    expect(getByLabelText('Open Day')).toBeTruthy();
  });

  it('taps a day cell and opens day screen (T8.2)', async () => {
    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');

    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([
      {
        id: 'mem-open-1',
        owner_id: 'user-1',
        date: todayStr,
        title: 'Afternoon Stroll',
        mood: 'calm' as const,
        place_name: null,
        latitude: null,
        longitude: null,
        is_highlight: false,
        sync_status: 'synced' as const,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ]);

    const { getByLabelText } = await render(<CalendarScreen />);

    await waitFor(() => {
      expect(getByLabelText('Open Day')).toBeTruthy();
    });

    await act(async () => {
      fireEvent.press(getByLabelText('Open Day'));
    });

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/day/[date]',
      params: { date: todayStr },
    });
  });

  it('navigates previous and next months smoothly (T8.2)', async () => {
    const today = new Date();
    const prevMonthTitle = format(subMonths(today, 1), 'MMMM yyyy');
    const nextMonthTitle = format(addMonths(today, 1), 'MMMM yyyy');

    const { getByLabelText, getByText } = await render(<CalendarScreen />);

    await waitFor(() => {
      expect(getByLabelText('Previous month')).toBeTruthy();
      expect(getByLabelText('Next month')).toBeTruthy();
    });

    // Press Previous Month
    await act(async () => {
      fireEvent.press(getByLabelText('Previous month'));
    });

    await waitFor(() => {
      expect(getByText(prevMonthTitle)).toBeTruthy();
    });

    // Press Next Month twice to go to next month
    await act(async () => {
      fireEvent.press(getByLabelText('Next month'));
    });
    await act(async () => {
      fireEvent.press(getByLabelText('Next month'));
    });

    await waitFor(() => {
      expect(getByText(nextMonthTitle)).toBeTruthy();
    });

    // Jump back to Today
    await act(async () => {
      fireEvent.press(getByLabelText('Jump to today'));
    });

    const currentMonthTitle = format(today, 'MMMM yyyy');
    await waitFor(() => {
      expect(getByText(currentMonthTitle)).toBeTruthy();
    });
  });

  it('opens Month & Year picker modal and jumps to selected month/year (T8.3)', async () => {
    const { getByLabelText, getByText } = await render(<CalendarScreen />);

    await waitFor(() => {
      expect(getByLabelText('Select month and year')).toBeTruthy();
    });

    // Open Picker Modal
    await act(async () => {
      fireEvent.press(getByLabelText('Select month and year'));
    });

    await waitFor(() => {
      expect(getByText('Jump to Month')).toBeTruthy();
      expect(getByLabelText('Next year')).toBeTruthy();
      expect(getByLabelText('Select Jun 2026')).toBeTruthy();
    });

    // Select June
    await act(async () => {
      fireEvent.press(getByLabelText('Select Jun 2026'));
    });

    // Modal closes and month title updates to June 2026
    await waitFor(() => {
      expect(getByText('June 2026')).toBeTruthy();
    });
  });

  it('shows capture memory button for empty past/today dates and navigates to write (T8.2)', async () => {
    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');

    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([]);

    const { getByText, getByLabelText } = await render(<CalendarScreen />);

    await waitFor(() => {
      expect(getByText('No memory recorded for this day.')).toBeTruthy();
      expect(getByLabelText('Add Memory for this day')).toBeTruthy();
    });

    await act(async () => {
      fireEvent.press(getByLabelText('Add Memory for this day'));
    });

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/write',
      params: { date: todayStr },
    });
  });

  it('switches between Month view and Year heat-map view (T9.1)', async () => {
    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([]);
    jest.spyOn(localMemoryRepository, 'getItemCountsByDateForYear').mockResolvedValue({});

    const { getByText, getByLabelText, queryByText } = await render(<CalendarScreen />);

    await waitFor(() => {
      expect(getByText('Month')).toBeTruthy();
      expect(getByText('Year')).toBeTruthy();
    });

    // Switch to Year view
    await act(async () => {
      fireEvent.press(getByLabelText('Switch to Year view'));
    });

    await waitFor(() => {
      expect(queryByText('Activity Intensity')).toBeNull();
      expect(getByText('Completed')).toBeTruthy();
      expect(getByText('Jan')).toBeTruthy();
    });

    // Switch back to Month view
    await act(async () => {
      fireEvent.press(getByLabelText('Switch to Month view'));
    });

    await waitFor(() => {
      expect(queryByText('Mood Palette')).toBeNull();
      expect(getByText('Calendar')).toBeTruthy();
    });
  });
});
