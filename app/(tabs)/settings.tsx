import React, { useCallback, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import {
  NotebookBackground,
  PaperDivider,
  PaperSurface,
} from '@/src/components';
import {
  LocalCollection,
  organizationRepository,
} from '@/src/features/organization/organizationRepository';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { countDaysRememberedInYear } from '@/src/features/memories/streak';
import { haptics } from '@/src/platform/haptics';

interface BookVolumeItem {
  id: string;
  title: string;
  subtitle: string;
  accentColor: string;
  onTap: () => void;
  accessibilityLabel: string;
}

function chunkVolumes<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    rows.push(items.slice(i, i + size));
  }
  return rows;
}

export default function ShelfScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [collections, setCollections] = useState<LocalCollection[]>([]);
  const [daysInYear, setDaysInYear] = useState(0);
  const [totalMemories, setTotalMemories] = useState(0);

  const currentYear = new Date().getFullYear();

  const loadShelfData = useCallback(async () => {
    try {
      const [cols, allDates] = await Promise.all([
        organizationRepository.listCollections(),
        localMemoryRepository.getAllMemoryDates(),
      ]);
      setCollections(cols);
      setTotalMemories(allDates.length);
      setDaysInYear(countDaysRememberedInYear(allDates, new Date()).count);
    } catch {
      // Keep Shelf responsive even on unseeded DB
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadShelfData();
    }, [loadShelfData]),
  );

  const spineColors = [
    theme.colors.notebook.accentPink,
    theme.colors.notebook.violet,
    theme.colors.notebook.softGreen,
    theme.colors.notebook.tapePeach,
    theme.colors.notebook.notebookBlue,
    theme.colors.notebook.marginPink,
  ];

  const volumes: BookVolumeItem[] = [
    {
      id: 'annual-journal',
      title: `${currentYear} Volume`,
      subtitle: `${daysInYear} ${daysInYear === 1 ? 'day' : 'days'}`,
      accentColor: theme.colors.primary,
      onTap: () => {
        haptics.selection();
        router.push('/year' as any);
      },
      accessibilityLabel: `Open ${currentYear} Journal Volume`,
    },
    ...collections.map((col, index) => {
      const count = col.memory_count ?? 0;
      return {
        id: col.id,
        title: col.name,
        subtitle: `${count} ${count === 1 ? 'entry' : 'entries'}`,
        accentColor: spineColors[index % spineColors.length],
        onTap: () => {
          haptics.selection();
          router.push('/collections' as any);
        },
        accessibilityLabel: `Open collection book ${col.name}, ${count} entries`,
      };
    }),
  ];

  const shelfRows = chunkVolumes(volumes, 2);

  return (
    <NotebookBackground variant="plainPaper">
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Shelf Header + Settings Gear */}
          <View style={styles.headerRow}>
            <View style={styles.headerTextWrap}>
              <Text
                style={[
                  styles.screenTitle,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                ]}
              >
                Shelf
              </Text>
              <Text
                style={[
                  styles.headerSubtitle,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                {totalMemories} {totalMemories === 1 ? 'memory' : 'memories'} bound on your shelf
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open settings"
              onPress={() => {
                haptics.selection();
                router.push('/settings-detail' as any);
              }}
              style={({ pressed }) => [
                styles.gearButton,
                theme.shadows.paper,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.full,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <Ionicons
                name="settings-outline"
                size={22}
                color={theme.colors.onSurface}
              />
            </Pressable>
          </View>

          <PaperDivider ornamental />

          {/* Book Volumes Section */}
          <View style={styles.sectionHeaderRow}>
            <Text
              style={[
                styles.sectionHeading,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
              ]}
            >
              Volumes & Collections
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add or manage collections"
              onPress={() => router.push('/collections' as any)}
              style={({ pressed }) => [
                styles.managePill,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Ionicons name="add" size={16} color={theme.colors.primary} />
              <Text
                style={{
                  fontSize: 13,
                  color: theme.colors.primary,
                  fontFamily: theme.fonts.uiSemiBold,
                }}
              >
                New Volume
              </Text>
            </Pressable>
          </View>

          {shelfRows.map((row, rowIndex) => (
            <View key={`shelf-row-${rowIndex}`} style={styles.shelfRowBlock}>
              <View style={styles.volumesRow}>
                {row.map((vol) => (
                  <Pressable
                    key={vol.id}
                    accessibilityRole="button"
                    accessibilityLabel={vol.accessibilityLabel}
                    onPress={vol.onTap}
                    style={({ pressed }) => [
                      styles.bookVolume,
                      theme.shadows.paper,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.bookSpine,
                        { backgroundColor: vol.accentColor },
                      ]}
                    />
                    <View style={styles.bookCoverBody}>
                      <View
                        style={[
                          styles.bookPlate,
                          {
                            backgroundColor: theme.colors.background,
                            borderColor: theme.colors.outline,
                            borderRadius: theme.radii.sm,
                          },
                        ]}
                      >
                        <Text
                          numberOfLines={2}
                          style={[
                            styles.bookTitle,
                            {
                              color: theme.colors.onSurface,
                              fontFamily: theme.fonts.uiBold,
                            },
                          ]}
                        >
                          {vol.title}
                        </Text>
                      </View>
                      <View style={styles.bookFooter}>
                        <Ionicons
                          name="book-outline"
                          size={13}
                          color={theme.colors.onSurfaceMuted}
                        />
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.bookCount,
                            {
                              color: theme.colors.onSurfaceMuted,
                              fontFamily: theme.fonts.uiMedium,
                            },
                          ]}
                        >
                          {vol.subtitle}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                ))}
              </View>
              {/* Tactile Shelf Ledge */}
              <View
                style={[
                  styles.shelfLedge,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                  },
                ]}
              />
            </View>
          ))}

          {collections.length === 0 && (
            <PaperSurface style={styles.emptyNoticeCard}>
              <Text
                style={[
                  styles.emptyNoticeText,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                Group favorite trips, seasons, or projects into custom book volumes with New Volume.
              </Text>
            </PaperSurface>
          )}

          {/* Quick Shelf Tools */}
          <PaperSurface style={styles.linksCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Backup and Export"
              onPress={() => router.push('/backup' as any)}
              style={({ pressed }) => [
                styles.linkRow,
                { opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <View style={styles.linkLeft}>
                <Ionicons name="archive-outline" size={20} color={theme.colors.primary} />
                <Text
                  style={[
                    styles.linkTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Backup & Export
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.onSurfaceMuted} />
            </Pressable>

            <PaperDivider />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Export Studio for Page Cards, Photo Dump, Colors, and PDF"
              onPress={() => router.push('/export-studio' as any)}
              style={({ pressed }) => [
                styles.linkRow,
                { opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <View style={styles.linkLeft}>
                <Ionicons name="color-palette-outline" size={20} color={theme.colors.primary} />
                <Text
                  style={[
                    styles.linkTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Export Studio · Cards, Colors & PDF
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.onSurfaceMuted} />
            </Pressable>

            <PaperDivider />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Insights and On-Device Search"
              onPress={() => router.push('/insights' as any)}
              style={({ pressed }) => [
                styles.linkRow,
                { opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <View style={styles.linkLeft}>
                <Ionicons name="sparkles-outline" size={20} color={theme.colors.notebook.violet} />
                <Text
                  style={[
                    styles.linkTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Insights & Ask My Diary
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.onSurfaceMuted} />
            </Pressable>

            <PaperDivider />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Settings from quick list"
              onPress={() => router.push('/settings-detail' as any)}
              style={({ pressed }) => [
                styles.linkRow,
                { opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <View style={styles.linkLeft}>
                <Ionicons name="options-outline" size={20} color={theme.colors.onSurfaceMuted} />
                <Text
                  style={[
                    styles.linkTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  App Settings & Privacy Lock
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.onSurfaceMuted} />
            </Pressable>
          </PaperSurface>
        </ScrollView>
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
    paddingBottom: 48,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerTextWrap: {
    flex: 1,
    gap: 2,
  },
  screenTitle: {
    fontSize: 32,
    lineHeight: 38,
  },
  headerSubtitle: {
    fontSize: 13,
  },
  gearButton: {
    minWidth: 44,
    minHeight: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 8,
    marginBottom: 14,
  },
  sectionHeading: {
    fontSize: 18,
    flexShrink: 1,
  },
  managePill: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  shelfRowBlock: {
    marginBottom: 20,
  },
  volumesRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 4,
  },
  bookVolume: {
    flex: 1,
    minHeight: 138,
    borderWidth: 1.2,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  bookSpine: {
    width: 16,
    height: '100%',
  },
  bookCoverBody: {
    flex: 1,
    padding: 12,
    justifyContent: 'space-between',
  },
  bookPlate: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  bookTitle: {
    fontSize: 14,
    lineHeight: 19,
  },
  bookFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bookCount: {
    fontSize: 12,
  },
  shelfLedge: {
    height: 10,
    borderWidth: 1,
    borderRadius: 4,
    marginTop: 4,
  },
  emptyNoticeCard: {
    padding: 14,
    marginBottom: 16,
  },
  emptyNoticeText: {
    fontSize: 13,
    lineHeight: 19,
  },
  linksCard: {
    padding: 14,
    gap: 4,
  },
  linkRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  linkLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: 10,
  },
  linkTitle: {
    fontSize: 15,
    flexShrink: 1,
  },
});
