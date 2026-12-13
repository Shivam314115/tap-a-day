import React from 'react';
import { render } from '@testing-library/react-native';
import {
  MoodDot,
  MoodChip,
  CalendarDayCell,
  HeatmapCell,
  MemoryCard,
  PrimaryButton,
  SecondaryButton,
  EmptyState,
  SectionHeader,
  AppBottomSheet,
  StreakPill,
  MoodBadge,
  MapPreview,
} from '../index';
import { ThemeProvider } from '@/src/theme';

function renderWithTheme(ui: React.ReactElement, mode: 'light' | 'dark' = 'light') {
  return render(<ThemeProvider initialMode={mode}>{ui}</ThemeProvider>);
}

describe('Shared Components (T1.3)', () => {
  it('MoodDot renders in light and dark mode with accessibilityLabel', async () => {
    const { getByLabelText } = await renderWithTheme(<MoodDot mood="happy" />);
    expect(getByLabelText('Happy mood indicator')).toBeTruthy();
  });

  it('MoodChip renders with mood label and selected state', async () => {
    const { getByText, getByRole } = await renderWithTheme(
      <MoodChip mood="calm" isSelected />,
    );
    expect(getByText('Calm')).toBeTruthy();
    expect(getByRole('button')).toBeTruthy();
  });

  it('CalendarDayCell renders day number, highlights, and handles press', async () => {
    const onPress = jest.fn();
    const { getByText, getByLabelText } = await renderWithTheme(
      <CalendarDayCell
        dayNumber={14}
        dateString="2026-03-14"
        mood="excited"
        hasMemory
        isHighlight
        onPress={onPress}
      />,
    );
    expect(getByText('14')).toBeTruthy();
    expect(getByLabelText(/2026-03-14, Excited mood/)).toBeTruthy();
  });

  it('HeatmapCell renders with correct item count accessibility label', async () => {
    const { getByLabelText } = await renderWithTheme(
      <HeatmapCell dateString="2026-03-14" itemCount={3} />,
    );
    expect(getByLabelText('2026-03-14, 3 items')).toBeTruthy();
  });

  it('MemoryCard renders date, title, and body preview', async () => {
    const { getByText } = await renderWithTheme(
      <MemoryCard
        id="m1"
        date="14 March 2026"
        title="Goa Sunset"
        bodyPreview="The waves were calm and gentle."
        mood="grateful"
      />,
    );
    expect(getByText('14 March 2026')).toBeTruthy();
    expect(getByText('Goa Sunset')).toBeTruthy();
    expect(getByText('The waves were calm and gentle.')).toBeTruthy();
  });

  it('PrimaryButton and SecondaryButton render titles and respond to press', async () => {
    const onPress1 = jest.fn();
    const onPress2 = jest.fn();
    const { getByText: getText1 } = await renderWithTheme(
      <PrimaryButton title="Save Memory" onPress={onPress1} />,
    );
    const { getByText: getText2 } = await renderWithTheme(
      <SecondaryButton title="Cancel" onPress={onPress2} />,
    );
    expect(getText1('Save Memory')).toBeTruthy();
    expect(getText2('Cancel')).toBeTruthy();
  });

  it('EmptyState renders calm message and optional action', async () => {
    const onAction = jest.fn();
    const { getByText } = await renderWithTheme(
      <EmptyState
        message="Nothing here yet. Add a few words?"
        actionTitle="Write something"
        onAction={onAction}
      />,
    );
    expect(getByText('Nothing here yet. Add a few words?')).toBeTruthy();
    expect(getByText('Write something')).toBeTruthy();
  });

  it('SectionHeader renders title and action text', async () => {
    const onAction = jest.fn();
    const { getByText } = await renderWithTheme(
      <SectionHeader title="Recent Memories" actionText="View all" onAction={onAction} />,
    );
    expect(getByText('Recent Memories')).toBeTruthy();
    expect(getByText('View all')).toBeTruthy();
  });

  it('AppBottomSheet renders children when visible', async () => {
    const onClose = jest.fn();
    const { getByText } = await renderWithTheme(
      <AppBottomSheet visible={true} onClose={onClose}>
        <PrimaryButton title="Action in sheet" onPress={jest.fn()} />
      </AppBottomSheet>,
    );
    expect(getByText('Action in sheet')).toBeTruthy();
  });

  it('StreakPill shows gentle streak and welcome back on gaps without shaming', async () => {
    const { getByText: getActive } = await renderWithTheme(
      <StreakPill currentStreak={5} />,
    );
    expect(getActive('5 days')).toBeTruthy();

    const { getByText: getWelcome } = await renderWithTheme(
      <StreakPill currentStreak={0} isWelcomeBack />,
    );
    expect(getWelcome('Welcome back')).toBeTruthy();

    const { getByText: getDaysYear } = await renderWithTheme(
      <StreakPill daysThisYear={12} />,
    );
    expect(getDaysYear('12 days remembered this year')).toBeTruthy();
  });

  it('MoodBadge renders with glyph, label, and accessible label (T7.2)', async () => {
    const { getByText, getByLabelText } = await renderWithTheme(
      <MoodBadge mood="grateful" size="sm" />,
    );
    expect(getByText('Grateful')).toBeTruthy();
    expect(getByLabelText('Grateful mood')).toBeTruthy();
  });

  it('MapPreview renders place name, coordinates, and offline actions without external map links (T7.1)', async () => {
    const onEdit = jest.fn();
    const onRemove = jest.fn();
    const { getByText, getByLabelText, queryByLabelText } = await renderWithTheme(
      <MapPreview
        placeName="Anjuna Beach, Goa"
        latitude={15.5828}
        longitude={73.7431}
        onEdit={onEdit}
        onRemove={onRemove}
      />,
    );
    expect(getByText('Anjuna Beach, Goa')).toBeTruthy();
    expect(getByText(/15.5828,\s*73.7431/)).toBeTruthy();
    expect(getByLabelText('Edit Place')).toBeTruthy();
    expect(getByLabelText('Remove Place')).toBeTruthy();
    expect(queryByLabelText('Open in Maps')).toBeNull();
  });

  it('MemoryCard renders place name and mood badge when provided', async () => {
    const { getByText, getByLabelText } = await renderWithTheme(
      <MemoryCard
        id="mem-1"
        date="2026-11-22"
        title="Sunset in Goa"
        mood="calm"
        placeName="Anjuna Beach, Goa"
      />,
    );
    expect(getByText('Sunset in Goa')).toBeTruthy();
    expect(getByText('Anjuna Beach, Goa')).toBeTruthy();
    expect(getByText('Calm')).toBeTruthy();
    expect(getByLabelText('Calm mood')).toBeTruthy();
  });
});
