import React, { useState, useMemo, useCallback, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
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
import { useTheme, useJournalFont, MoodType } from '@/src/theme';
import {
  AnimatedNotebookEntrance,
  AnimatedPencilLoader,
  isTestEnvironment,
  useReducedMotion,
} from '@/src/animation';
import { haptics } from '@/src/platform/haptics';
import {
  CalendarDayCell,
  MoodBadge,
  YearHeatmap,
  NotebookBackground,
  PaperNote,
  HandDrawnHighlight,
} from '@/src/components';
import {
  localMemoryRepository,
  LocalMemory,
} from '@/src/features/memories/localMemoryRepository';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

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
  const journalFont = useJournalFont();
  const reducedMotion = useReducedMotion();
  const router = useRouter();

  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(
    format(new Date(), 'yyyy-MM-dd'),
  );
  const [memories, setMemories] = useState<LocalMemory[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'month' | 'year'>('month');
  const [yearCounts, setYearCounts] = useState<Record<string, number>>({});

  // Month & Year Picker Modal state
  const [isPickerOpen, setIsPickerOpen] = useState<boolean>(false);
  const [pickerYear, setPickerYear] = useState<number>(new Date().getFullYear());

  const loadCalendarData = useCallback(async () => {
    try {
      const all = await localMemoryRepository.getAllMemories();
      const counts = await localMemoryRepository.getItemCountsByDateForYear(
        currentMonth.getFullYear(),
      );
      setMemories(all);
      setYearCounts(counts);
      setIsLoading(false);
    } catch {
      setIsLoading(false);
    }
  }, [currentMonth]);

  useFocusEffect(
    useCallback(() => {
      void loadCalendarData();
    }, [loadCalendarData]),
  );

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

  const [monthSlideX] = useState(() => new Animated.Value(0));
  const [monthOpacity] = useState(() => new Animated.Value(1));
  const isTransitioningRef = useRef(false);

  const animateMonthChange = useCallback(
    (direction: 'prev' | 'next') => {
      haptics.selection();
      const applyUpdate = () =>
        setCurrentMonth((prev) =>
          direction === 'prev' ? subMonths(prev, 1) : addMonths(prev, 1),
        );

      if (reducedMotion || isTestEnvironment()) {
        applyUpdate();
        return;
      }

      if (isTransitioningRef.current) return;
      isTransitioningRef.current = true;

      const outX = direction === 'next' ? -24 : 24;
      const inX = direction === 'next' ? 28 : -28;

      Animated.parallel([
        Animated.timing(monthSlideX, {
          toValue: outX,
          duration: theme.motion.duration.instant,
          easing: theme.motion.easing.paperExit,
          useNativeDriver: true,
        }),
        Animated.timing(monthOpacity, {
          toValue: 0,
          duration: theme.motion.duration.instant,
          easing: theme.motion.easing.paperExit,
          useNativeDriver: true,
        }),
      ]).start(() => {
        applyUpdate();
        monthSlideX.setValue(inX);
        Animated.parallel([
          Animated.timing(monthSlideX, {
            toValue: 0,
            duration: theme.motion.duration.normal,
            easing: theme.motion.easing.paperEnter,
            useNativeDriver: true,
          }),
          Animated.timing(monthOpacity, {
            toValue: 1,
            duration: theme.motion.duration.normal,
            easing: theme.motion.easing.paperEnter,
            useNativeDriver: true,
          }),
        ]).start(() => {
          isTransitioningRef.current = false;
        });
      });
    },
    [monthOpacity, monthSlideX, reducedMotion, theme.motion.duration.instant, theme.motion.duration.normal, theme.motion.easing.paperEnter, theme.motion.easing.paperExit],
  );

  const handlePrevMonth = useCallback(() => {
    animateMonthChange('prev');
  }, [animateMonthChange]);

  const handleNextMonth = useCallback(() => {
    animateMonthChange('next');
  }, [animateMonthChange]);

  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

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

  const monthStart = startOfMonth(currentMonth);
  const startDayOffset = getDay(monthStart);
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
    <NotebookBackground variant="subtlePaper">
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Top Header */}
          <View style={styles.topHeader}>
            <Text
              style={[
                styles.screenTitle,
                {
                  color: theme.colors.onSurface,
                  fontFamily: theme.fonts.uiBold,
                },
              ]}
            >
              Calendar
            </Text>

            {viewMode !== 'year' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Jump to today"
                onPress={handleJumpToToday}
                style={({ pressed }) => [
                  styles.todayButton,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.primary,
                    borderWidth: 1,
                    borderRadius: theme.radii.full,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="today-outline"
                  size={15}
                  color={theme.colors.primary}
                  style={styles.todayIcon}
                />
                <Text
                  style={[
                    styles.todayButtonText,
                    { color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Today
                </Text>
              </Pressable>
            )}
          </View>

          {/* View Mode Toggle: Month vs Year */}
          <View style={styles.viewToggleRow}>
            <View
              style={[
                styles.viewToggleContainer,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderWidth: 1,
                  borderRadius: theme.radii.sm,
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
                    borderRadius: theme.radii.sm,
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
                          : theme.colors.onSurface,
                      fontFamily: theme.fonts.uiSemiBold,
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
                    borderRadius: theme.radii.sm,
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
                          : theme.colors.onSurface,
                      fontFamily: theme.fonts.uiSemiBold,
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
              {/* Month Navigation & Handwritten Heading */}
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
                    size={19}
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
                      borderBottomColor: theme.colors.notebook.marginPink,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.monthTitleText,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: theme.fonts.uiBold,
                      },
                    ]}
                  >
                    {formattedMonthTitle}
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={16}
                    color={theme.colors.primary}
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
                    size={19}
                    color={theme.colors.onSurface}
                  />
                </Pressable>
              </View>

              {/* Weekdays Header */}
              <View
                style={[
                  styles.weekdayRow,
                  { borderBottomColor: theme.colors.notebook.notebookBlue },
                ]}
              >
                {WEEKDAYS.map((day) => (
                  <View key={day} style={styles.weekdayCell}>
                    <Text
                      style={[
                        styles.weekdayText,
                        {
                          color: theme.colors.onSurfaceMuted,
                          fontFamily: theme.fonts.uiMedium,
                        },
                      ]}
                    >
                      {day}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Planner Grid directly on open warm paper */}
              <Animated.View
                onTouchStart={(e) => {
                  swipeStartRef.current = {
                    x: e.nativeEvent.pageX,
                    y: e.nativeEvent.pageY,
                  };
                }}
                onTouchEnd={(e) => {
                  const start = swipeStartRef.current;
                  swipeStartRef.current = null;
                  if (!start) return;
                  const dx = e.nativeEvent.pageX - start.x;
                  const dy = e.nativeEvent.pageY - start.y;
                  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                    animateMonthChange(dx < 0 ? 'next' : 'prev');
                  }
                }}
                style={[
                  styles.calendarPage,
                  {
                    opacity: monthOpacity,
                    transform: [{ translateX: monthSlideX }],
                  },
                ]}
              >
                {isLoading && memories.length === 0 ? (
                  <View style={styles.loadingBox}>
                    <AnimatedPencilLoader color={theme.colors.primary} />
                  </View>
                ) : (
                  <View style={styles.grid}>
                    {Array.from({ length: startDayOffset }).map((_, index) => (
                      <View
                        key={`blank-${index}`}
                        style={[
                          styles.gridCellWrapper,
                          { minHeight: theme.spacing.minTouchTarget },
                        ]}
                      />
                    ))}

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
              </Animated.View>

              {/* Selected Day Paper Note Preview */}
              <AnimatedNotebookEntrance triggerKey={selectedDate} translateY={8}>
                <PaperNote
                  withTape={false}
                  accentEdge={selectedMemory ? 'violet' : 'pink'}
                  style={styles.selectedDayCard}
                >
                  <View style={styles.selectedDayHeader}>
                    <View style={styles.selectedDayTitleCol}>
                      <Text
                        style={[
                          styles.selectedDayDate,
                          {
                            color: theme.colors.onSurfaceMuted,
                            fontFamily: theme.fonts.uiSemiBold,
                          },
                        ]}
                      >
                        {formattedSelectedDate}
                      </Text>
                    </View>

                    <View style={styles.selectedBadges}>
                      {selectedMemory?.is_highlight && <HandDrawnHighlight />}
                      {selectedMemory?.mood && (
                        <MoodBadge mood={selectedMemory.mood as MoodType} size="sm" />
                      )}
                    </View>
                  </View>

                  {selectedMemory ? (
                    <View style={styles.memoryDetails}>
                      {selectedMemory.title && (
                        <Text
                          style={[
                            styles.memoryTitleText,
                            {
                              color: theme.colors.onSurface,
                              fontFamily: journalFont.fontFamily,
                            },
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
                          color={theme.colors.primary}
                        />
                        <Text
                          style={[
                            styles.placeText,
                            {
                              color: theme.colors.primary,
                              fontFamily: theme.fonts.uiMedium,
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
                            backgroundColor: theme.colors.background,
                            borderColor: theme.colors.inkOutline,
                            borderRadius: theme.radii.sm,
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
                              fontFamily: theme.fonts.uiSemiBold,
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
                          theme.shadows.paper,
                          {
                            backgroundColor: theme.colors.primary,
                            borderColor: theme.colors.inkOutline,
                            borderRadius: theme.radii.sm,
                            opacity: pressed ? 0.85 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.actionButtonText,
                            {
                              color: theme.colors.onPrimary,
                              fontFamily: theme.fonts.uiBold,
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
                      size={22}
                      color={theme.colors.onSurfaceMuted}
                    />
                    <Text
                      style={[
                        styles.emptyStateText,
                        {
                          color: theme.colors.onSurfaceMuted,
                          fontFamily: theme.fonts.uiMedium,
                        },
                      ]}
                    >
                      A blank page waiting for this day.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.emptyDetails}>
                    <Text
                      style={[
                        styles.emptyStateText,
                        {
                          color: theme.colors.onSurfaceMuted,
                          fontFamily: theme.fonts.uiMedium,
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
                          theme.shadows.paper,
                          {
                            backgroundColor: theme.colors.primary,
                            borderColor: theme.colors.inkOutline,
                            borderRadius: theme.radii.sm,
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
                              fontFamily: theme.fonts.uiBold,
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
                            backgroundColor: theme.colors.background,
                            borderColor: theme.colors.inkOutline,
                            borderRadius: theme.radii.sm,
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.actionSecondaryButtonText,
                            {
                              color: theme.colors.onSurface,
                              fontFamily: theme.fonts.uiSemiBold,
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
                </PaperNote>
              </AnimatedNotebookEntrance>
            </>
          )}
        </ScrollView>

        {/* Month & Year Picker Modal */}
        <Modal
          visible={isPickerOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setIsPickerOpen(false)}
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
                    {
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiBold,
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

              <View style={styles.yearRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous year"
                  onPress={() => setPickerYear((y) => y - 1)}
                  style={({ pressed }) => [
                    styles.yearNavButton,
                    {
                      backgroundColor: theme.colors.background,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.sm,
                      borderWidth: 1,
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
                      fontFamily: theme.fonts.uiBold,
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
                      backgroundColor: theme.colors.background,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.sm,
                      borderWidth: 1,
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
                            : theme.colors.background,
                          borderColor: isCurrentSelection
                            ? theme.colors.inkOutline
                            : theme.colors.outline,
                          borderRadius: theme.radii.sm,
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
                              ? theme.fonts.uiBold
                              : theme.fonts.uiMedium,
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
    </NotebookBackground>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 40,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  screenTitle: {
    fontSize: 32,
    lineHeight: 38,
  },
  todayButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: 36,
  },
  todayIcon: {
    marginRight: 5,
  },
  todayButtonText: {
    fontSize: 13,
  },
  viewToggleRow: {
    alignItems: 'center',
    marginBottom: 14,
  },
  viewToggleContainer: {
    flexDirection: 'row',
    padding: 3,
    width: 210,
  },
  viewToggleButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
  },
  viewToggleText: {
    fontSize: 13,
  },
  monthNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  navIconButton: {
    width: 44,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitleButton: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomWidth: 1.5,
  },
  monthTitleText: {
    fontSize: 21,
    lineHeight: 28,
  },
  chevronIcon: {
    marginLeft: 6,
  },
  weekdayRow: {
    flexDirection: 'row',
    paddingBottom: 8,
    marginBottom: 6,
    borderBottomWidth: 1,
  },
  weekdayCell: {
    flex: 1,
    alignItems: 'center',
  },
  weekdayText: {
    fontSize: 12,
  },
  calendarPage: {
    paddingVertical: 6,
    marginBottom: 18,
  },
  loadingBox: {
    height: 240,
    justifyContent: 'center',
    alignItems: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  gridCellWrapper: {
    width: '14.2857%',
    alignItems: 'center',
    marginVertical: 3,
  },
  selectedDayCard: {
    marginTop: 4,
  },
  selectedDayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  selectedDayTitleCol: {
    flex: 1,
  },
  selectedDayDate: {
    fontSize: 16,
    lineHeight: 22,
  },
  selectedBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  memoryDetails: {
    gap: 10,
  },
  memoryTitleText: {
    fontSize: 22,
    lineHeight: 28,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  placeText: {
    fontSize: 13,
  },
  cardActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderWidth: 1,
    minHeight: 46,
  },
  actionButtonText: {
    fontSize: 14,
  },
  actionSecondaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderWidth: 1,
    minHeight: 46,
  },
  actionSecondaryButtonText: {
    fontSize: 14,
  },
  actionIcon: {
    marginLeft: 6,
  },
  actionIconLeft: {
    marginRight: 6,
  },
  emptyDetails: {
    gap: 12,
    paddingVertical: 4,
  },
  emptyStateText: {
    fontSize: 14,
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
    padding: 20,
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
  modalCloseButton: {
    padding: 4,
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    marginBottom: 16,
  },
  yearNavButton: {
    padding: 8,
  },
  yearDisplay: {
    fontSize: 20,
    minWidth: 56,
    textAlign: 'center',
  },
  monthsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  monthGridItem: {
    width: '31%',
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
  },
  monthGridItemText: {
    fontSize: 14,
  },
});
