import React from 'react';
import { render, fireEvent, waitFor, cleanup, act } from '@testing-library/react-native';
import SearchScreen from '../(tabs)/search';
import { searchService } from '@/src/features/search/searchService';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({
    push: mockPush,
  }),
}));

describe('SearchScreen (T10.1 & T10.2)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders search screen with input, Jump to Date header button, and suggestion pills (T10.1)', async () => {
    const { getByText, getByPlaceholderText, getByLabelText } = await render(
      <SearchScreen />,
    );

    expect(getByText('Search')).toBeTruthy();
    expect(getByPlaceholderText('Search notes, places, dates...')).toBeTruthy();
    expect(getByLabelText('Jump to date')).toBeTruthy();
    expect(getByText('Explore Your Memories')).toBeTruthy();
  });

  it('searches by keyword and displays matching memory results (T10.1)', async () => {
    jest.spyOn(searchService, 'search').mockResolvedValue([
      {
        id: 'mem-101',
        date: '2026-11-20',
        title: 'Walk in Central Park',
        mood: 'happy',
        place_name: 'New York, USA',
        snippet: 'The trees were glowing in afternoon light.',
        is_highlight: true,
        has_photo: true,
        has_voice: false,
      },
    ]);

    const { getByPlaceholderText, getByText, getByLabelText } = await render(
      <SearchScreen />,
    );

    const input = getByPlaceholderText('Search notes, places, dates...');

    await act(async () => {
      fireEvent.changeText(input, 'Central Park');
    });

    await waitFor(() => {
      expect(getByText('1 memory found')).toBeTruthy();
      expect(getByText('Walk in Central Park')).toBeTruthy();
      expect(getByText('New York, USA')).toBeTruthy();
      expect(getByText('The trees were glowing in afternoon light.')).toBeTruthy();
    });

    // Tap result card to open day page
    const card = getByLabelText('View memory from 2026-11-20');
    fireEvent.press(card);
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/day/[date]',
      params: { date: '2026-11-20' },
    });
  });

  it('filters by mood and year (T10.1)', async () => {
    jest.spyOn(searchService, 'search').mockResolvedValue([
      {
        id: 'mem-102',
        date: '2026-06-15',
        title: 'Sunset at Anjuna',
        mood: 'grateful',
        place_name: 'Goa',
        snippet: 'Warm breeze and gentle waves.',
        is_highlight: false,
        has_photo: true,
        has_voice: true,
      },
    ]);

    const { getByLabelText, getByText } = await render(<SearchScreen />);

    // Filter by mood
    await act(async () => {
      fireEvent.press(getByLabelText('Filter by grateful mood'));
    });

    // Filter by year
    await act(async () => {
      fireEvent.press(getByLabelText('Filter by year 2026'));
    });

    await waitFor(() => {
      expect(searchService.search).toHaveBeenCalledWith(
        expect.objectContaining({
          mood: 'grateful',
          year: 2026,
        }),
      );
      expect(getByText('Sunset at Anjuna')).toBeTruthy();
    });
  });

  describe('Jump to Date (T10.2)', () => {
    it('opens existing day directly when memory exists for date', async () => {
      jest.spyOn(searchService, 'checkDateStatus').mockResolvedValue({
        exists: true,
        memory: {
          id: 'mem-200',
          owner_id: 'user-1',
          date: '2026-03-14',
          title: 'Pi Day',
          mood: 'happy',
          is_highlight: false,
          sync_status: 'synced',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      });

      const { getByLabelText, getAllByText } = await render(<SearchScreen />);

      // Open jump modal
      await act(async () => {
        fireEvent.press(getByLabelText('Jump to date'));
      });

      await waitFor(() => {
        expect(getAllByText('Jump to Date').length).toBeGreaterThanOrEqual(1);
        expect(getByLabelText('Jump date input')).toBeTruthy();
      });

      const dateInput = getByLabelText('Jump date input');

      await act(async () => {
        fireEvent.changeText(dateInput, '2026-03-14');
      });

      await act(async () => {
        fireEvent.press(getByLabelText('Jump to date action'));
      });

      expect(searchService.checkDateStatus).toHaveBeenCalledWith('2026-03-14');
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/day/[date]',
        params: { date: '2026-03-14' },
      });
    });

    it('shows empty-day prompt when no memory exists and allows capturing memory', async () => {
      jest.spyOn(searchService, 'checkDateStatus').mockResolvedValue({
        exists: false,
        memory: null,
      });

      const { getByLabelText, getByText } = await render(<SearchScreen />);

      await act(async () => {
        fireEvent.press(getByLabelText('Jump to date'));
      });

      await waitFor(() => {
        expect(getByLabelText('Jump date input')).toBeTruthy();
      });

      const dateInput = getByLabelText('Jump date input');

      await act(async () => {
        fireEvent.changeText(dateInput, '2026-12-25');
      });

      await act(async () => {
        fireEvent.press(getByLabelText('Jump to date action'));
      });

      await waitFor(() => {
        expect(
          getByText(
            'No memory has been recorded yet for this day. Would you like to write a new memory or open the day page?',
          ),
        ).toBeTruthy();
        expect(getByLabelText('Capture Memory for chosen date')).toBeTruthy();
        expect(getByLabelText('View Day Page')).toBeTruthy();
      });

      // Press Capture Memory
      fireEvent.press(getByLabelText('Capture Memory for chosen date'));
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/write',
        params: { date: '2026-12-25' },
      });
    });
  });
});
