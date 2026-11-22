import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, HeatmapLevel } from '@/src/theme';
import { HeatmapCell } from './HeatmapCell';
import {
  getYearHeatmapData,
  getYearStats,
  MonthHeatmapData,
} from '@/src/features/memories/heatmapUtils';

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export interface YearHeatmapProps {
  year: number;
  itemCountsByDate: Record<string, number>;
  onSelectDate: (date: string) => void;
  onSelectMonth?: (monthIndex: number) => void;
  onChangeYear?: (year: number) => void;
}

export function YearHeatmap({
  year,
  itemCountsByDate,
  onSelectDate,
  onSelectMonth,
  onChangeYear,
}: YearHeatmapProps) {
  const theme = useTheme();

  const monthsData = useMemo(() => {
    return getYearHeatmapData(year, itemCountsByDate);
  }, [year, itemCountsByDate]);

  const yearStats = useMemo(() => {
    return getYearStats(year, itemCountsByDate);
  }, [year, itemCountsByDate]);

  const handlePrevYear = () => {
    onChangeYear?.(year - 1);
  };

  const handleNextYear = () => {
    onChangeYear?.(year + 1);
  };

  return (
    <View style={styles.container}>
      {/* Year Navigation Bar */}
      <View style={styles.navBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous year"
          onPress={handlePrevYear}
          style={({ pressed }) => [
            styles.navButton,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Ionicons
            name="chevron-back"
            size={20}
            color={theme.colors.onSurface}
          />
        </Pressable>

        <View style={styles.yearTitleContainer}>
          <Text
            style={[
              styles.yearTitle,
              { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
            ]}
          >
            {year}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next year"
          onPress={handleNextYear}
          style={({ pressed }) => [
            styles.navButton,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
              opacity: pressed ? 0.7 : 1,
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

      {/* Year Stats Card */}
      <View
        style={[
          styles.statsCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outline,
            borderRadius: theme.radii.lg,
          },
        ]}
      >
        <View style={styles.statItem}>
          <Text
            style={[
              styles.statValue,
              { color: theme.colors.primary, fontFamily: 'Inter_700Bold' },
            ]}
          >
            {yearStats.totalActiveDays}
          </Text>
          <Text
            style={[
              styles.statLabel,
              { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
            ]}
          >
            Active Days
          </Text>
        </View>

        <View
          style={[
            styles.statDivider,
            { backgroundColor: theme.colors.outline },
          ]}
        />

        <View style={styles.statItem}>
          <Text
            style={[
              styles.statValue,
              { color: theme.colors.onSurface, fontFamily: 'Inter_700Bold' },
            ]}
          >
            {yearStats.totalItems}
          </Text>
          <Text
            style={[
              styles.statLabel,
              { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
            ]}
          >
            Memories Saved
          </Text>
        </View>
      </View>

      {/* 12 Months Heatmap Grid */}
      <View style={styles.monthsGrid}>
        {monthsData.map((month: MonthHeatmapData) => (
          <View
            key={`month-${month.monthIndex}`}
            style={[
              styles.monthCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
              },
            ]}
          >
            {/* Month Header (Tap to jump to month in calendar) */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${month.monthName} calendar`}
              onPress={() => onSelectMonth?.(month.monthIndex)}
              style={({ pressed }) => [
                styles.monthHeader,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Text
                style={[
                  styles.monthTitle,
                  { color: theme.colors.onSurface, fontFamily: 'Inter_600SemiBold' },
                ]}
              >
                {month.monthName}
              </Text>
              <View style={styles.monthBadge}>
                <Text
                  style={[
                    styles.monthActiveText,
                    {
                      color:
                        month.activeDaysCount > 0
                          ? theme.colors.primary
                          : theme.colors.onSurfaceMuted,
                      fontFamily: 'Inter_500Medium',
                    },
                  ]}
                >
                  {month.activeDaysCount > 0
                    ? `${month.activeDaysCount}d`
                    : '—'}
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={12}
                  color={theme.colors.onSurfaceMuted}
                />
              </View>
            </Pressable>

            {/* Day initials row */}
            <View style={styles.dayInitialsRow}>
              {DAY_LABELS.map((dayInitial, idx) => (
                <Text
                  key={`day-label-${idx}`}
                  style={[
                    styles.dayInitialText,
                    { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_500Medium' },
                  ]}
                >
                  {dayInitial}
                </Text>
              ))}
            </View>

            {/* Month Days Cells */}
            <View style={styles.monthDaysGrid}>
              {/* Blank leading offset days */}
              {Array.from({ length: month.startDayOffset }).map((_, offsetIdx) => (
                <View
                  key={`blank-${month.monthIndex}-${offsetIdx}`}
                  style={styles.cellWrapper}
                />
              ))}

              {/* Day cells */}
              {month.days.map((day) => (
                <View
                  key={day.dateString}
                  style={styles.cellWrapper}
                >
                  <HeatmapCell
                    dateString={day.dateString}
                    itemCount={day.count}
                    level={day.level}
                    size={15}
                    accessibilityLabel={`${day.dateString}: ${day.count} items, level ${day.level}`}
                    onPress={() => onSelectDate(day.dateString)}
                  />
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>

      {/* Heatmap Legend */}
      <View
        style={[
          styles.legendCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outline,
            borderRadius: theme.radii.lg,
          },
        ]}
      >
        <Text
          style={[
            styles.legendTitle,
            { color: theme.colors.onSurface, fontFamily: 'Inter_600SemiBold' },
          ]}
        >
          Activity Intensity
        </Text>

        <View style={styles.legendRow}>
          <Text
            style={[
              styles.legendLabel,
              { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
            ]}
          >
            Less
          </Text>

          <View style={styles.legendLevels}>
            {([0, 1, 2, 3, 4] as HeatmapLevel[]).map((level) => (
              <View key={`legend-level-${level}`} style={styles.legendLevelItem}>
                <View
                  style={[
                    styles.legendColorBox,
                    {
                      backgroundColor: theme.heatmap[level],
                      borderRadius: theme.radii.heatmapCell,
                      borderColor: theme.colors.outline,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.legendLevelText,
                    {
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: 'Inter_400Regular',
                    },
                  ]}
                >
                  {level === 0
                    ? '0'
                    : level === 1
                      ? '1'
                      : level === 2
                        ? '2-3'
                        : level === 3
                          ? '4-6'
                          : '7+'}
                </Text>
              </View>
            ))}
          </View>

          <Text
            style={[
              styles.legendLabel,
              { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
            ]}
          >
            More
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  navButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  yearTitleContainer: {
    alignItems: 'center',
  },
  yearTitle: {
    fontSize: 24,
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: 22,
    lineHeight: 28,
  },
  statLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 32,
  },
  monthsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'space-between',
  },
  monthCard: {
    width: '48%',
    padding: 10,
    borderWidth: 1,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    minHeight: 28,
  },
  monthTitle: {
    fontSize: 13,
  },
  monthBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  monthActiveText: {
    fontSize: 11,
  },
  dayInitialsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  dayInitialText: {
    fontSize: 9,
    width: '14.28%',
    textAlign: 'center',
  },
  monthDaysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cellWrapper: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 1,
  },
  legendCard: {
    padding: 16,
    borderWidth: 1,
    gap: 12,
    marginTop: 4,
  },
  legendTitle: {
    fontSize: 14,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  legendLabel: {
    fontSize: 12,
  },
  legendLevels: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  legendLevelItem: {
    alignItems: 'center',
    gap: 4,
  },
  legendColorBox: {
    width: 18,
    height: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  legendLevelText: {
    fontSize: 10,
  },
});
