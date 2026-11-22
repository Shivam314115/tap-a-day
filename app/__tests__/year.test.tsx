import React from 'react';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import YearScreen from '../year';
import { YearHeatmap } from '@/src/components/YearHeatmap';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
  }),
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

  it('renders YearHeatmap with 12 months, stats, and legend', async () => {
    const onSelectDate = jest.fn();
    const onSelectMonth = jest.fn();
    const onChangeYear = jest.fn();

    const { getByText, getByLabelText } = await render(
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
    expect(getByText('Active Days')).toBeTruthy();
    expect(getByText('Memories Saved')).toBeTruthy();
    expect(getByText('Activity Intensity')).toBeTruthy();
    expect(getByText('Less')).toBeTruthy();
    expect(getByText('More')).toBeTruthy();

    // Months presence
    expect(getByText('January')).toBeTruthy();
    expect(getByText('March')).toBeTruthy();
    expect(getByText('December')).toBeTruthy();

    // Navigating years
    fireEvent.press(getByLabelText('Previous year'));
    expect(onChangeYear).toHaveBeenCalledWith(2025);

    fireEvent.press(getByLabelText('Next year'));
    expect(onChangeYear).toHaveBeenCalledWith(2027);

    // Tapping month header
    fireEvent.press(getByLabelText('Open January calendar'));
    expect(onSelectMonth).toHaveBeenCalledWith(0);

    // Tapping a day cell
    fireEvent.press(getByLabelText('2026-01-15: 2 items, level 2'));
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
