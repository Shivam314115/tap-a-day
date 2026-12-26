import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import PlaceScreen from '../place';
import { ThemeProvider } from '@/src/theme';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { platformLocation } from '@/src/platform/location';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: mockBack,
  }),
  useLocalSearchParams: () => ({
    date: '2026-11-22',
  }),
}));

jest.mock('@/src/features/auth', () => ({
  useAuthStore: () => ({
    user: { id: 'test-user-id' },
  }),
}));

function renderPlaceScreen() {
  return render(
    <ThemeProvider initialMode="light">
      <PlaceScreen />
    </ThemeProvider>,
  );
}

describe('PlaceScreen (T7.1)', () => {
  beforeEach(async () => {
    jest.useFakeTimers({
      doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'],
    });
    jest.setSystemTime(new Date('2026-11-25T12:00:00Z'));
    jest.clearAllMocks();
    const existing = await localMemoryRepository.getMemoryByDate('2026-11-22');
    if (existing) {
      await localMemoryRepository.deleteMemory(existing.id);
    }
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders header, auto-detect button, and manual input', async () => {
    const { getByText, getByPlaceholderText, getByLabelText } = await renderPlaceScreen();

    expect(getByText('Add Place')).toBeTruthy();
    expect(getByLabelText('Auto-detect current location')).toBeTruthy();
    expect(getByPlaceholderText(/e\.g\. Baga Beach, Goa/i)).toBeTruthy();
    expect(getByText('Save Place')).toBeTruthy();
  });

  it('auto-detects location when permission is granted', async () => {
    jest.spyOn(platformLocation, 'requestPermissionsAsync').mockResolvedValueOnce(true);
    jest.spyOn(platformLocation, 'detectPlaceAsync').mockResolvedValueOnce({
      placeName: 'Baga Beach, North Goa, Calangute',
      coords: { lat: 15.2993, lng: 74.124 },
    });

    const { getByLabelText, getByDisplayValue, getByText } = await renderPlaceScreen();

    fireEvent.press(getByLabelText('Auto-detect current location'));

    await waitFor(() => {
      expect(getByDisplayValue('Baga Beach, North Goa, Calangute')).toBeTruthy();
      expect(getByText('Location detected successfully.')).toBeTruthy();
    });
  });

  it('shows calm notification when permission is denied and allows manual typing (AC: works without permission by typing)', async () => {
    jest.spyOn(platformLocation, 'requestPermissionsAsync').mockResolvedValueOnce(false);

    const { getByLabelText, getByText, getByPlaceholderText, getByDisplayValue } =
      await renderPlaceScreen();

    fireEvent.press(getByLabelText('Auto-detect current location'));

    await waitFor(() => {
      expect(
        getByText(/Location permission not granted\. You can still type any place name below\./i),
      ).toBeTruthy();
    });

    // Type place manually without permission
    const input = getByPlaceholderText(/e\.g\. Baga Beach, Goa/i);
    fireEvent.changeText(input, 'Grandma’s Cozy Cottage');

    await waitFor(() => {
      expect(getByDisplayValue('Grandma’s Cozy Cottage')).toBeTruthy();
    });

    // Save should be enabled and work
    fireEvent.press(getByText('Save Place'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        expect.objectContaining({
          pathname: '/day/[date]',
          params: { date: '2026-11-22' },
        }),
      );
    });

    const savedMem = await localMemoryRepository.getMemoryByDate('2026-11-22');
    expect(savedMem).not.toBeNull();
    expect(savedMem?.place_name).toBe('Grandma’s Cozy Cottage');
  });

  it('applies quick suggestions on tap', async () => {
    const { getByLabelText, getByDisplayValue } = await renderPlaceScreen();

    fireEvent.press(getByLabelText('Use suggestion Home'));

    await waitFor(() => {
      expect(getByDisplayValue('Home')).toBeTruthy();
    });
  });

  it('keeps manual place stamps strictly offline without remote geocoding', async () => {
    const geocodeSpy = jest.spyOn(platformLocation, 'geocodeAsync');
    const { getByPlaceholderText, queryByLabelText, getByText } = await renderPlaceScreen();

    fireEvent.changeText(getByPlaceholderText(/e\.g\. Baga Beach, Goa/i), 'Anjuna Beach');

    await waitFor(() => {
      expect(queryByLabelText('Look up coordinates')).toBeNull();
      expect(getByText('Anjuna Beach')).toBeTruthy();
      expect(getByText('Saved location stamp')).toBeTruthy();
    });

    expect(geocodeSpy).not.toHaveBeenCalled();
  });

  it('edits and removes an existing place', async () => {
    // Pre-populate memory with a place
    await localMemoryRepository.saveMemory({
      id: 'mem-test-place',
      owner_id: 'test-user-id',
      date: '2026-11-22',
      title: 'Beach day',
      mood: 'calm',
      place_name: 'Calangute, Goa',
      latitude: 15.54,
      longitude: 73.75,
      is_highlight: false,
      sync_status: 'synced',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const { getByText, getByLabelText, getByDisplayValue } = await renderPlaceScreen();

    await waitFor(() => {
      expect(getByText('Edit Place')).toBeTruthy();
      expect(getByDisplayValue('Calangute, Goa')).toBeTruthy();
      expect(getByLabelText('Remove Place')).toBeTruthy();
    });

    // Press Remove Place
    fireEvent.press(getByLabelText('Remove Place'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        expect.objectContaining({
          pathname: '/day/[date]',
          params: { date: '2026-11-22' },
        }),
      );
    });

    const updatedMem = await localMemoryRepository.getMemoryByDate('2026-11-22');
    expect(updatedMem?.place_name).toBeNull();
    expect(updatedMem?.latitude).toBeNull();
  });
});
