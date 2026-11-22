import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import { useTheme, MoodType, MOOD_KEYS } from '@/src/theme';
import { MoodBadge } from '@/src/components/MoodBadge';
import {
  searchService,
  SearchResult,
  SearchFilters,
} from '@/src/features/search/searchService';

const ALL_MOODS: MoodType[] = MOOD_KEYS;
const AVAILABLE_YEARS = [2026, 2025, 2024, 2023];

export default function SearchScreen() {
  const theme = useTheme();
  const router = useRouter();

  const [query, setQuery] = useState<string>('');
  const [selectedMood, setSelectedMood] = useState<MoodType | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [isHighlightOnly, setIsHighlightOnly] = useState<boolean>(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  // Jump to Date Modal state (T10.2)
  const [isJumpModalOpen, setIsJumpModalOpen] = useState<boolean>(false);
  const [jumpDateInput, setJumpDateInput] = useState<string>(
    format(new Date(), 'yyyy-MM-dd'),
  );
  const [datePrompt, setDatePrompt] = useState<{
    date: string;
    exists: boolean;
  } | null>(null);

  const hasActiveFilters = useMemo(() => {
    return Boolean(
      query.trim() || selectedMood || selectedYear || isHighlightOnly,
    );
  }, [query, selectedMood, selectedYear, isHighlightOnly]);

  const executeSearch = useCallback(async () => {
    if (!hasActiveFilters) {
      setResults([]);
      setHasSearched(false);
      return;
    }

    setIsLoading(true);
    setHasSearched(true);

    const filters: SearchFilters = {
      query: query.trim() || undefined,
      mood: selectedMood || undefined,
      year: selectedYear || undefined,
      isHighlightOnly: isHighlightOnly || undefined,
    };

    try {
      const searchRes = await searchService.search(filters);
      setResults(searchRes);
    } catch {
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  }, [query, selectedMood, selectedYear, isHighlightOnly, hasActiveFilters]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void executeSearch();
    }, 250);

    return () => clearTimeout(timer);
  }, [executeSearch]);

  const handleClearFilters = () => {
    setQuery('');
    setSelectedMood(null);
    setSelectedYear(null);
    setIsHighlightOnly(false);
    setResults([]);
    setHasSearched(false);
  };

  const handleOpenJumpToDate = () => {
    setJumpDateInput(format(new Date(), 'yyyy-MM-dd'));
    setDatePrompt(null);
    setIsJumpModalOpen(true);
  };

  const handlePerformJump = async () => {
    const trimmedDate = jumpDateInput.trim();
    if (!trimmedDate) return;

    try {
      const status = await searchService.checkDateStatus(trimmedDate);
      if (status.exists) {
        setIsJumpModalOpen(false);
        router.push({
          pathname: '/day/[date]',
          params: { date: trimmedDate },
        });
      } else {
        // Show empty-day prompt (T10.2)
        setDatePrompt({
          date: trimmedDate,
          exists: false,
        });
      }
    } catch {
      // Navigate to day on fallback
      setIsJumpModalOpen(false);
      router.push({
        pathname: '/day/[date]',
        params: { date: trimmedDate },
      });
    }
  };

  const handleCaptureForJumpDate = (dateStr: string) => {
    setIsJumpModalOpen(false);
    setDatePrompt(null);
    router.push({
      pathname: '/write',
      params: { date: dateStr },
    });
  };

  const handleViewDayForJumpDate = (dateStr: string) => {
    setIsJumpModalOpen(false);
    setDatePrompt(null);
    router.push({
      pathname: '/day/[date]',
      params: { date: dateStr },
    });
  };

  const formatDateDisplay = (dateStr: string) => {
    try {
      return format(parseISO(dateStr), 'EEEE, MMMM d, yyyy');
    } catch {
      return dateStr;
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      {/* Top Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.outline,
          },
        ]}
      >
        <Text
          style={[
            styles.screenTitle,
            { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
          ]}
        >
          Search
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Jump to date"
          onPress={handleOpenJumpToDate}
          style={({ pressed }) => [
            styles.jumpHeaderButton,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Ionicons
            name="calendar-outline"
            size={16}
            color={theme.colors.primary}
            style={styles.jumpHeaderIcon}
          />
          <Text
            style={[
              styles.jumpHeaderButtonText,
              { color: theme.colors.primary, fontFamily: 'Inter_600SemiBold' },
            ]}
          >
            Jump to Date
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Search Input Bar */}
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Ionicons
            name="search-outline"
            size={20}
            color={theme.colors.onSurfaceMuted}
            style={styles.searchIcon}
          />
          <TextInput
            accessibilityLabel="Search memories input"
            value={query}
            onChangeText={setQuery}
            placeholder="Search notes, places, dates..."
            placeholderTextColor={theme.colors.onSurfaceMuted}
            style={[
              styles.searchInput,
              { color: theme.colors.onSurface, fontFamily: 'Inter_400Regular' },
            ]}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          {query.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search input"
              onPress={() => setQuery('')}
              style={styles.clearButton}
            >
              <Ionicons
                name="close-circle"
                size={18}
                color={theme.colors.onSurfaceMuted}
              />
            </Pressable>
          )}
        </View>

        {/* Filters Section */}
        <View style={styles.filtersContainer}>
          {/* Mood Filters Row (color + glyph + label) */}
          <View style={styles.filterGroup}>
            <Text
              style={[
                styles.filterGroupTitle,
                { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_500Medium' },
              ]}
            >
              Mood
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              {ALL_MOODS.map((mood) => {
                const isSelected = selectedMood === mood;
                return (
                  <Pressable
                    key={mood}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter by ${mood} mood`}
                    onPress={() => setSelectedMood(isSelected ? null : mood)}
                    style={({ pressed }) => [
                      styles.moodFilterPill,
                      {
                        borderColor: isSelected
                          ? theme.colors.primary
                          : theme.colors.outline,
                        borderWidth: isSelected ? 2 : 1,
                        borderRadius: theme.radii.full,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <MoodBadge mood={mood} size="sm" />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Year & Highlights Filter Row */}
          <View style={styles.secondaryFiltersRow}>
            {/* Year Pills */}
            <View style={styles.yearsRow}>
              {AVAILABLE_YEARS.map((year) => {
                const isSelected = selectedYear === year;
                return (
                  <Pressable
                    key={year}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter by year ${year}`}
                    onPress={() => setSelectedYear(isSelected ? null : year)}
                    style={({ pressed }) => [
                      styles.filterChip,
                      {
                        backgroundColor: isSelected
                          ? theme.colors.primary
                          : theme.colors.surfaceVariant,
                        borderColor: isSelected
                          ? theme.colors.primary
                          : theme.colors.outline,
                        borderRadius: theme.radii.full,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        {
                          color: isSelected
                            ? theme.colors.onPrimary
                            : theme.colors.onSurface,
                          fontFamily: 'Inter_600SemiBold',
                        },
                      ]}
                    >
                      {year}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Highlights Only Toggle */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filter by starred highlights"
              onPress={() => setIsHighlightOnly(!isHighlightOnly)}
              style={({ pressed }) => [
                styles.highlightFilterButton,
                {
                  backgroundColor: isHighlightOnly
                    ? theme.colors.primary
                    : theme.colors.surfaceVariant,
                  borderColor: isHighlightOnly
                    ? theme.colors.primary
                    : theme.colors.outline,
                  borderRadius: theme.radii.full,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Ionicons
                name={isHighlightOnly ? 'star' : 'star-outline'}
                size={14}
                color={
                  isHighlightOnly
                    ? theme.colors.onPrimary
                    : theme.colors.onSurface
                }
                style={styles.filterIcon}
              />
              <Text
                style={[
                  styles.filterChipText,
                  {
                    color: isHighlightOnly
                      ? theme.colors.onPrimary
                      : theme.colors.onSurface,
                    fontFamily: 'Inter_600SemiBold',
                  },
                ]}
              >
                Highlights
              </Text>
            </Pressable>
          </View>

          {/* Reset Filters button when active */}
          {hasActiveFilters && (
            <View style={styles.resetRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear all filters"
                onPress={handleClearFilters}
                style={styles.resetButton}
              >
                <Ionicons
                  name="refresh-outline"
                  size={14}
                  color={theme.colors.primary}
                />
                <Text
                  style={[
                    styles.resetText,
                    {
                      color: theme.colors.primary,
                      fontFamily: 'Inter_500Medium',
                    },
                  ]}
                >
                  Clear Filters
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Results Section */}
        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color={theme.colors.primary} />
            <Text
              style={[
                styles.loadingText,
                { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
              ]}
            >
              Searching memories...
            </Text>
          </View>
        ) : hasSearched ? (
          <View style={styles.resultsContainer}>
            <View style={styles.resultsHeader}>
              <Text
                style={[
                  styles.resultsCount,
                  { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_500Medium' },
                ]}
              >
                {results.length === 1
                  ? '1 memory found'
                  : `${results.length} memories found`}
              </Text>
            </View>

            {results.length === 0 ? (
              <View
                style={[
                  styles.emptyResultsBox,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.lg,
                  },
                ]}
              >
                <Ionicons
                  name="search"
                  size={40}
                  color={theme.colors.onSurfaceMuted}
                />
                <Text
                  style={[
                    styles.emptyResultsTitle,
                    { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
                  ]}
                >
                  No memories match your search
                </Text>
                <Text
                  style={[
                    styles.emptyResultsSubtitle,
                    {
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: 'Inter_400Regular',
                    },
                  ]}
                >
                  Try broadening your keyword, picking another year, or clearing mood filters.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear filters to show all"
                  onPress={handleClearFilters}
                  style={({ pressed }) => [
                    styles.emptyActionBtn,
                    {
                      backgroundColor: theme.colors.surfaceVariant,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.full,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.emptyActionText,
                      { color: theme.colors.primary, fontFamily: 'Inter_600SemiBold' },
                    ]}
                  >
                    Clear Filters
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.resultsList}>
                {results.map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={`View memory from ${item.date}`}
                    onPress={() =>
                      router.push({
                        pathname: '/day/[date]',
                        params: { date: item.date },
                      })
                    }
                    style={({ pressed }) => [
                      styles.resultCard,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.lg,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    {/* Date and Badges Row */}
                    <View style={styles.cardTopRow}>
                      <Text
                        style={[
                          styles.cardDate,
                          {
                            color: theme.colors.onSurface,
                            fontFamily: 'Lora_600SemiBold',
                          },
                        ]}
                      >
                        {formatDateDisplay(item.date)}
                      </Text>

                      <View style={styles.cardBadges}>
                        {item.mood && <MoodBadge mood={item.mood} size="sm" />}
                        {item.is_highlight && (
                          <Ionicons
                            name="star"
                            size={16}
                            color={theme.colors.primary}
                          />
                        )}
                      </View>
                    </View>

                    {/* Title */}
                    {item.title && (
                      <Text
                        style={[
                          styles.cardTitle,
                          {
                            color: theme.colors.onSurface,
                            fontFamily: 'Lora_600SemiBold',
                          },
                        ]}
                      >
                        {item.title}
                      </Text>
                    )}

                    {/* Snippet */}
                    {item.snippet && (
                      <Text
                        style={[
                          styles.cardSnippet,
                          {
                            color: theme.colors.onSurfaceMuted,
                            fontFamily: 'Inter_400Regular',
                          },
                        ]}
                        numberOfLines={3}
                      >
                        {item.snippet}
                      </Text>
                    )}

                    {/* Bottom Metadata (Place & Media icons) */}
                    <View style={styles.cardBottomRow}>
                      {item.place_name ? (
                        <View style={styles.cardPlace}>
                          <Ionicons
                            name="location-outline"
                            size={14}
                            color={theme.colors.onSurfaceMuted}
                          />
                          <Text
                            style={[
                              styles.cardPlaceText,
                              {
                                color: theme.colors.onSurfaceMuted,
                                fontFamily: 'Inter_400Regular',
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {item.place_name}
                          </Text>
                        </View>
                      ) : (
                        <View />
                      )}

                      <View style={styles.mediaIndicators}>
                        {item.has_photo && (
                          <Ionicons
                            name="camera-outline"
                            size={16}
                            color={theme.colors.onSurfaceMuted}
                          />
                        )}
                        {item.has_voice && (
                          <Ionicons
                            name="mic-outline"
                            size={16}
                            color={theme.colors.onSurfaceMuted}
                          />
                        )}
                        <Ionicons
                          name="arrow-forward"
                          size={14}
                          color={theme.colors.primary}
                          style={styles.cardArrow}
                        />
                      </View>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ) : (
          /* Zero-state suggestions when no query entered */
          <View style={styles.zeroStateContainer}>
            <Ionicons
              name="search"
              size={48}
              color={theme.colors.onSurfaceMuted}
            />
            <Text
              style={[
                styles.zeroStateTitle,
                { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
              ]}
            >
              Explore Your Memories
            </Text>
            <Text
              style={[
                styles.zeroStateSubtitle,
                {
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: 'Inter_400Regular',
                },
              ]}
            >
              Search by word, feeling, place, or use Jump to Date to travel back to any day.
            </Text>

            <View style={styles.suggestionChips}>
              {['beach', 'family', 'coffee', 'sunset'].map((word) => (
                <Pressable
                  key={word}
                  accessibilityRole="button"
                  accessibilityLabel={`Search suggestion ${word}`}
                  onPress={() => setQuery(word)}
                  style={({ pressed }) => [
                    styles.suggestionPill,
                    {
                      backgroundColor: theme.colors.surfaceVariant,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.full,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.suggestionText,
                      { color: theme.colors.primary, fontFamily: 'Inter_500Medium' },
                    ]}
                  >
                    &ldquo;{word}&rdquo;
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Jump to Date Modal (T10.2) */}
      <Modal
        visible={isJumpModalOpen}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsJumpModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContent,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.lg,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text
                style={[
                  styles.modalTitle,
                  { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
                ]}
              >
                Jump to Date
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close Jump to Date"
                onPress={() => setIsJumpModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons
                  name="close"
                  size={24}
                  color={theme.colors.onSurface}
                />
              </Pressable>
            </View>

            {datePrompt ? (
              /* Empty-Day Prompt (T10.2 AC: opens Day page or empty-day prompt) */
              <View style={styles.emptyPromptBody}>
                <Ionicons
                  name="calendar-outline"
                  size={42}
                  color={theme.colors.primary}
                />
                <Text
                  style={[
                    styles.promptDateText,
                    { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
                  ]}
                >
                  {formatDateDisplay(datePrompt.date)}
                </Text>
                <Text
                  style={[
                    styles.promptDescription,
                    {
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: 'Inter_400Regular',
                    },
                  ]}
                >
                  No memory has been recorded yet for this day. Would you like to write a new memory or open the day page?
                </Text>

                <View style={styles.promptActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Capture Memory for chosen date"
                    onPress={() => handleCaptureForJumpDate(datePrompt.date)}
                    style={({ pressed }) => [
                      styles.promptPrimaryButton,
                      {
                        backgroundColor: theme.colors.primary,
                        borderRadius: theme.radii.full,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <Ionicons
                      name="create-outline"
                      size={18}
                      color={theme.colors.onPrimary}
                      style={styles.btnIconLeft}
                    />
                    <Text
                      style={[
                        styles.promptPrimaryText,
                        {
                          color: theme.colors.onPrimary,
                          fontFamily: 'Inter_600SemiBold',
                        },
                      ]}
                    >
                      Capture Memory
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="View Day Page"
                    onPress={() => handleViewDayForJumpDate(datePrompt.date)}
                    style={({ pressed }) => [
                      styles.promptSecondaryButton,
                      {
                        backgroundColor: theme.colors.surfaceVariant,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.full,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.promptSecondaryText,
                        {
                          color: theme.colors.onSurface,
                          fontFamily: 'Inter_600SemiBold',
                        },
                      ]}
                    >
                      View Day Page
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              /* Date Entry Form */
              <View style={styles.modalBody}>
                <Text
                  style={[
                    styles.modalFieldLabel,
                    {
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: 'Inter_500Medium',
                    },
                  ]}
                >
                  Date (YYYY-MM-DD)
                </Text>

                <TextInput
                  accessibilityLabel="Jump date input"
                  value={jumpDateInput}
                  onChangeText={setJumpDateInput}
                  placeholder="2026-11-22"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  style={[
                    styles.dateInput,
                    {
                      backgroundColor: theme.colors.surfaceVariant,
                      borderColor: theme.colors.outline,
                      color: theme.colors.onSurface,
                      borderRadius: theme.radii.md,
                      fontFamily: 'Inter_600SemiBold',
                    },
                  ]}
                  autoFocus
                />

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Jump to date action"
                  onPress={handlePerformJump}
                  style={({ pressed }) => [
                    styles.modalJumpActionBtn,
                    {
                      backgroundColor: theme.colors.primary,
                      borderRadius: theme.radii.full,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.modalJumpActionText,
                      {
                        color: theme.colors.onPrimary,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    Go to Date
                  </Text>
                  <Ionicons
                    name="arrow-forward"
                    size={16}
                    color={theme.colors.onPrimary}
                    style={styles.jumpArrow}
                  />
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  screenTitle: {
    fontSize: 26,
  },
  jumpHeaderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    minHeight: 40,
  },
  jumpHeaderIcon: {
    marginRight: 6,
  },
  jumpHeaderButtonText: {
    fontSize: 13,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    gap: 16,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderWidth: 1,
    minHeight: 48,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 10,
  },
  clearButton: {
    padding: 4,
  },
  filtersContainer: {
    gap: 12,
  },
  filterGroup: {
    gap: 8,
  },
  filterGroupTitle: {
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chipsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  moodFilterPill: {
    padding: 2,
  },
  secondaryFiltersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  yearsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipText: {
    fontSize: 13,
  },
  highlightFilterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    minHeight: 34,
  },
  filterIcon: {
    marginRight: 6,
  },
  resetRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  resetText: {
    fontSize: 13,
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
  },
  resultsContainer: {
    gap: 12,
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  resultsCount: {
    fontSize: 13,
  },
  emptyResultsBox: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    gap: 10,
  },
  emptyResultsTitle: {
    fontSize: 18,
    textAlign: 'center',
  },
  emptyResultsSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyActionBtn: {
    marginTop: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderWidth: 1,
    minHeight: 44,
  },
  emptyActionText: {
    fontSize: 14,
  },
  resultsList: {
    gap: 12,
  },
  resultCard: {
    padding: 16,
    borderWidth: 1,
    gap: 10,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardDate: {
    fontSize: 15,
  },
  cardBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 18,
    lineHeight: 24,
  },
  cardSnippet: {
    fontSize: 14,
    lineHeight: 20,
  },
  cardBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  cardPlace: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  cardPlaceText: {
    fontSize: 12,
  },
  mediaIndicators: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardArrow: {
    marginLeft: 4,
  },
  zeroStateContainer: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  zeroStateTitle: {
    fontSize: 20,
    marginTop: 4,
  },
  zeroStateSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 24,
  },
  suggestionChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  suggestionPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    minHeight: 38,
  },
  suggestionText: {
    fontSize: 13,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 360,
    padding: 20,
    borderWidth: 1,
    gap: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 20,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalBody: {
    gap: 14,
  },
  modalFieldLabel: {
    fontSize: 13,
  },
  dateInput: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    minHeight: 48,
  },
  modalJumpActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    minHeight: 48,
    marginTop: 4,
  },
  modalJumpActionText: {
    fontSize: 15,
  },
  jumpArrow: {
    marginLeft: 6,
  },
  emptyPromptBody: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  promptDateText: {
    fontSize: 18,
    textAlign: 'center',
  },
  promptDescription: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 8,
  },
  promptActions: {
    width: '100%',
    gap: 10,
    marginTop: 8,
  },
  promptPrimaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    minHeight: 48,
  },
  btnIconLeft: {
    marginRight: 6,
  },
  promptPrimaryText: {
    fontSize: 14,
  },
  promptSecondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderWidth: 1,
    minHeight: 48,
  },
  promptSecondaryText: {
    fontSize: 14,
  },
});
