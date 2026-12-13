import React, { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useTheme } from '@/src/theme';
import { NotebookBackground, PaperSurface, PaywallGate } from '@/src/components';
import {
  consumePendingNativeShareIntent,
  detectSharedUrlPattern,
  inboxRepository,
  LocalInboxItem,
  scanRecentScreenshotsIntoInbox,
} from '@/src/features/capture';
import { haptics } from '@/src/platform/haptics';

export default function InboxScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [items, setItems] = useState<LocalInboxItem[]>([]);
  const [manualInput, setManualInput] = useState('');
  const [targetDate, setTargetDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [titleEdits, setTitleEdits] = useState<Record<string, string>>({});
  const [scanningShots, setScanningShots] = useState(false);

  const loadInbox = useCallback(async () => {
    const nativeShare = await consumePendingNativeShareIntent();
    if (nativeShare?.text) {
      await inboxRepository.enqueueSharedTextOrUrl(nativeShare.text, 'share_sheet');
    } else if (nativeShare?.imageUri) {
      await inboxRepository.enqueueImageItem({
        uri: nativeShare.imageUri,
        sourceKind: 'share_sheet',
      });
    }
    const pending = await inboxRepository.listPendingItems();
    setItems(pending);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadInbox();
    }, [loadInbox]),
  );

  const handleAddManualShare = async () => {
    if (!manualInput.trim()) return;
    haptics.selection();
    await inboxRepository.enqueueSharedTextOrUrl(manualInput.trim(), 'share_sheet');
    setManualInput('');
    await loadInbox();
  };

  const handleScanScreenshots = async () => {
    if (scanningShots) return;
    setScanningShots(true);
    try {
      const res = await scanRecentScreenshotsIntoInbox(inboxRepository);
      if (!res.permissionGranted) {
        Alert.alert(
          'Screenshot Inbox',
          'Grant photo library permission to inspect screenshots from the last 24 hours.',
        );
      }
      await loadInbox();
    } finally {
      setScanningShots(false);
    }
  };

  const handleFileItem = async (item: LocalInboxItem) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate.trim())) {
      Alert.alert('Date Format', 'Use YYYY-MM-DD for filing date.');
      return;
    }
    const edited = titleEdits[item.id];
    if (edited !== undefined) {
      await inboxRepository.updateUserTitle(item.id, edited);
    }
    await inboxRepository.fileItemToDate(item.id, targetDate.trim());
    haptics.selection();
    await loadInbox();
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
            Share & Screenshot Inbox
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.scrollContent}
          initialNumToRender={10}
          windowSize={7}
          ListHeaderComponent={
            <View style={{ gap: 14 }}>
              <PaywallGate feature="shareSheetInbox">
                <PaperSurface style={styles.card}>
                  <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                    Clip Link or Note (Offline)
                  </Text>
                  <Text style={[styles.subline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                    Links pasted or shared from Spotify, Pinterest, Instagram, or Maps stay local with zero network previews fetched.
                  </Text>
                  <TextInput
                    accessibilityLabel="Paste URL or note to hold in inbox"
                    value={manualInput}
                    onChangeText={setManualInput}
                    placeholder="Paste URL (e.g. open.spotify.com/...) or quick thought"
                    placeholderTextColor={theme.colors.onSurfaceMuted}
                    style={[styles.input, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
                  />
                  <View style={styles.rowGap}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Hold item in inbox"
                      onPress={() => void handleAddManualShare()}
                      style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}
                    >
                      <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>
                        Save to Inbox
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Scan screenshots from last 24 hours"
                      onPress={() => void handleScanScreenshots()}
                      disabled={scanningShots}
                      style={[styles.outlineBtn, { flex: 1, borderColor: theme.colors.notebook.violet, borderRadius: theme.radii.sm }]}
                    >
                      <Text style={{ color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>
                        {scanningShots ? 'Scanning 24h...' : 'Scan 24h Screenshots'}
                      </Text>
                    </Pressable>
                  </View>
                </PaperSurface>
              </PaywallGate>

              <PaperSurface style={styles.card}>
                <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                  Pending Queue ({items.length})
                </Text>
                <TextInput
                  accessibilityLabel="Filing date YYYY-MM-DD"
                  value={targetDate}
                  onChangeText={setTargetDate}
                  placeholder="Filing date YYYY-MM-DD"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  style={[styles.input, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
                />
              </PaperSurface>
            </View>
          }
          ListEmptyComponent={
            <PaperSurface style={styles.card}>
              <Text style={[styles.subline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                Inbox is clear. Share text, URLs, or images to Tap a Day or scan recent screenshots above.
              </Text>
            </PaperSurface>
          }
          renderItem={({ item }) => {
            const urlMeta = item.url ? detectSharedUrlPattern(item.url) : null;
            return (
              <PaperSurface style={styles.card}>
                <View
                  style={[
                    styles.queueItem,
                    {
                      borderColor: theme.colors.outline,
                      backgroundColor: theme.colors.background,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                >
                  <View style={styles.rowAlign}>
                    <Ionicons
                      name={(urlMeta?.icon || (item.content_type === 'image' ? 'image-outline' : 'document-text-outline')) as any}
                      size={18}
                      color={theme.colors.primary}
                    />
                    <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>
                      {item.source_kind === 'screenshot'
                        ? 'Screenshot · Last 24h'
                        : urlMeta?.isUrl
                          ? `${urlMeta.label} · ${urlMeta.host}`
                          : 'Shared Note'}
                    </Text>
                  </View>

                  {item.media_path ? (
                    <Image source={{ uri: item.media_path }} style={styles.thumb} resizeMode="cover" />
                  ) : null}

                  {item.url ? (
                    <Text numberOfLines={2} style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 12 }}>
                      {item.url}
                    </Text>
                  ) : item.raw_text ? (
                    <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.ui, fontSize: 13 }}>
                      {item.raw_text}
                    </Text>
                  ) : null}

                  {item.ocr_text ? (
                    <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 12 }}>
                      OCR: {item.ocr_text.slice(0, 140)}
                    </Text>
                  ) : null}

                  <TextInput
                    accessibilityLabel="Optional title for inbox item"
                    value={titleEdits[item.id] ?? item.user_title ?? ''}
                    onChangeText={(v) => setTitleEdits((p) => ({ ...p, [item.id]: v }))}
                    placeholder="Add your title or caption..."
                    placeholderTextColor={theme.colors.onSurfaceMuted}
                    style={[styles.inputSmall, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.surface }]}
                  />

                  <View style={styles.rowGap}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`File inbox item to ${targetDate}`}
                      onPress={() => void handleFileItem(item)}
                      style={[styles.smallBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}
                    >
                      <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>
                        File to {targetDate}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Discard inbox item"
                      onPress={() => void inboxRepository.discardItem(item.id).then(loadInbox)}
                      style={[styles.smallBtn, { borderColor: theme.colors.danger, borderWidth: 1, borderRadius: theme.radii.sm }]}
                    >
                      <Text style={{ color: theme.colors.danger, fontFamily: theme.fonts.uiSemiBold, fontSize: 12 }}>
                        Discard
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </PaperSurface>
            );
          }}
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
  headerTitle: { fontSize: 17 },
  headerSpacer: { width: 44 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 48 },
  card: { padding: 14, gap: 10 },
  sectionTitle: { fontSize: 16 },
  subline: { fontSize: 13, lineHeight: 18 },
  input: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  inputSmall: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 },
  rowGap: { flexDirection: 'row', gap: 8 },
  rowAlign: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  primaryBtn: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  outlineBtn: { minHeight: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  queueItem: { borderWidth: 1, padding: 12, gap: 8 },
  thumb: { width: '100%', height: 140, borderRadius: 6 },
  smallBtn: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
