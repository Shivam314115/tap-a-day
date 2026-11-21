import React, { useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  Switch,
} from 'react-native';
import {
  useTheme,
  useThemeController,
  MOOD_KEYS,
  HeatmapLevel,
  MoodType,
} from '@/src/theme';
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
  StreakPill,
} from '@/src/components';

export default function DesignGalleryScreen() {
  const theme = useTheme();
  const { isDark, setMode } = useThemeController();
  const [selectedMood, setSelectedMood] = useState<MoodType>('happy');
  const [scale2x, setScale2x] = useState(false);

  const fontScale = scale2x ? 2.0 : 1.0;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={[styles.content, { padding: theme.spacing.screenPadding }]}
    >
      <View style={styles.header}>
        <Text
          style={[
            theme.typography.headline,
            { color: theme.colors.onSurface, fontSize: 24 * fontScale },
          ]}
        >
          Design System Gallery
        </Text>
        <Text
          style={[
            theme.typography.body,
            { color: theme.colors.onSurfaceMuted, fontSize: 16 * fontScale },
          ]}
        >
          Tokens and components reference (1.0x & 2.0x scale)
        </Text>
      </View>

      {/* Theme and Scale Controls */}
      <View
        style={[
          styles.controlCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outline,
            borderRadius: theme.radii.sm,
            padding: theme.spacing.md,
            marginBottom: theme.spacing.lg,
          },
        ]}
      >
        <View style={styles.controlRow}>
          <Text style={[theme.typography.bodyMedium, { color: theme.colors.onSurface }]}>
            Dark Mode: {isDark ? 'ON' : 'OFF'}
          </Text>
          <Switch
            value={isDark}
            onValueChange={(val) => setMode(val ? 'dark' : 'light')}
            thumbColor={theme.colors.primary}
          />
        </View>

        <View style={[styles.controlRow, { marginTop: theme.spacing.sm }]}>
          <Text style={[theme.typography.bodyMedium, { color: theme.colors.onSurface }]}>
            2.0x Text Scale: {scale2x ? 'Active' : 'Standard'}
          </Text>
          <Switch
            value={scale2x}
            onValueChange={setScale2x}
            thumbColor={theme.colors.primary}
          />
        </View>
      </View>

      {/* Mood Palette */}
      <SectionHeader title="Mood Palette (8 Moods)" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontalRow}>
        {MOOD_KEYS.map((mood) => (
          <MoodChip
            key={mood}
            mood={mood}
            isSelected={selectedMood === mood}
            onPress={() => setSelectedMood(mood)}
          />
        ))}
      </ScrollView>

      {/* Mood Dots */}
      <SectionHeader title="Mood Dots" style={{ marginTop: theme.spacing.lg }} />
      <View style={styles.dotRow}>
        {MOOD_KEYS.map((mood) => (
          <View key={mood} style={styles.dotItem}>
            <MoodDot mood={mood} size={14} />
            <Text
              style={[
                theme.typography.label,
                { color: theme.colors.onSurfaceMuted, marginTop: 4, fontSize: 13 * fontScale },
              ]}
            >
              {theme.moods[mood].label}
            </Text>
          </View>
        ))}
      </View>

      {/* Heatmap Density Ramp */}
      <SectionHeader title="Heatmap Density Ramp (5 Levels)" style={{ marginTop: theme.spacing.lg }} />
      <View style={styles.heatmapRow}>
        {([0, 1, 2, 3, 4] as HeatmapLevel[]).map((level) => (
          <View key={level} style={styles.heatmapItem}>
            <HeatmapCell
              dateString={`Level ${level}`}
              itemCount={level === 0 ? 0 : level === 1 ? 1 : level === 2 ? 3 : level === 3 ? 5 : 8}
              level={level}
              size={28}
            />
            <Text
              style={[
                theme.typography.label,
                { color: theme.colors.onSurfaceMuted, marginTop: 4, fontSize: 13 * fontScale },
              ]}
            >
              L{level}
            </Text>
          </View>
        ))}
      </View>

      {/* Calendar Day Cell States */}
      <SectionHeader title="Calendar Day Cell States" style={{ marginTop: theme.spacing.lg }} />
      <View style={styles.calendarRow}>
        <View style={styles.calendarItem}>
          <CalendarDayCell dayNumber={5} dateString="2026-03-05" />
          <Text style={[theme.typography.label, { color: theme.colors.onSurfaceMuted }]}>
            Empty
          </Text>
        </View>

        <View style={styles.calendarItem}>
          <CalendarDayCell
            dayNumber={12}
            dateString="2026-03-12"
            mood="happy"
            hasMemory
          />
          <Text style={[theme.typography.label, { color: theme.colors.onSurfaceMuted }]}>
            Memory
          </Text>
        </View>

        <View style={styles.calendarItem}>
          <CalendarDayCell
            dayNumber={14}
            dateString="2026-03-14"
            mood="loved"
            hasMemory
            isHighlight
          />
          <Text style={[theme.typography.label, { color: theme.colors.onSurfaceMuted }]}>
            Highlight
          </Text>
        </View>

        <View style={styles.calendarItem}>
          <CalendarDayCell
            dayNumber={22}
            dateString="2026-03-22"
            isToday
          />
          <Text style={[theme.typography.label, { color: theme.colors.onSurfaceMuted }]}>
            Today
          </Text>
        </View>

        <View style={styles.calendarItem}>
          <CalendarDayCell
            dayNumber={28}
            dateString="2026-03-28"
            isFuture
          />
          <Text style={[theme.typography.label, { color: theme.colors.onSurfaceMuted }]}>
            Future
          </Text>
        </View>
      </View>

      {/* Streak Pills */}
      <SectionHeader title="Gentle Streak" style={{ marginTop: theme.spacing.lg }} />
      <View style={styles.streakRow}>
        <StreakPill currentStreak={7} style={{ marginRight: theme.spacing.md }} />
        <StreakPill currentStreak={0} isWelcomeBack />
      </View>

      {/* Memory Card */}
      <SectionHeader title="Memory Card" style={{ marginTop: theme.spacing.lg }} />
      <MemoryCard
        id="card-sample"
        date="14 March 2026"
        title="Walk by the beach in Goa"
        bodyPreview="The weather was cool and calm. We recorded our thoughts as the waves hit the shore."
        mood={selectedMood}
      />

      {/* Buttons */}
      <SectionHeader title="Buttons" style={{ marginTop: theme.spacing.lg }} />
      <PrimaryButton
        title="Primary Action (Save Memory)"
        onPress={() => {}}
        style={{ marginBottom: theme.spacing.sm }}
      />
      <SecondaryButton
        title="Secondary Action (Cancel)"
        onPress={() => {}}
        style={{ marginBottom: theme.spacing.lg }}
      />

      {/* Empty State */}
      <SectionHeader title="Empty State" />
      <EmptyState
        message="Nothing recorded for this day yet. Add a few words?"
        actionTitle="Write something"
        onAction={() => {}}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingBottom: 48,
  },
  header: {
    marginBottom: 16,
  },
  controlCard: {
    borderWidth: 1,
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  horizontalRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  dotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  dotItem: {
    alignItems: 'center',
  },
  heatmapRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  heatmapItem: {
    alignItems: 'center',
  },
  calendarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  calendarItem: {
    alignItems: 'center',
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
});
