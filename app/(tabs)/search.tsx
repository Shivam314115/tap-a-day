import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  FlatList,
  ScrollView,
  Pressable,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import { useTheme, useJournalFont, MoodType, MOOD_KEYS } from '@/src/theme';
import {
  MoodBadge,
  NotebookBackground,
  PaperSurface,
  HandDrawnHighlight,
} from '@/src/components';
import {
  AnimatedDoodleCharacter,
  AnimatedNotebookEntrance,
  AnimatedPencilLoader,
} from '@/src/animation';
import {
  searchService,
  SearchResult,
  SearchFilters,
} from '@/src/features/search/searchService';

const ALL_MOODS: MoodType[] = MOOD_KEYS;
const AVAILABLE_YEARS = [2026, 2025, 2024, 2023];

export default function SearchScreen() {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const router = useRouter();
  const params = useLocalSearchParams<{ collectionId?: string; collectionName?: string }>();

  const [query, setQuery] = useState<string>('');
  const [selectedMood, setSelectedMood] = useState<MoodType | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [isHighlightOnly, setIsHighlightOnly] = useState<boolean>(false);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(params.collectionId ?? null);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(false);
  const [isJumpModalOpen, setIsJumpModalOpen] = useState<boolean>(false);
  const [jumpDateInput, setJumpDateInput] = useState<string>(
    format(new Date(), 'yyyy-MM-dd'),
  );
  const [datePrompt, setDatePrompt] = useState<{
    date: string;
    exists: boolean;
  } | null>(null);

  const searchSeqRef = useRef(0);

  const hasActiveFilters = useMemo(() => {
    return Boolean(
      query.trim() || selectedMood || selectedYear || isHighlightOnly || selectedCollectionId,
    );
  }, [query, selectedMood, selectedYear, isHighlightOnly, selectedCollectionId]);

  const executeSearch = useCallback(async () => {
    const seq = ++searchSeqRef.current;
    if (!hasActiveFilters) {
      setResults([]);
      setHasSearched(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setHasSearched(true);

    const filters: SearchFilters = {
      query: query.trim() || undefined,
      mood: selectedMood || undefined,
      year: selectedYear || undefined,
      isHighlightOnly: isHighlightOnly || undefined,
      collectionId: selectedCollectionId || undefined,
    };

    try {
      const searchRes = await searchService.search(filters);
      if (seq === searchSeqRef.current) {
        setResults(searchRes);
      }
    } catch {
      if (seq === searchSeqRef.current) {
        setResults([]);
      }
    } finally {
      if (seq === searchSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [query, selectedMood, selectedYear, isHighlightOnly, selectedCollectionId, hasActiveFilters]);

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
    setSelectedCollectionId(null);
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
        setDatePrompt({
          date: trimmedDate,
          exists: false,
        });
      }
    } catch {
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
    <NotebookBackground variant="subtlePaper">
      <SafeAreaView style={styles.safeArea}>
        {/* Top Header */}
        <View
          style={[
            styles.header,
            { borderBottomColor: theme.colors.notebook.notebookBlue },
          ]}
        >
          <Text
            style={[
              styles.screenTitle,
              {
                color: theme.colors.onSurface,
                fontFamily: theme.fonts.uiBold,
              },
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
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.primary,
                borderRadius: theme.radii.full,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons
              name="calendar-outline"
              size={15}
              color={theme.colors.primary}
              style={styles.jumpHeaderIcon}
            />
            <Text
              style={[
                styles.jumpHeaderButtonText,
                { color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              Jump to Date
            </Text>
          </Pressable>
        </View>

        <FlatList
          data={!isLoading && hasSearched ? results : []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          removeClippedSubviews
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          ListHeaderComponent={
            <View>
              {/* Underlined Paper Search Field */}
          <View
            style={[
              styles.searchBar,
              {
                borderBottomColor: isSearchFocused
                  ? theme.colors.primary
                  : theme.colors.inkOutline,
                borderBottomWidth: isSearchFocused ? 2 : 1.5,
              },
            ]}
          >
            <Ionicons
              name="search-outline"
              size={20}
              color={theme.colors.primary}
              style={styles.searchIcon}
            />
            <TextInput
              accessibilityLabel="Search memories input"
              value={query}
              onChangeText={setQuery}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              placeholder="Search notes, places, dates..."
              placeholderTextColor={theme.colors.onSurfaceMuted}
              style={[
                styles.searchInput,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.ui },
              ]}
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
            {query.length > 0 && (
              <AnimatedNotebookEntrance translateY={0}>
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
              </AnimatedNotebookEntrance>
            )}
          </View>

          <View style={styles.collectionShortcutRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Manage memory collections"
              onPress={() => router.push('/collections' as any)}
              style={({ pressed }) => [
                styles.collectionShortcut,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.full,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <Ionicons name="albums-outline" size={15} color={theme.colors.notebook.violet} />
              <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>
                {selectedCollectionId ? `Collection · ${params.collectionName ?? 'filtered'}` : 'Collections'}
              </Text>
              {selectedCollectionId && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear collection filter"
                  onPress={() => setSelectedCollectionId(null)}
                >
                  <Ionicons name="close-circle" size={16} color={theme.colors.onSurfaceMuted} />
                </Pressable>
              )}
            </Pressable>
          </View>

          {/* Filters Section */}
          <View style={styles.filtersContainer}>
            {/* Mood Filters Row */}
            <View style={styles.filterGroup}>
              <Text
                style={[
                  styles.filterGroupTitle,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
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
                            : 'transparent',
                          borderWidth: isSelected ? 1.5 : 0,
                          borderRadius: theme.radii.full,
                          padding: isSelected ? 2 : 0,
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
                            : theme.colors.surface,
                          borderColor: isSelected
                            ? theme.colors.inkOutline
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
                            fontFamily: theme.fonts.uiSemiBold,
                          },
                        ]}
                      >
                        {year}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Filter by starred highlights"
                onPress={() => setIsHighlightOnly(!isHighlightOnly)}
                style={({ pressed }) => [
                  styles.highlightFilterButton,
                  {
                    backgroundColor: isHighlightOnly
                      ? theme.colors.notebook.highlight
                      : theme.colors.surface,
                    borderColor: isHighlightOnly
                      ? theme.colors.inkOutline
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
                      ? theme.colors.notebook.highlightInk
                      : theme.colors.onSurface
                  }
                  style={styles.filterIcon}
                />
                <Text
                  style={[
                    styles.filterChipText,
                    {
                      color: isHighlightOnly
                        ? theme.colors.notebook.highlightInk
                        : theme.colors.onSurface,
                      fontFamily: theme.fonts.uiSemiBold,
                    },
                  ]}
                >
                  Highlights
                </Text>
              </Pressable>
            </View>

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
                      { color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold },
                    ]}
                  >
                    Clear Filters
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* Results Header or Loading / Empty States */}
          {!isLoading && hasSearched && results.length > 0 && (
            <View style={[styles.resultsHeader, { marginBottom: 10 }]}>
              <Text
                style={[
                  styles.resultsCount,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                {results.length === 1
                  ? '1 memory found'
                  : `${results.length} memories found`}
              </Text>
            </View>
          )}
            </View>
          }
          ListEmptyComponent={
            isLoading ? (
              <View style={styles.loadingContainer}>
                <AnimatedPencilLoader
                  color={theme.colors.primary}
                  label="Searching memories..."
                />
              </View>
            ) : hasSearched ? (
              <View style={styles.resultsContainer}>
                <View style={styles.resultsHeader}>
                  <Text
                    style={[
                      styles.resultsCount,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                    ]}
                  >
                    0 memories found
                  </Text>
                </View>

                <PaperSurface style={styles.emptyResultsBox}>
                  <Ionicons
                    name="search-outline"
                    size={36}
                    color={theme.colors.notebook.violet}
                  />
                  <Text
                    style={[
                      styles.emptyResultsTitle,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    No memories match your search
                  </Text>
                  <Text
                    style={[
                      styles.emptyResultsSubtitle,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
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
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.primary,
                        borderRadius: theme.radii.sm,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.emptyActionText,
                        { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      CLEAR FILTERS
                    </Text>
                  </Pressable>
                </PaperSurface>
              </View>
            ) : (
              /* Zero-state exploration */
              <View style={styles.zeroStateContainer}>
                <AnimatedDoodleCharacter>
                  <View
                    style={[
                      styles.zeroIconCircle,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.full,
                      },
                    ]}
                  >
                    <Ionicons
                      name="search-outline"
                      size={30}
                      color={theme.colors.notebook.violet}
                    />
                  </View>
                </AnimatedDoodleCharacter>
                <Text
                  style={[
                    styles.zeroStateTitle,
                    {
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiBold,
                    },
                  ]}
                >
                  Explore Your Memories
                </Text>
                <Text
                  style={[
                    styles.zeroStateSubtitle,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Search by word, feeling, place, or use Jump to Date to travel back to any page.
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
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.full,
                          opacity: pressed ? 0.75 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.suggestionText,
                          { color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        &ldquo;{word}&rdquo;
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )
          }
          renderItem={({ item, index: idx }) => (
            <AnimatedNotebookEntrance index={idx}>
              <Pressable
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
                  theme.shadows.paper,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.outline,
                    borderLeftColor: theme.colors.notebook.marginPink,
                    borderRadius: theme.radii.sm,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
              >
                <View style={styles.cardTopRow}>
                  <Text
                    style={[
                      styles.cardDate,
                      {
                        color: theme.colors.onSurfaceMuted,
                        fontFamily: theme.fonts.uiMedium,
                      },
                    ]}
                  >
                    {formatDateDisplay(item.date)}
                  </Text>

                  <View style={styles.cardBadges}>
                    {item.mood && <MoodBadge mood={item.mood} size="sm" />}
                    {item.is_highlight && <HandDrawnHighlight />}
                    {item.is_pinned && (
                      <Ionicons
                        name="bookmark"
                        size={16}
                        color={theme.colors.primary}
                        accessibilityLabel="Pinned memory"
                      />
                    )}
                  </View>
                </View>

                {item.title && (
                  <Text
                    style={[
                      styles.cardTitle,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: journalFont.fontFamily,
                      },
                    ]}
                  >
                    {item.title}
                  </Text>
                )}

                {item.snippet && (
                  <Text
                    style={[
                      styles.cardSnippet,
                      {
                        color: theme.colors.onSurfaceMuted,
                        fontFamily: journalFont.fontFamily,
                      },
                    ]}
                    numberOfLines={3}
                  >
                    {item.snippet}
                  </Text>
                )}

                <View style={styles.cardBottomRow}>
                  {item.place_name ? (
                    <View style={styles.cardPlace}>
                      <Ionicons
                        name="location-outline"
                        size={14}
                        color={theme.colors.primary}
                      />
                      <Text
                        style={[
                          styles.cardPlaceText,
                          { color: theme.colors.primary, fontFamily: theme.fonts.uiMedium },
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
                    {item.has_video && (
                      <Ionicons
                        name="videocam-outline"
                        size={16}
                        color={theme.colors.primary}
                      />
                    )}
                    {item.has_voice && (
                      <Ionicons
                        name="mic-outline"
                        size={16}
                        color={theme.colors.notebook.violet}
                      />
                    )}
                    <Ionicons
                      name="arrow-forward"
                      size={15}
                      color={theme.colors.primary}
                      style={styles.cardArrow}
                    />
                  </View>
                </View>
              </Pressable>
            </AnimatedNotebookEntrance>
          )}
        />

        {/* Jump to Date Modal */}
        <Modal
          visible={isJumpModalOpen}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setIsJumpModalOpen(false)}
        >
          <View style={[styles.modalOverlay, { backgroundColor: theme.colors.backdrop }]}>
            <View
              style={[
                styles.modalContent,
                theme.shadows.sheet,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.md,
                  borderWidth: 1,
                },
              ]}
            >
              <View style={styles.modalHeader}>
                <Text
                  style={[
                    styles.modalTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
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
                  <Ionicons name="close" size={24} color={theme.colors.onSurface} />
                </Pressable>
              </View>

              {datePrompt ? (
                <View style={styles.emptyPromptBody}>
                  <Ionicons
                    name="calendar-outline"
                    size={40}
                    color={theme.colors.primary}
                  />
                  <Text
                    style={[
                      styles.promptDateText,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                    ]}
                  >
                    {formatDateDisplay(datePrompt.date)}
                  </Text>
                  <Text
                    style={[
                      styles.promptDescription,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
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
                          borderRadius: theme.radii.sm,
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
                          { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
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
                          backgroundColor: theme.colors.background,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.promptSecondaryText,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        View Day Page
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={styles.modalBody}>
                  <Text
                    style={[
                      styles.modalFieldLabel,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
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
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.outline,
                        color: theme.colors.onSurface,
                        borderRadius: theme.radii.sm,
                        fontFamily: theme.fonts.uiSemiBold,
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
                        borderRadius: theme.radii.sm,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modalJumpActionText,
                        { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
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
    </NotebookBackground>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  collectionShortcutRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  collectionShortcut: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  screenTitle: {
    fontSize: 32,
    lineHeight: 38,
  },
  jumpHeaderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    minHeight: 36,
  },
  jumpHeaderIcon: {
    marginRight: 6,
  },
  jumpHeaderButtonText: {
    fontSize: 13,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 48,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    paddingBottom: 4,
    minHeight: 48,
    marginBottom: 18,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 8,
  },
  clearButton: {
    padding: 4,
  },
  filtersContainer: {
    gap: 14,
    marginBottom: 20,
  },
  filterGroup: {
    gap: 8,
  },
  filterGroupTitle: {
    fontSize: 12,
  },
  chipsScroll: {
    gap: 8,
    paddingRight: 12,
    alignItems: 'center',
  },
  moodFilterPill: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryFiltersRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  yearsRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    minHeight: 34,
    justifyContent: 'center',
  },
  filterChipText: {
    fontSize: 12,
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
    marginRight: 5,
  },
  resetRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
  },
  resetText: {
    fontSize: 13,
  },
  loadingContainer: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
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
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  emptyResultsTitle: {
    fontSize: 22,
    lineHeight: 28,
    textAlign: 'center',
  },
  emptyResultsSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyActionBtn: {
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
  },
  emptyActionText: {
    fontSize: 13,
  },
  resultsList: {
    gap: 14,
  },
  resultCard: {
    padding: 16,
    borderWidth: 1,
    borderLeftWidth: 4,
    gap: 8,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cardDate: {
    fontSize: 15,
    lineHeight: 20,
    flex: 1,
  },
  cardBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardTitle: {
    fontSize: 21,
    lineHeight: 27,
  },
  cardSnippet: {
    fontSize: 16,
    lineHeight: 24,
  },
  cardBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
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
    marginLeft: 2,
  },
  zeroStateContainer: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 12,
  },
  zeroIconCircle: {
    width: 64,
    height: 64,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  zeroStateTitle: {
    fontSize: 24,
    lineHeight: 30,
  },
  zeroStateSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
    paddingHorizontal: 16,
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
  },
  suggestionText: {
    fontSize: 13,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    width: '100%',
    maxWidth: 340,
    padding: 22,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 22,
    lineHeight: 28,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalBody: {
    gap: 12,
  },
  modalFieldLabel: {
    fontSize: 13,
  },
  dateInput: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  modalJumpActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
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
  },
  promptDateText: {
    fontSize: 18,
    textAlign: 'center',
  },
  promptDescription: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  promptActions: {
    width: '100%',
    gap: 10,
    marginTop: 6,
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
    fontSize: 15,
  },
  promptSecondaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderWidth: 1,
    minHeight: 48,
  },
  promptSecondaryText: {
    fontSize: 15,
  },
});
