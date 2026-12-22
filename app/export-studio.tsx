import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useTheme } from '@/src/theme';
import {
  NotebookBackground,
  PaperDivider,
  PaperSurface,
  PaywallGate,
  PaywallModal,
} from '@/src/components';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { taskRepository, LocalTask } from '@/src/features/tasks/taskRepository';
import { organizationRepository } from '@/src/features/organization/organizationRepository';
import { capsulesRepository } from '@/src/features/retention/capsulesRepository';
import { useEntitlementStore } from '@/src/features/billing';
import { logFunnelEvent } from '@/src/features/diagnostics';
import {
  buildMemoryBookPdfBytes,
  buildPageCardSpec,
  buildPhotoDumpSlides,
  buildReceiptDayDocument,
  buildYearColorGrid,
  colorCacheRepository,
  hasWatermarkFreeEntitlement,
  MAX_PHOTO_DUMP_SLIDES,
  PhotoDumpSlide,
  renderPageCardPngBytes,
  renderPhotoDumpSlidePngBytes,
  renderReceiptDayPngBytes,
  renderYearInColorsPosterPng,
  savePngBytesToGallery,
  shareBinaryExportFile,
  YearColorTile,
} from '@/src/features/exports';
import { haptics } from '@/src/platform/haptics';

type ExportTab = 'page_card' | 'photo_dump' | 'receipt' | 'year_colors' | 'memory_book';

const TABS: { id: ExportTab; label: string }[] = [
  { id: 'page_card', label: 'Page Card' },
  { id: 'photo_dump', label: 'Photo Dump' },
  { id: 'receipt', label: 'Receipt Day' },
  { id: 'year_colors', label: 'Year Colors' },
  { id: 'memory_book', label: 'A5 Book PDF' },
];

async function fetchExportStudioState(targetDate: string) {
  const yearNow = new Date().getFullYear();
  const [mem, dayTasks, allMems, allItems, sealedIds, cachedColors] = await Promise.all([
    localMemoryRepository.getMemoryByDate(targetDate),
    taskRepository.getTasksByDate(targetDate),
    localMemoryRepository.getAllMemories(),
    localMemoryRepository.getAllItems(),
    capsulesRepository.getSealedMemoryIds(),
    colorCacheRepository.listColorsForYear(yearNow),
  ]);

  const itemMap = new Map<string, LocalMemoryItem[]>();
  for (const it of allItems) {
    const arr = itemMap.get(it.memory_id);
    if (arr) arr.push(it);
    else itemMap.set(it.memory_id, [it]);
  }

  let visibleMem: LocalMemory | null = null;
  let visibleItems: LocalMemoryItem[] = [];
  let visibleTasks: LocalTask[] = [];
  let visibleTags: string[] = [];

  if (mem && !sealedIds.has(mem.id)) {
    visibleMem = mem;
    visibleItems = itemMap.get(mem.id) ?? [];
    visibleTasks = dayTasks;
    visibleTags = await organizationRepository.getTagsForMemory(mem.id);
  }

  const memDateMap = new Map(allMems.map((m) => [m.id, m.date]));
  const recentPhotos = allItems
    .filter((i) => i.item_type === 'photo' && i.media_path && !sealedIds.has(i.memory_id))
    .slice(0, MAX_PHOTO_DUMP_SLIDES)
    .map((i) => ({
      itemId: i.id,
      uri: i.media_path!,
      caption: i.text_content,
      date: memDateMap.get(i.memory_id) || targetDate,
    }));

  return {
    visibleMem,
    visibleItems,
    visibleTasks,
    visibleTags,
    slides: buildPhotoDumpSlides(recentPhotos),
    colorTiles: buildYearColorGrid({
      year: yearNow,
      memories: allMems,
      itemsByMemoryId: itemMap,
      cachedColors,
      sealedMemoryIds: sealedIds,
    }),
  };
}

export default function ExportStudioScreen() {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string; tab?: ExportTab }>();
  const initialDate = params.date || format(new Date(), 'yyyy-MM-dd');

  const [activeTab, setActiveTab] = useState<ExportTab>(params.tab || 'page_card');
  const [targetDate, setTargetDate] = useState(initialDate);
  const [memory, setMemory] = useState<LocalMemory | null>(null);
  const [items, setItems] = useState<LocalMemoryItem[]>([]);
  const [tasks, setTasks] = useState<LocalTask[]>([]);
  const [tags, setTags] = useState<string[]>([]);

  // Subscribe to billing tier updates for instant watermark removal
  useEntitlementStore((s) => s.activeTier);
  const canRemoveWatermark = hasWatermarkFreeEntitlement();

  // 5.1 Page Card & 5.3 Receipt state (watermarks auto-hide on Plus / Lifetime Local)
  const [blurText, setBlurText] = useState(false);
  const [hideWatermarkOverride, setHideWatermarkOverride] = useState<boolean | null>(null);
  const hideWatermark = canRemoveWatermark ? (hideWatermarkOverride ?? true) : false;
  const [watermarkPaywallOpen, setWatermarkPaywallOpen] = useState(false);
  const [shareCaption, setShareCaption] = useState(`Remembered in Tap a Day — ${initialDate}`);

  // 5.2 Photo Dump state
  const [slides, setSlides] = useState<PhotoDumpSlide[]>([]);

  // 5.4 Year in Colors state
  const currentYear = new Date().getFullYear();
  const [colorTiles, setColorTiles] = useState<YearColorTile[]>([]);
  const [extractingColors, setExtractingColors] = useState(false);

  // 5.5 Memory Book PDF state
  const [bookTitle, setBookTitle] = useState(`${currentYear} Memory Book`);
  const [bookStart, setBookStart] = useState(`${currentYear}-01-01`);
  const [bookEnd, setBookEnd] = useState(`${currentYear}-12-31`);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  const [focusTick, setFocusTick] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setFocusTick((n) => n + 1);
    }, []),
  );

  useEffect(() => {
    let active = true;
    void fetchExportStudioState(targetDate).then((data) => {
      if (!active) return;
      setMemory(data.visibleMem);
      setItems(data.visibleItems);
      setTasks(data.visibleTasks);
      setTags(data.visibleTags);
      setSlides(data.slides);
      setColorTiles(data.colorTiles);
    });
    return () => {
      active = false;
    };
  }, [targetDate, focusTick]);

  const fallbackMemory: LocalMemory = memory ?? {
    id: 'preview-empty',
    owner_id: 'local-user',
    date: targetDate,
    title: 'Selected Day',
    mood: 'calm',
    is_highlight: false,
    sync_status: 'synced',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const pageCardSpec = buildPageCardSpec({
    memory: fallbackMemory,
    items,
    blurText,
    hideWatermark,
    hasPlusEntitlement: canRemoveWatermark,
  });

  const receiptDoc = buildReceiptDayDocument({
    memory: fallbackMemory,
    items,
    tasks,
    tags,
    hideWatermark,
    hasPlusEntitlement: canRemoveWatermark,
  });

  const handleExportPageCard = async (saveGallery: boolean) => {
    setBusyMsg('Rendering 9:16 card...');
    try {
      const png = renderPageCardPngBytes(pageCardSpec);
      if (saveGallery) {
        const res = await savePngBytesToGallery(`tapaday_card_${targetDate}.png`, png);
        Alert.alert('Page Card', res.saved ? 'Saved 9:16 Page Card to Gallery.' : res.error || 'Failed.');
      } else {
        await shareBinaryExportFile(`tapaday_card_${targetDate}.png`, png, 'image/png', {
          dialogTitle: shareCaption.trim() || `Tap a Day — ${targetDate}`,
        });
        logFunnelEvent('export_shared');
      }
      haptics.success();
    } finally {
      setBusyMsg(null);
    }
  };

  const handleExportPhotoDump = async (saveGallery: boolean) => {
    if (slides.length === 0) {
      Alert.alert('Photo Dump', 'Add up to 10 photos to your journal first.');
      return;
    }
    setBusyMsg(`Preparing ${slides.length} slide(s)...`);
    try {
      if (saveGallery) {
        for (const s of slides) {
          const bytes = renderPhotoDumpSlidePngBytes(s, slides.length);
          await savePngBytesToGallery(`tapaday_dump_${s.slideNumber}.png`, bytes);
        }
        Alert.alert('Photo Dump', `Saved ${slides.length} captioned slides to Gallery.`);
      } else {
        const firstBytes = renderPhotoDumpSlidePngBytes(slides[0], slides.length);
        await shareBinaryExportFile('tapaday_photo_dump_1.png', firstBytes, 'image/png', {
          dialogTitle: shareCaption.trim() || `Photo Dump — ${targetDate}`,
        });
        logFunnelEvent('export_shared');
      }
      haptics.success();
    } finally {
      setBusyMsg(null);
    }
  };

  const handleExportReceipt = async (saveGallery: boolean) => {
    setBusyMsg('Rendering Receipt Day...');
    try {
      const png = renderReceiptDayPngBytes(receiptDoc);
      if (saveGallery) {
        const res = await savePngBytesToGallery(`tapaday_receipt_${targetDate}.png`, png);
        Alert.alert('Receipt Day', res.saved ? 'Saved Receipt Day to Gallery.' : res.error || 'Failed.');
      } else {
        await shareBinaryExportFile(`tapaday_receipt_${targetDate}.png`, png, 'image/png', {
          dialogTitle: shareCaption.trim() || `Receipt Day — ${targetDate}`,
        });
        logFunnelEvent('export_shared');
      }
      haptics.success();
    } finally {
      setBusyMsg(null);
    }
  };

  const handleRefreshYearColors = async () => {
    if (extractingColors) return;
    setExtractingColors(true);
    try {
      const [allMems, allItems, sealedIds] = await Promise.all([
        localMemoryRepository.getAllMemories(),
        localMemoryRepository.getAllItems(),
        capsulesRepository.getSealedMemoryIds(),
      ]);
      const memById = new Map(allMems.map((m) => [m.id, m]));
      const yearPhotos = allItems.filter((it) => {
        const mem = memById.get(it.memory_id);
        return (
          it.item_type === 'photo' &&
          Boolean(it.media_path) &&
          mem &&
          !sealedIds.has(mem.id) &&
          mem.date.startsWith(`${currentYear}-`)
        );
      });
      for (const ph of yearPhotos.slice(0, 60)) {
        const mem = memById.get(ph.memory_id)!;
        await colorCacheRepository.getOrComputeColorForItem(ph, mem.date, mem.mood);
      }
      const [refreshedMems, refreshedItems, refreshedSealed, refreshedColors] = await Promise.all([
        localMemoryRepository.getAllMemories(),
        localMemoryRepository.getAllItems(),
        capsulesRepository.getSealedMemoryIds(),
        colorCacheRepository.listColorsForYear(currentYear),
      ]);
      const refreshedMap = new Map<string, LocalMemoryItem[]>();
      for (const it of refreshedItems) {
        const arr = refreshedMap.get(it.memory_id);
        if (arr) arr.push(it);
        else refreshedMap.set(it.memory_id, [it]);
      }
      setColorTiles(
        buildYearColorGrid({
          year: currentYear,
          memories: refreshedMems,
          itemsByMemoryId: refreshedMap,
          cachedColors: refreshedColors,
          sealedMemoryIds: refreshedSealed,
        }),
      );
      haptics.success();
    } finally {
      setExtractingColors(false);
    }
  };

  const handleExportYearPoster = async (saveGallery: boolean) => {
    setBusyMsg('Building Year in Colors poster...');
    try {
      const png = renderYearInColorsPosterPng(currentYear, colorTiles);
      if (saveGallery) {
        const res = await savePngBytesToGallery(`tapaday_colors_${currentYear}.png`, png);
        Alert.alert('Year in Colors', res.saved ? 'Saved poster to Gallery.' : res.error || 'Failed.');
      } else {
        await shareBinaryExportFile(`tapaday_colors_${currentYear}.png`, png, 'image/png');
      }
      haptics.success();
    } finally {
      setBusyMsg(null);
    }
  };

  const handleExportBookPdf = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(bookStart) || !/^\d{4}-\d{2}-\d{2}$/.test(bookEnd)) {
      Alert.alert('Date Range', 'Use YYYY-MM-DD for start and end dates.');
      return;
    }
    setBusyMsg('Assembling A5 Memory Book PDF...');
    try {
      const [allMems, allItems, sealedIds] = await Promise.all([
        localMemoryRepository.getAllMemories(),
        localMemoryRepository.getAllItems(),
        capsulesRepository.getSealedMemoryIds(),
      ]);
      const itemMap = new Map<string, LocalMemoryItem[]>();
      for (const it of allItems) {
        const arr = itemMap.get(it.memory_id);
        if (arr) arr.push(it);
        else itemMap.set(it.memory_id, [it]);
      }
      const { pdfBytes, includedCount } = buildMemoryBookPdfBytes({
        title: bookTitle,
        startDate: bookStart,
        endDate: bookEnd,
        memories: allMems,
        itemsByMemoryId: itemMap,
        sealedMemoryIds: sealedIds,
      });
      await shareBinaryExportFile(
        `tapaday_book_${bookStart}_to_${bookEnd}.pdf`,
        pdfBytes,
        'application/pdf',
      );
      Alert.alert('Memory Book PDF', `Generated local A5 PDF covering ${includedCount} remembered pages.`);
      haptics.success();
    } finally {
      setBusyMsg(null);
    }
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
            Export Studio
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabStrip}
          style={[styles.tabStripOuter, { borderBottomColor: theme.colors.outline }]}
        >
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <Pressable
                key={t.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setActiveTab(t.id)}
                style={[
                  styles.tabChip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surface,
                    borderColor: active ? theme.colors.inkOutline : theme.colors.outline,
                    borderRadius: theme.radii.full,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontFamily: theme.fonts.uiSemiBold,
                    color: active ? theme.colors.onPrimary : theme.colors.onSurface,
                  }}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {(activeTab === 'page_card' || activeTab === 'receipt') && (
            <PaperSurface style={styles.card}>
              <Text style={[styles.label, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium }]}>
                Entry Date (YYYY-MM-DD)
              </Text>
              <TextInput
                accessibilityLabel="Export target date"
                value={targetDate}
                onChangeText={setTargetDate}
                style={[styles.input, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
              />
            </PaperSurface>
          )}

          {/* 5.1 Page Card */}
          {activeTab === 'page_card' && (
            <PaywallGate feature="pageCards">
              <PaperSurface style={styles.card}>
                <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                  9:16 Page Card
                </Text>
                <View style={[styles.previewCard916, { backgroundColor: theme.colors.background, borderColor: theme.colors.inkOutline, borderRadius: theme.radii.sm }]}>
                  <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>
                    {pageCardSpec.date} · {pageCardSpec.moodLabel}
                  </Text>
                  <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold, fontSize: 18 }}>
                    {pageCardSpec.title}
                  </Text>
                  <Text style={{ color: blurText ? theme.colors.onSurfaceMuted : theme.colors.onSurface, fontFamily: theme.fonts.ui, fontSize: 13, lineHeight: 19 }}>
                    {pageCardSpec.bodyPreview}
                  </Text>
                  {pageCardSpec.showWatermark && (
                    <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium, fontSize: 10 }}>
                      {pageCardSpec.watermarkText}
                    </Text>
                  )}
                </View>

                <View style={styles.rowBetween}>
                  <Text style={{ flex: 1, marginRight: 12, color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium, fontSize: 14 }}>
                    Blur sensitive entry text
                  </Text>
                  <Switch
                    accessibilityLabel="Blur entry text before exporting"
                    value={blurText}
                    onValueChange={setBlurText}
                    trackColor={{ false: theme.colors.surfaceVariant, true: theme.colors.primary }}
                    thumbColor={theme.colors.surface}
                  />
                </View>

                <View style={styles.rowBetween}>
                  <Text style={{ flex: 1, marginRight: 12, color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium, fontSize: 14 }}>
                    Remove watermark ({canRemoveWatermark ? 'Plus Unlocked' : 'Plus / Lifetime'})
                  </Text>
                  <Switch
                    accessibilityLabel="Hide watermark on exported Page Card"
                    value={hideWatermark}
                    onValueChange={(next) => {
                      if (!canRemoveWatermark) {
                        setWatermarkPaywallOpen(true);
                        return;
                      }
                      setHideWatermarkOverride(next);
                    }}
                    trackColor={{ false: theme.colors.surfaceVariant, true: theme.colors.primary }}
                    thumbColor={theme.colors.surface}
                  />
                </View>

                <TextInput
                  accessibilityLabel="Share caption"
                  value={shareCaption}
                  onChangeText={setShareCaption}
                  placeholder="Optional share caption..."
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  style={[styles.input, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
                />

                <View style={styles.rowGap}>
                  <Pressable onPress={() => void handleExportPageCard(false)} style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                    <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>Share PNG</Text>
                  </Pressable>
                  <Pressable onPress={() => void handleExportPageCard(true)} style={[styles.outlineBtn, { flex: 1, borderColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                    <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>Save to Gallery</Text>
                  </Pressable>
                </View>
              </PaperSurface>
            </PaywallGate>
          )}

          {/* 5.2 Photo Dump Composer */}
          {activeTab === 'photo_dump' && (
            <PaywallGate feature="photoDump">
              <PaperSurface style={styles.card}>
                <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                  Photo Dump ({slides.length}/{MAX_PHOTO_DUMP_SLIDES} slides)
                </Text>
                {slides.map((slide, idx) => (
                  <View key={slide.itemId} style={[styles.slideRow, { borderColor: theme.colors.outline, borderRadius: theme.radii.sm, backgroundColor: theme.colors.background }]}>
                    <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>
                      Slide {slide.slideNumber} · {slide.date}
                    </Text>
                    <TextInput
                      accessibilityLabel={`Caption for slide ${slide.slideNumber}`}
                      value={slide.caption}
                      placeholder="Slide caption..."
                      placeholderTextColor={theme.colors.onSurfaceMuted}
                      onChangeText={(txt) =>
                        setSlides((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, caption: txt } : s)),
                        )
                      }
                      style={[styles.input, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.surface }]}
                    />
                  </View>
                ))}
                <View style={styles.rowGap}>
                  <Pressable onPress={() => void handleExportPhotoDump(false)} style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                    <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>Share Sheet</Text>
                  </Pressable>
                  <Pressable onPress={() => void handleExportPhotoDump(true)} style={[styles.outlineBtn, { flex: 1, borderColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                    <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>Save All to Gallery</Text>
                  </Pressable>
                </View>
              </PaperSurface>
            </PaywallGate>
          )}

          {/* 5.3 Receipt Day */}
          {activeTab === 'receipt' && (
            <PaywallGate feature="receiptDay">
              <PaperSurface style={styles.card}>
                <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                  Receipt Day Template
                </Text>
                <View style={[styles.receiptPaper, { backgroundColor: theme.colors.background, borderColor: theme.colors.outline, borderRadius: theme.radii.sm }]}>
                  <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold, fontSize: 13, textAlign: 'center' }}>
                    {receiptDoc.header}
                  </Text>
                  <PaperDivider />
                  {receiptDoc.lines.map((row) => (
                    <View key={row.left} style={styles.rowBetween}>
                      <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>
                        {row.left}
                      </Text>
                      <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>
                        {row.right}
                      </Text>
                    </View>
                  ))}
                  <PaperDivider />
                  <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiBold, fontSize: 12, textAlign: 'center' }}>
                    {receiptDoc.footer}
                  </Text>
                  {receiptDoc.showWatermark && (
                    <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium, fontSize: 10, textAlign: 'center', marginTop: 6 }}>
                      {receiptDoc.watermarkText}
                    </Text>
                  )}
                </View>
                <TextInput
                  accessibilityLabel="Receipt share caption"
                  value={shareCaption}
                  onChangeText={setShareCaption}
                  placeholder="Optional share caption..."
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  style={[styles.input, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
                />
                <View style={styles.rowGap}>
                  <Pressable onPress={() => void handleExportReceipt(false)} style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                    <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>Share Receipt PNG</Text>
                  </Pressable>
                  <Pressable onPress={() => void handleExportReceipt(true)} style={[styles.outlineBtn, { flex: 1, borderColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                    <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>Save to Gallery</Text>
                  </Pressable>
                </View>
              </PaperSurface>
            </PaywallGate>
          )}

          {/* 5.4 Year in Colors */}
          {activeTab === 'year_colors' && (
            <PaywallGate feature="yearInColors">
              <PaperSurface style={styles.card}>
                <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                  {currentYear} in Colors ({colorTiles.length} days)
                </Text>
                <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 12 }}>
                  Dominant colors are extracted on-device from downsampled photos and cached in SQLite (`local_photo_colors`).
                </Text>
                <View style={styles.paletteGrid}>
                  {colorTiles.slice(0, 120).map((t) => (
                    <View
                      key={t.date}
                      style={[styles.colorCell, { backgroundColor: t.hex }]}
                    />
                  ))}
                </View>
                <Pressable
                  onPress={() => void handleRefreshYearColors()}
                  disabled={extractingColors}
                  style={[styles.outlineBtn, { borderColor: theme.colors.notebook.violet, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>
                    {extractingColors ? 'Extracting On-Device Colors...' : 'Extract Dominant Photo Colors'}
                  </Text>
                </Pressable>
                <View style={styles.rowGap}>
                  <Pressable onPress={() => void handleExportYearPoster(false)} style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                    <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>Share Poster PNG</Text>
                  </Pressable>
                  <Pressable onPress={() => void handleExportYearPoster(true)} style={[styles.outlineBtn, { flex: 1, borderColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                    <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>Save to Gallery</Text>
                  </Pressable>
                </View>
              </PaperSurface>
            </PaywallGate>
          )}

          {/* 5.5 Memory Book PDF */}
          {activeTab === 'memory_book' && (
            <PaywallGate feature="memoryBookPdf">
              <PaperSurface style={styles.card}>
                <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                  Memory Book PDF (Local A5)
                </Text>
                <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 12 }}>
                  Generates an offline A5 PDF with a year-in-review recap and Tidy Page layout per day. Zero print-ordering integrations; shared only via your OS share sheet.
                </Text>
                <TextInput
                  accessibilityLabel="Memory Book PDF title"
                  value={bookTitle}
                  onChangeText={setBookTitle}
                  style={[styles.input, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
                />
                <View style={styles.rowGap}>
                  <TextInput
                    accessibilityLabel="Book start date"
                    value={bookStart}
                    onChangeText={setBookStart}
                    style={[styles.input, { flex: 1, color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
                  />
                  <TextInput
                    accessibilityLabel="Book end date"
                    value={bookEnd}
                    onChangeText={setBookEnd}
                    style={[styles.input, { flex: 1, color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
                  />
                </View>
                <Pressable onPress={() => void handleExportBookPdf()} style={[styles.primaryBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                  <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 14 }}>
                    Generate &amp; Share A5 PDF
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Create bespoke AI magazine from a collection"
                  onPress={() => router.push('/collections' as any)}
                  style={[styles.outlineBtn, { borderColor: theme.colors.notebook.violet, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>
                    Or Create Bespoke AI Magazine from a Collection →
                  </Text>
                </Pressable>
              </PaperSurface>
            </PaywallGate>
          )}

          {busyMsg ? (
            <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiMedium, fontSize: 13, textAlign: 'center' }}>
              {busyMsg}
            </Text>
          ) : null}
        </ScrollView>
        <PaywallModal
          visible={watermarkPaywallOpen}
          feature="pageCards"
          onClose={() => setWatermarkPaywallOpen(false)}
        />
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
  backBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18 },
  headerSpacer: { width: 44 },
  tabStripOuter: { maxHeight: 58, borderBottomWidth: 1 },
  tabStrip: { paddingHorizontal: 14, paddingVertical: 10, gap: 8, alignItems: 'center' },
  tabChip: { minHeight: 38, paddingHorizontal: 14, borderWidth: 1, justifyContent: 'center' },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 48 },
  card: { padding: 14, gap: 12 },
  sectionTitle: { fontSize: 16 },
  label: { fontSize: 12 },
  input: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  previewCard916: { borderWidth: 1.2, padding: 18, gap: 10, minHeight: 220, justifyContent: 'space-between' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowGap: { flexDirection: 'row', gap: 8 },
  primaryBtn: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  outlineBtn: { minHeight: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  slideRow: { borderWidth: 1, padding: 10, gap: 6 },
  receiptPaper: { borderWidth: 1, padding: 14, gap: 8 },
  paletteGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  colorCell: { width: 16, height: 16, borderRadius: 3 },
});
