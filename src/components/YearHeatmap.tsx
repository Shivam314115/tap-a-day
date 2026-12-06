import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { HeatmapCell } from './HeatmapCell';
import {
  getYearStats,
  HeatmapDayData,
} from '@/src/features/memories/heatmapUtils';
import { calculateStreak } from '@/src/features/memories/streak';
import { format, getDaysInMonth, isFuture, parseISO } from 'date-fns';

const WEEKDAY_ROW_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export interface YearHeatmapProps {
  year: number;
  itemCountsByDate: Record<string, number>;
  onSelectDate: (date: string) => void;
  onSelectMonth?: (monthIndex: number) => void;
  onChangeYear?: (year: number) => void;
  title?: string;
  subtitle?: string;
}

interface MonthColumnData {
  monthIndex: number;
  monthName: string;
  monthShortName: string;
  weeks: (HeatmapDayData | null)[][];
}

export function YearHeatmap({
  year,
  itemCountsByDate,
  onSelectDate,
  onSelectMonth,
  onChangeYear,
  title,
  subtitle,
}: YearHeatmapProps) {
  const theme = useTheme();

  const currentYear = new Date().getFullYear();
  const canGoNext = year < currentYear;

  const yearStats = useMemo(() => {
    return getYearStats(year, itemCountsByDate);
  }, [year, itemCountsByDate]);

  const activeDates = useMemo(() => {
    return Object.keys(itemCountsByDate).filter(
      (d) => (itemCountsByDate[d] || 0) > 0,
    );
  }, [itemCountsByDate]);

  const streak = useMemo(() => {
    return calculateStreak(activeDates);
  }, [activeDates]);

  const monthsData = useMemo<MonthColumnData[]>(() => {
    const months: MonthColumnData[] = [];

    for (let m = 0; m < 12; m++) {
      const monthDate = new Date(year, m, 1);
      const monthName = format(monthDate, 'MMMM');
      const monthShortName = format(monthDate, 'MMM');
      const totalDays = getDaysInMonth(monthDate);

      const weeks: (HeatmapDayData | null)[][] = [];
      let currentWeek: (HeatmapDayData | null)[] = new Array(7).fill(null);

      for (let dayNum = 1; dayNum <= totalDays; dayNum++) {
        const dayDate = new Date(year, m, dayNum);
        const dateString = format(dayDate, 'yyyy-MM-dd');
        const count = itemCountsByDate[dateString] || 0;
        const level = count > 0 ? 4 : 0;
        const row = (dayDate.getDay() + 6) % 7; // 0=Mon, 6=Sun

        currentWeek[row] = {
          dayNumber: dayNum,
          dateString,
          count,
          level,
        };

        if (row === 6 || dayNum === totalDays) {
          weeks.push(currentWeek);
          currentWeek = new Array(7).fill(null);
        }
      }

      months.push({
        monthIndex: m,
        monthName,
        monthShortName,
        weeks,
      });
    }

    return months;
  }, [year, itemCountsByDate]);

  const handlePrevYear = () => {
    onChangeYear?.(year - 1);
  };

  const handleNextYear = () => {
    if (canGoNext) {
      onChangeYear?.(year + 1);
    }
  };

  return (
    <View
      style={[
        styles.cardContainer,
        theme.shadows.paper,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.outline,
          borderWidth: 1,
          borderRadius: theme.radii.sm,
        },
      ]}
    >
      {/* Top Header */}
      <View
        style={[
          styles.headerRow,
          { borderBottomColor: theme.colors.notebook.notebookBlue },
        ]}
      >
        <View style={styles.titleCol}>
          <Text
            style={[
              styles.heading,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.handwrittenNeat },
            ]}
          >
            {title || 'Year at a Glance'}
          </Text>
          <Text
            style={[
              styles.subheading,
              { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
            ]}
          >
            {subtitle || `${yearStats.totalActiveDays} active days`}
          </Text>
        </View>

        {/* Year Navigator */}
        <View style={styles.navRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous year"
            onPress={handlePrevYear}
            style={({ pressed }) => [
              styles.navButton,
              { opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <Ionicons
              name="chevron-back"
              size={18}
              color={theme.colors.primary}
            />
          </Pressable>

          <Text
            style={[
              styles.yearText,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            {year}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next year"
            accessibilityState={{ disabled: !canGoNext }}
            onPress={handleNextYear}
            style={({ pressed }) => [
              styles.navButton,
              { opacity: !canGoNext ? 0.25 : pressed ? 0.6 : 1 },
            ]}
          >
            <Ionicons
              name="chevron-forward"
              size={18}
              color={canGoNext ? theme.colors.primary : theme.colors.onSurfaceMuted}
            />
          </Pressable>
        </View>
      </View>

      {/* Heatmap Grid */}
      <View style={styles.gridSection}>
        <View style={styles.weekdayColumn}>
          <View style={styles.monthHeaderSpacer} />
          {WEEKDAY_ROW_LABELS.map((label, idx) => (
            <View key={`weekday-label-${idx}`} style={styles.labelCellWrapper}>
              <Text
                style={[
                  styles.weekdayLabelText,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                {label}
              </Text>
            </View>
          ))}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.monthsScrollContent}
        >
          {monthsData.map((month) => (
            <View key={`month-block-${month.monthIndex}`} style={styles.monthBlock}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ${month.monthName} calendar`}
                onPress={() => onSelectMonth?.(month.monthIndex)}
                style={({ pressed }) => [
                  styles.monthHeaderButton,
                  { opacity: pressed ? 0.6 : 1 },
                ]}
              >
                <Text
                  style={[
                    styles.monthHeaderText,
                    { color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  {month.monthShortName}
                </Text>
              </Pressable>

              <View style={styles.monthWeeksRow}>
                {month.weeks.map((week, weekIdx) => (
                  <View
                    key={`month-${month.monthIndex}-week-${weekIdx}`}
                    style={styles.weekColumn}
                  >
                    {week.map((day, rowIdx) => {
                      if (!day) {
                        return (
                          <View
                            key={`empty-${month.monthIndex}-${weekIdx}-${rowIdx}`}
                            style={styles.emptySlot}
                          />
                        );
                      }
                      const isFutureDay = isFuture(parseISO(day.dateString));
                      const isViewable = !isFutureDay && day.count > 0;
                      return (
                        <View
                          key={day.dateString}
                          style={styles.cellWrapper}
                        >
                          <HeatmapCell
                            dateString={day.dateString}
                            itemCount={day.count}
                            level={day.level}
                            size={16}
                            accessibilityLabel={`${day.dateString}: ${day.count} items, level ${day.level}`}
                            onPress={isViewable ? () => onSelectDate(day.dateString) : undefined}
                          />
                        </View>
                      );
                    })}
                  </View>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
      </View>

      {/* Bottom Summary */}
      <View
        style={[
          styles.bottomRow,
          { borderTopColor: theme.colors.notebook.notebookBlue },
        ]}
      >
        <View style={styles.streakCol}>
          <Text
            style={[
              styles.streakLine,
              { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
            ]}
          >
            Longest Streak:{' '}
            <Text
              style={[
                styles.streakValue,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
              ]}
            >
              {streak.longest}
            </Text>
          </Text>
          <Text
            style={[
              styles.streakLine,
              { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
            ]}
          >
            Current Streak:{' '}
            <Text
              style={[
                styles.streakValue,
                { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
              ]}
            >
              {streak.current}
            </Text>
          </Text>
        </View>

        <View
          style={[
            styles.completedBadge,
            {
              backgroundColor: theme.colors.notebook.marginPink,
              borderColor: theme.colors.inkOutline,
              borderWidth: 1,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Text
            style={[
              styles.completedText,
              { color: theme.colors.notebook.ink, fontFamily: theme.fonts.uiSemiBold },
            ]}
          >
            Completed
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    padding: 18,
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    marginBottom: 14,
    borderBottomWidth: 1,
  },
  titleCol: {
    flex: 1,
  },
  heading: {
    fontSize: 22,
    lineHeight: 28,
  },
  subheading: {
    fontSize: 13,
    marginTop: 2,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  navButton: {
    padding: 6,
  },
  yearText: {
    fontSize: 16,
    minWidth: 42,
    textAlign: 'center',
  },
  gridSection: {
    flexDirection: 'row',
    marginVertical: 8,
  },
  weekdayColumn: {
    marginRight: 8,
    alignItems: 'center',
  },
  monthHeaderSpacer: {
    height: 22,
  },
  labelCellWrapper: {
    width: 16,
    height: 16,
    marginVertical: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayLabelText: {
    fontSize: 11,
    textAlign: 'center',
  },
  monthsScrollContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingRight: 16,
  },
  monthBlock: {
    marginRight: 14,
    alignItems: 'center',
  },
  monthHeaderButton: {
    height: 22,
    justifyContent: 'center',
    marginBottom: 2,
  },
  monthHeaderText: {
    fontSize: 12,
  },
  monthWeeksRow: {
    flexDirection: 'row',
    gap: 4,
  },
  weekColumn: {
    flexDirection: 'column',
  },
  cellWrapper: {
    width: 16,
    height: 16,
    marginVertical: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySlot: {
    width: 16,
    height: 16,
    marginVertical: 2,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  streakCol: {
    gap: 4,
  },
  streakLine: {
    fontSize: 13,
  },
  streakValue: {
    fontSize: 14,
  },
  completedBadge: {
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  completedText: {
    fontSize: 12,
  },
});
