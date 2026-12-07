import React, { useEffect } from 'react';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import YearScreen from '../year';
import { YearHeatmap } from '@/src/components/YearHeatmap';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';

const mockUseEffect = useEffect;
const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
  }),
  useFocusEffect: (cb: () => void | (() => void)) => {
    mockUseEffect(cb, [cb]);
  },
}));

describe('YearScreen and YearHeatmap (T9.1)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(localMemoryRepository, 'getItemCountsByDateForYear').mockResolvedValue({
      '2026-01-15': 2,
      '2026-03-20': 5,
      '2026-11-22': 8,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders YearHeatmap with 7-day rows, months, streaks, and restricted year navigation', async () => {
    const onSelectDate = jest.fn();
    const onSelectMonth = jest.fn();
    const onChangeYear = jest.fn();

    const { getByText, getByLabelText, queryByText } = await render(
      <YearHeatmap
        year={2026}
        itemCountsByDate={{
          '2026-01-15': 2,
          '2026-03-20': 5,
        }}
        onSelectDate={onSelectDate}
        onSelectMonth={onSelectMonth}
        onChangeYear={onChangeYear}
      />,
    );

    expect(getByText('2026')).toBeTruthy();
    expect(getByText('2 active days')).toBeTruthy();

    // Verify activity intensity is REMOVED as requested
    expect(queryByText('Activity Intensity')).toBeNull();
    expect(queryByText('Less')).toBeNull();
    expect(queryByText('More')).toBeNull();

    // Months presence (short month headers matching the design)
    expect(getByText('Jan')).toBeTruthy();
    expect(getByText('Mar')).toBeTruthy();
    expect(getByText('Dec')).toBeTruthy();

    // Weekday vertical labels
    expect(getByText('M')).toBeTruthy();
    expect(getByText('W')).toBeTruthy();

    // Streak summary & Completed badge
    expect(getByText(/Longest Streak:/)).toBeTruthy();
    expect(getByText(/Current Streak:/)).toBeTruthy();
    expect(getByText('Completed')).toBeTruthy();

    // Navigating older years: previous year allowed
    fireEvent.press(getByLabelText('Previous year'));
    expect(onChangeYear).toHaveBeenCalledWith(2025);

    // Future year navigation restricted when at current year
    fireEvent.press(getByLabelText('Next year'));
    expect(onChangeYear).not.toHaveBeenCalledWith(2027);

    // Tapping month header
    fireEvent.press(getByLabelText('Open January calendar'));
    expect(onSelectMonth).toHaveBeenCalledWith(0);

    // Tapping a day cell
    fireEvent.press(getByLabelText('2026-01-15: 2 items, level 4'));
    expect(onSelectDate).toHaveBeenCalledWith('2026-01-15');
  });

  it('renders full YearScreen route and responds to back navigation', async () => {
    const { getByText, getByLabelText } = await render(<YearScreen />);

    await waitFor(() => {
      expect(getByText('Year in Review')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Go back'));
    expect(mockBack).toHaveBeenCalled();
  });
});
