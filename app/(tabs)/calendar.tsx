import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  format,
  parseISO,
  startOfMonth,
  getDaysInMonth,
  getDay,
  addMonths,
  subMonths,
  isToday,
  isFuture,
  setYear,
  setMonth,
} from 'date-fns';
import { useTheme, MoodType, MOOD_KEYS } from '@/src/theme';
import { CalendarDayCell } from '@/src/components/CalendarDayCell';
import { MoodBadge } from '@/src/components/MoodBadge';
import { YearHeatmap } from '@/src/components/YearHeatmap';
import {
  localMemoryRepository,
  LocalMemory,
} from '@/src/features/memories/localMemoryRepository';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ALL_MOODS: MoodType[] = MOOD_KEYS;

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export default function CalendarScreen() {
  const theme = useTheme();
  const router = useRouter();

  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(
    format(new Date(), 'yyyy-MM-dd'),
  );
  const [memories, setMemories] = useState<LocalMemory[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'month' | 'year'>('month');
  const [yearCounts, setYearCounts] = useState<Record<string, number>>({});

  // Month & Year Picker Modal state (T8.3)
  const [isPickerOpen, setIsPickerOpen] = useState<boolean>(false);
  const [pickerYear, setPickerYear] = useState<number>(new Date().getFullYear());

  useEffect(() => {
    let isMounted = true;
    async function fetchMemories() {
      try {
        const all = await localMemoryRepository.getAllMemories();
        const counts = await localMemoryRepository.getItemCountsByDateForYear(
          currentMonth.getFullYear(),
        );
        if (isMounted) {
          setMemories(all);
          setYearCounts(counts);
          setIsLoading(false);
        }
      } catch {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }
    void fetchMemories();
    return () => {
      isMounted = false;
    };
  }, [currentMonth]);

  // Index memories by YYYY-MM-DD for O(1) cell lookup
  const memoriesByDate = useMemo(() => {
    const map = new Map<string, LocalMemory>();
    for (const mem of memories) {
      map.set(mem.date, mem);
    }
    return map;
  }, [memories]);

  const selectedMemory = useMemo(() => {
    return memoriesByDate.get(selectedDate);
  }, [memoriesByDate, selectedDate]);

  // Navigation handlers
  const handlePrevMonth = () => {
    setCurrentMonth((prev) => subMonths(prev, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth((prev) => addMonths(prev, 1));
  };

  const handleJumpToToday = () => {
    const today = new Date();
    setCurrentMonth(today);
    setSelectedDate(format(today, 'yyyy-MM-dd'));
  };

  const handleOpenPicker = () => {
    setPickerYear(currentMonth.getFullYear());
    setIsPickerOpen(true);
  };

  const handleSelectMonth = (monthIndex: number) => {
    const updated = setMonth(setYear(currentMonth, pickerYear), monthIndex);
    setCurrentMonth(updated);
    setIsPickerOpen(false);
  };

  const handleDayPress = (dateStr: string) => {
    if (selectedDate === dateStr) {
      router.push({
        pathname: '/day/[date]',
        params: { date: dateStr },
      });
    } else {
      setSelectedDate(dateStr);
    }
  };

  const handleOpenDay = (dateStr: string) => {
    router.push({
      pathname: '/day/[date]',
      params: { date: dateStr },
    });
  };

  const handleWriteMemory = (dateStr: string) => {
    router.push({
      pathname: '/write',
      params: { date: dateStr },
    });
  };

  // Calendar grid calculations
  const monthStart = startOfMonth(currentMonth);
  const startDayOffset = getDay(monthStart); // 0 (Sun) to 6 (Sat)
  const totalDaysInMonth = getDaysInMonth(currentMonth);

  const formattedMonthTitle = format(currentMonth, 'MMMM yyyy');
  const formattedSelectedDate = useMemo(() => {
    try {
      return format(parseISO(selectedDate), 'EEEE, MMMM d, yyyy');
    } catch {
      return selectedDate;
    }
  }, [selectedDate]);

  const isSelectedDateFuture = useMemo(() => {
    try {
      return isFuture(parseISO(selectedDate));
    } catch {
      return false;
    }
  }, [selectedDate]);

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Header */}
        <View style={styles.topHeader}>
          <Text
            style={[
              styles.screenTitle,
              { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
            ]}
          >
            Calendar
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Jump to today"
            onPress={handleJumpToToday}
            style={({ pressed }) => [
              styles.todayButton,
              {
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons
              name="today-outline"
              size={16}
              color={theme.colors.primary}
              style={styles.todayIcon}
            />
            <Text
              style={[
                styles.todayButtonText,
                { color: theme.colors.primary, fontFamily: 'Inter_600SemiBold' },
              ]}
            >
              Today
            </Text>
          </Pressable>
        </View>

        {/* View Mode Toggle: Month vs Year */}
        <View style={styles.viewToggleRow}>
          <View
            style={[
              styles.viewToggleContainer,
              {
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Switch to Month view"
              onPress={() => setViewMode('month')}
              style={[
                styles.viewToggleButton,
                viewMode === 'month' && {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.full,
                },
              ]}
            >
              <Text
                style={[
                  styles.viewToggleText,
                  {
                    color:
                      viewMode === 'month'
                        ? theme.colors.onPrimary
                        : theme.colors.onSurfaceMuted,
                    fontFamily: 'Inter_600SemiBold',
                  },
                ]}
              >
                Month
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Switch to Year view"
              onPress={() => setViewMode('year')}
              style={[
                styles.viewToggleButton,
                viewMode === 'year' && {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.full,
                },
              ]}
            >
              <Text
                style={[
                  styles.viewToggleText,
                  {
                    color:
                      viewMode === 'year'
                        ? theme.colors.onPrimary
                        : theme.colors.onSurfaceMuted,
                    fontFamily: 'Inter_600SemiBold',
                  },
                ]}
              >
                Year
              </Text>
            </Pressable>
          </View>
        </View>

        {viewMode === 'year' ? (
          <YearHeatmap
            year={currentMonth.getFullYear()}
            itemCountsByDate={yearCounts}
            onSelectDate={(date) => {
              setSelectedDate(date);
              router.push({
                pathname: '/day/[date]',
                params: { date },
              });
            }}
            onSelectMonth={(monthIdx) => {
              const updated = setMonth(currentMonth, monthIdx);
              setCurrentMonth(updated);
              setViewMode('month');
            }}
            onChangeYear={(newYear) => {
              const updated = setYear(currentMonth, newYear);
              setCurrentMonth(updated);
            }}
          />
        ) : (
          <>
            {/* Month Navigation & Title */}
            <View style={styles.monthNavRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={handlePrevMonth}
            style={({ pressed }) => [
              styles.navIconButton,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            <Ionicons
              name="chevron-back"
              size={20}
              color={theme.colors.onSurface}
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Select month and year"
            onPress={handleOpenPicker}
            style={({ pressed }) => [
              styles.monthTitleButton,
              {
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.monthTitleText,
                { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
              ]}
            >
              {formattedMonthTitle}
            </Text>
            <Ionicons
              name="chevron-down"
              size={16}
              color={theme.colors.onSurfaceMuted}
              style={styles.chevronIcon}
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={handleNextMonth}
            style={({ pressed }) => [
              styles.navIconButton,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.colors.onSurface}
            />
          </Pressable>
        </View>

        {/* Weekdays Header */}
        <View style={styles.weekdayRow}>
          {WEEKDAYS.map((day) => (
            <View key={day} style={styles.weekdayCell}>
              <Text
                style={[
                  styles.weekdayText,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: 'Inter_500Medium',
                  },
                ]}
              >
                {day}
              </Text>
            </View>
          ))}
        </View>

        {/* Month Grid */}
        <View
          style={[
            styles.calendarCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.lg,
            },
          ]}
        >
          {isLoading && memories.length === 0 ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="small" color={theme.colors.primary} />
            </View>
          ) : (
            <View style={styles.grid}>
              {/* Blank offset cells */}
              {Array.from({ length: startDayOffset }).map((_, index) => (
                <View
                  key={`blank-${index}`}
                  style={[
                    styles.gridCellWrapper,
                    { minHeight: theme.spacing.minTouchTarget },
                  ]}
                />
              ))}

              {/* Day cells */}
              {Array.from({ length: totalDaysInMonth }).map((_, index) => {
                const dayNum = index + 1;
                const dayDate = setYear(
                  setMonth(new Date(currentMonth), currentMonth.getMonth()),
                  currentMonth.getFullYear(),
                );
                dayDate.setDate(dayNum);

                const dateStr = format(dayDate, 'yyyy-MM-dd');
                const mem = memoriesByDate.get(dateStr);
                const dayIsToday = isToday(dayDate);
                const dayIsFuture = isFuture(dayDate);
                const dayIsSelected = selectedDate === dateStr;

                return (
                  <View key={dateStr} style={styles.gridCellWrapper}>
                    <CalendarDayCell
                      dayNumber={dayNum}
                      dateString={dateStr}
                      mood={(mem?.mood as MoodType) || undefined}
                      hasMemory={Boolean(mem)}
                      isHighlight={Boolean(mem?.is_highlight)}
                      isToday={dayIsToday}
                      isFuture={dayIsFuture}
                      isSelected={dayIsSelected}
                      onPress={() => handleDayPress(dateStr)}
                    />
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Selected Day Preview Card */}
        <View
          style={[
            styles.selectedDayCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.lg,
            },
          ]}
        >
          <View style={styles.selectedDayHeader}>
            <View style={styles.selectedDayTitleCol}>
              <Text
                style={[
                  styles.selectedDayDate,
                  { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
                ]}
              >
                {formattedSelectedDate}
              </Text>
            </View>

            {selectedMemory?.mood && (
              <MoodBadge mood={selectedMemory.mood as MoodType} size="sm" />
            )}
          </View>

          {selectedMemory ? (
            <View style={styles.memoryDetails}>
              {selectedMemory.title && (
                <Text
                  style={[
                    styles.memoryTitleText,
                    { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
                  ]}
                  numberOfLines={2}
                >
                  {selectedMemory.title}
                </Text>
              )}

              {selectedMemory.place_name && (
                <View style={styles.placeRow}>
                  <Ionicons
                    name="location-outline"
                    size={14}
                    color={theme.colors.onSurfaceMuted}
                  />
                  <Text
                    style={[
                      styles.placeText,
                      {
                        color: theme.colors.onSurfaceMuted,
                        fontFamily: 'Inter_400Regular',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {selectedMemory.place_name}
                  </Text>
                </View>
              )}

              <View style={styles.cardActionsRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Read Story"
                  onPress={() =>
                    router.push({
                      pathname: '/story/[date]' as any,
                      params: { date: selectedDate },
                    })
                  }
                  style={({ pressed }) => [
                    styles.actionSecondaryButton,
                    {
                      backgroundColor: theme.colors.surfaceVariant,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.full,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name="book-outline"
                    size={16}
                    color={theme.colors.onSurface}
                    style={styles.actionIconLeft}
                  />
                  <Text
                    style={[
                      styles.actionSecondaryButtonText,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    Read Story
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open Day"
                  onPress={() => handleOpenDay(selectedDate)}
                  style={({ pressed }) => [
                    styles.actionButton,
                    {
                      backgroundColor: theme.colors.primary,
                      borderRadius: theme.radii.full,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.actionButtonText,
                      {
                        color: theme.colors.onPrimary,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    Open Day
                  </Text>
                  <Ionicons
                    name="arrow-forward"
                    size={16}
                    color={theme.colors.onPrimary}
                    style={styles.actionIcon}
                  />
                </Pressable>
              </View>
            </View>
          ) : isSelectedDateFuture ? (
            <View style={styles.emptyDetails}>
              <Ionicons
                name="time-outline"
                size={24}
                color={theme.colors.onSurfaceMuted}
              />
              <Text
                style={[
                  styles.emptyStateText,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: 'Inter_400Regular',
                  },
                ]}
              >
                Future date — memories will unfold soon.
              </Text>
            </View>
          ) : (
            <View style={styles.emptyDetails}>
              <Text
                style={[
                  styles.emptyStateText,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: 'Inter_400Regular',
                  },
                ]}
              >
                No memory recorded for this day.
              </Text>

              <View style={styles.cardActionsRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add Memory for this day"
                  onPress={() => handleWriteMemory(selectedDate)}
                  style={({ pressed }) => [
                    styles.actionButton,
                    {
                      backgroundColor: theme.colors.primary,
                      borderRadius: theme.radii.full,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name="add"
                    size={18}
                    color={theme.colors.onPrimary}
                    style={styles.actionIconLeft}
                  />
                  <Text
                    style={[
                      styles.actionButtonText,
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
                  accessibilityLabel="Open Day"
                  onPress={() => handleOpenDay(selectedDate)}
                  style={({ pressed }) => [
                    styles.actionSecondaryButton,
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
                      styles.actionSecondaryButtonText,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    Open Day
                  </Text>
                  <Ionicons
                    name="arrow-forward"
                    size={16}
                    color={theme.colors.onSurface}
                    style={styles.actionIcon}
                  />
                </Pressable>
              </View>
            </View>
          )}
        </View>

        {/* Mood Legend */}
        <View style={styles.legendContainer}>
          <Text
            style={[
              styles.legendTitle,
              { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_500Medium' },
            ]}
          >
            Mood Palette
          </Text>
          <View style={styles.legendPills}>
            {ALL_MOODS.map((mood) => (
              <View key={mood} style={styles.legendPillWrapper}>
                <MoodBadge mood={mood} size="sm" />
              </View>
            ))}
          </View>
        </View>
      </>
    )}
      </ScrollView>

      {/* Month & Year Picker Modal (T8.3) */}
      <Modal
        visible={isPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsPickerOpen(false)}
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
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <Text
                style={[
                  styles.modalTitle,
                  {
                    color: theme.colors.onSurface,
                    fontFamily: 'Lora_600SemiBold',
                  },
                ]}
              >
                Jump to Month
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close date picker"
                onPress={() => setIsPickerOpen(false)}
                style={({ pressed }) => [
                  styles.modalCloseButton,
                  { opacity: pressed ? 0.6 : 1 },
                ]}
              >
                <Ionicons
                  name="close"
                  size={22}
                  color={theme.colors.onSurface}
                />
              </Pressable>
            </View>

            {/* Year Selector */}
            <View style={styles.yearRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous year"
                onPress={() => setPickerYear((y) => y - 1)}
                style={({ pressed }) => [
                  styles.yearNavButton,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderRadius: theme.radii.full,
                    opacity: pressed ? 0.6 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="chevron-back"
                  size={18}
                  color={theme.colors.onSurface}
                />
              </Pressable>

              <Text
                style={[
                  styles.yearDisplay,
                  {
                    color: theme.colors.onSurface,
                    fontFamily: 'Lora_600SemiBold',
                  },
                ]}
              >
                {pickerYear}
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next year"
                onPress={() => setPickerYear((y) => y + 1)}
                style={({ pressed }) => [
                  styles.yearNavButton,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderRadius: theme.radii.full,
                    opacity: pressed ? 0.6 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={theme.colors.onSurface}
                />
              </Pressable>
            </View>

            {/* 12 Months Grid */}
            <View style={styles.monthsGrid}>
              {MONTH_NAMES.map((name, index) => {
                const isCurrentSelection =
                  currentMonth.getFullYear() === pickerYear &&
                  currentMonth.getMonth() === index;

                return (
                  <Pressable
                    key={name}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${name} ${pickerYear}`}
                    onPress={() => handleSelectMonth(index)}
                    style={({ pressed }) => [
                      styles.monthGridItem,
                      {
                        backgroundColor: isCurrentSelection
                          ? theme.colors.primary
                          : theme.colors.surfaceVariant,
                        borderColor: isCurrentSelection
                          ? theme.colors.primary
                          : theme.colors.outline,
                        borderRadius: theme.radii.md,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.monthGridItemText,
                        {
                          color: isCurrentSelection
                            ? theme.colors.onPrimary
                            : theme.colors.onSurface,
                          fontFamily: isCurrentSelection
                            ? 'Inter_600SemiBold'
                            : 'Inter_500Medium',
                        },
                      ]}
                    >
                      {name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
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
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  viewToggleRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 16,
  },
  viewToggleContainer: {
    flexDirection: 'row',
    borderWidth: 1,
    padding: 3,
    alignItems: 'center',
  },
  viewToggleButton: {
    paddingHorizontal: 20,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 36,
  },
  viewToggleText: {
    fontSize: 13,
  },
  screenTitle: {
    fontSize: 26,
  },
  todayButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    minHeight: 40,
  },
  todayIcon: {
    marginRight: 6,
  },
  todayButtonText: {
    fontSize: 13,
  },
  monthNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  navIconButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  monthTitleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    minHeight: 44,
  },
  monthTitleText: {
    fontSize: 18,
  },
  chevronIcon: {
    marginLeft: 8,
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekdayCell: {
    width: `${100 / 7}%`,
    alignItems: 'center',
    paddingVertical: 4,
  },
  weekdayText: {
    fontSize: 12,
  },
  calendarCard: {
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    marginBottom: 16,
  },
  loadingBox: {
    paddingVertical: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  gridCellWrapper: {
    width: `${100 / 7}%`,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  selectedDayCard: {
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  selectedDayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  selectedDayTitleCol: {
    flex: 1,
    marginRight: 8,
  },
  selectedDayDate: {
    fontSize: 16,
  },
  memoryDetails: {
    gap: 8,
  },
  memoryTitleText: {
    fontSize: 17,
    lineHeight: 22,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  placeText: {
    fontSize: 13,
  },
  cardActionsRow: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 48,
  },
  actionButtonText: {
    fontSize: 14,
  },
  actionIcon: {
    marginLeft: 6,
  },
  actionIconLeft: {
    marginRight: 6,
  },
  actionSecondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    minHeight: 48,
  },
  actionSecondaryButtonText: {
    fontSize: 14,
  },
  emptyDetails: {
    paddingVertical: 8,
    gap: 12,
    alignItems: 'center',
  },
  emptyStateText: {
    fontSize: 14,
    textAlign: 'center',
  },
  addMemoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    minHeight: 44,
  },
  addIcon: {
    marginRight: 6,
  },
  addMemoryText: {
    fontSize: 14,
  },
  legendContainer: {
    marginTop: 4,
  },
  legendTitle: {
    fontSize: 12,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  legendPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  legendPillWrapper: {
    marginBottom: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
  },
  modalCloseButton: {
    padding: 4,
  },
  yearRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  yearNavButton: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  yearDisplay: {
    fontSize: 20,
  },
  monthsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
  },
  monthGridItem: {
    width: '30%',
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    minHeight: 44,
  },
  monthGridItemText: {
    fontSize: 14,
  },
});
