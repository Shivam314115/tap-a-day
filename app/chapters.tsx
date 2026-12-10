import React, { useCallback, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import {
  NotebookBackground,
  PaperDivider,
  PaperSurface,
  PaywallGate,
} from '@/src/components';
import {
  buildChapterRecap,
  buildSemesterPresets,
  chaptersRepository,
  ChapterSummaryView,
} from '@/src/features/retention/chaptersAndTemplates';
import {
  localMemoryRepository,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { capsulesRepository } from '@/src/features/retention/capsulesRepository';
import { collectibleSealsRepository } from '@/src/features/retention/rouletteCringeSeals';
import { haptics } from '@/src/platform/haptics';

export default function ChaptersScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [summaries, setSummaries] = useState<ChapterSummaryView[]>([]);
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(`${new Date().getFullYear()}-01-01`);
  const [endDate, setEndDate] = useState(`${new Date().getFullYear()}-05-31`);

  const presets = buildSemesterPresets(new Date().getFullYear());

  const loadChapters = useCallback(async () => {
    const [chapters, memories, items, sealedIds] = await Promise.all([
      chaptersRepository.listChapters(),
      localMemoryRepository.getAllMemories(),
      localMemoryRepository.getAllItems(),
      capsulesRepository.getSealedMemoryIds(),
    ]);
    const itemMap = new Map<string, LocalMemoryItem[]>();
    for (const it of items) {
      const list = itemMap.get(it.memory_id);
      if (list) list.push(it);
      else itemMap.set(it.memory_id, [it]);
    }
    const views = chapters.map((chapter) =>
      buildChapterRecap({
        chapter,
        memories,
        itemsByMemoryId: itemMap,
        sealedMemoryIds: sealedIds,
      }),
    );
    setSummaries(views);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadChapters();
    }, [loadChapters]),
  );

  const handleSaveChapter = async (
    customTitle = title,
    customStart = startDate,
    customEnd = endDate,
    presetKey: 'spring_semester' | 'summer_break' | 'fall_semester' | 'custom' = 'custom',
  ) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(customStart) || !/^\d{4}-\d{2}-\d{2}$/.test(customEnd)) {
      return;
    }
    haptics.selection();
    await chaptersRepository.saveChapter({
      title: customTitle.trim() || `${customStart} to ${customEnd}`,
      startDate: customStart,
      endDate: customEnd,
      presetKey,
    });
    const [allMems, allItems, allChapters] = await Promise.all([
      localMemoryRepository.getAllMemories(),
      localMemoryRepository.getAllItems(),
      chaptersRepository.listChapters(),
    ]);
    await collectibleSealsRepository.evaluateAndUnlockSeals({
      memories: allMems,
      hasVoiceMemo: allItems.some((i) => i.item_type === 'voice'),
      openedAfterOneYearCount: 0,
      chaptersCount: allChapters.length,
      cringeProudCount: 0,
    });
    setTitle('');
    await loadChapters();
  };

  return (
    <NotebookBackground variant="plainPaper">
      <SafeAreaView style={styles.safeArea}>
        <View
          style={[
            styles.header,
            { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.outline },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.onSurface} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
            Chapters
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <PaywallGate feature="chapters">
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <PaperSurface style={styles.card}>
              <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                Semester & Range Presets
              </Text>
              <View style={styles.chipRow}>
                {presets.map((p) => (
                  <Pressable
                    key={p.key}
                    accessibilityRole="button"
                    accessibilityLabel={`Create ${p.title} chapter`}
                    onPress={() => void handleSaveChapter(p.title, p.startDate, p.endDate, p.key)}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold }}>
                      + {p.title}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <PaperDivider />
              <TextInput
                accessibilityLabel="Chapter title"
                placeholder="Custom chapter name (e.g. Tokyo Exchange)"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                value={title}
                onChangeText={setTitle}
                style={[styles.input, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
              />
              <View style={styles.dateRow}>
                <TextInput
                  accessibilityLabel="Chapter start date"
                  value={startDate}
                  onChangeText={setStartDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  style={[styles.inputHalf, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
                />
                <TextInput
                  accessibilityLabel="Chapter end date"
                  value={endDate}
                  onChangeText={setEndDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  style={[styles.inputHalf, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Bind chapter"
                onPress={() => void handleSaveChapter()}
                style={[styles.primaryBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}
              >
                <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 14 }}>
                  Bind Custom Chapter
                </Text>
              </Pressable>
            </PaperSurface>

            {summaries.map((view) => (
              <PaperSurface key={view.chapter.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                      {view.chapter.title}
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }}>
                      {view.chapter.start_date} to {view.chapter.end_date} · {view.entryCount} entries · {view.photoCount} photos
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete chapter ${view.chapter.title}`}
                    onPress={() => void chaptersRepository.deleteChapter(view.chapter.id).then(loadChapters)}
                    style={styles.backBtn}
                  >
                    <Ionicons name="trash-outline" size={18} color={theme.colors.danger} />
                  </Pressable>
                </View>

                {view.extractiveSentences.length > 0 ? (
                  <View style={{ gap: 6 }}>
                    <Text style={{ fontSize: 12, color: theme.colors.primary, fontFamily: theme.fonts.uiBold }}>
                      YOUR SENTENCES FROM THIS CHAPTER
                    </Text>
                    {view.extractiveSentences.map((s, idx) => (
                      <Text
                        key={`${view.chapter.id}-s-${idx}`}
                        style={{ fontSize: 13, lineHeight: 19, color: theme.colors.onSurface, fontFamily: theme.fonts.ui }}
                      >
                        &ldquo;{s.sentence}&rdquo; ({s.date})
                      </Text>
                    ))}
                  </View>
                ) : (
                  <Text style={{ fontSize: 13, color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }}>
                    No entries recorded inside this date range yet.
                  </Text>
                )}

                {view.places.length > 0 && (
                  <View style={{ gap: 4 }}>
                    <Text style={{ fontSize: 12, color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiBold }}>
                      PLACES VISITED
                    </Text>
                    <Text style={{ fontSize: 13, color: theme.colors.onSurface, fontFamily: theme.fonts.ui }}>
                      {view.places.map((p) => `${p.placeName} (${p.count})`).join(' · ')}
                    </Text>
                  </View>
                )}
              </PaperSurface>
            ))}
          </ScrollView>
        </PaywallGate>
      </SafeAreaView>
    </NotebookBackground>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 18 },
  headerSpacer: { width: 44 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 48 },
  card: { padding: 14, gap: 10 },
  sectionTitle: { fontSize: 16 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: { minHeight: 44, paddingHorizontal: 12, borderWidth: 1, justifyContent: 'center' },
  input: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  dateRow: { flexDirection: 'row', gap: 8 },
  inputHalf: { flex: 1, borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 10, fontSize: 13 },
  primaryBtn: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
