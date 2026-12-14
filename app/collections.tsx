import React, { useCallback, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { organizationRepository, LocalCollection } from '@/src/features/organization/organizationRepository';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { isFeatureEnabled } from '@/src/config/features';
import { PaywallGate } from '@/src/components';
import {
  DEFAULT_SCRAPBOOK_SERVICE_URL,
  generateAndShareCollectionScrapbook,
  ScrapbookGenerationStage,
} from '@/src/features/exports';

export default function CollectionsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { date } = useLocalSearchParams<{ date?: string }>();
  const [name, setName] = useState('');
  const [collections, setCollections] = useState<LocalCollection[]>([]);
  const [memoryId, setMemoryId] = useState<string | null>(null);
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<Set<string>>(new Set());
  const [magazineCollection, setMagazineCollection] = useState<LocalCollection | null>(null);
  const [editionSubtitle, setEditionSubtitle] = useState('');
  const [styleHint, setStyleHint] = useState('');
  const [serviceUrl, setServiceUrl] = useState(DEFAULT_SCRAPBOOK_SERVICE_URL);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [generationStage, setGenerationStage] = useState<ScrapbookGenerationStage | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadCollections = useCallback(async () => {
    const [allCollections, memory] = await Promise.all([
      organizationRepository.listCollections(),
      date ? localMemoryRepository.getMemoryByDate(date) : Promise.resolve(null),
    ]);
    setCollections(allCollections);
    setMemoryId(memory?.id ?? null);
    if (memory) {
      const collectionIds =
        await organizationRepository.getCollectionIdsForMemory(memory.id);
      setSelectedCollectionIds(new Set(collectionIds));
    } else {
      setSelectedCollectionIds(new Set());
    }
  }, [date]);

  useFocusEffect(
    useCallback(() => {
      void loadCollections();
    }, [loadCollections]),
  );

  const handleCreate = async () => {
    const created = await organizationRepository.createCollection(name);
    if (!created) return;
    setName('');
    if (memoryId) {
      await organizationRepository.addMemoryToCollection(created.id, memoryId);
    }
    await loadCollections();
  };

  const handleToggle = async (collection: LocalCollection) => {
    if (!memoryId) return;
    const isSelected = selectedCollectionIds.has(collection.id);
    if (isSelected) {
      await organizationRepository.removeMemoryFromCollection(collection.id, memoryId);
    } else {
      await organizationRepository.addMemoryToCollection(collection.id, memoryId);
    }
    await loadCollections();
  };

  const handleGenerateMagazine = async () => {
    if (!magazineCollection || isGeneratingPdf) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsGeneratingPdf(true);
    setGenerationStage('preparing');
    try {
      const res = await generateAndShareCollectionScrapbook(magazineCollection.id, {
        serviceUrl: serviceUrl.trim() || undefined,
        editionSubtitle: editionSubtitle.trim() || undefined,
        styleHint: styleHint.trim() || undefined,
        signal: controller.signal,
        onStage: (stage) => setGenerationStage(stage),
      });
      setMagazineCollection(null);
      Alert.alert(
        'Magazine PDF Ready',
        res.engine === 'cloud_frontier'
          ? `Created bespoke magazine (${res.memoryCount} memories, ${res.photoCount} photos).`
          : `Created local A5 collection PDF (${res.memoryCount} memories). Connect a FastAPI server URL for Frontier AI bespoke layouts.`,
      );
    } catch (err: any) {
      if (!controller.signal.aborted) {
        Alert.alert('Magazine Export', err?.message || 'Could not generate collection magazine.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsGeneratingPdf(false);
      setGenerationStage(null);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.outline }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={22} color={theme.colors.onSurface} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>Collections</Text>
        <View style={styles.backButton} />
      </View>

      <FlatList
        data={collections}
        keyExtractor={(collection) => collection.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        windowSize={7}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Text style={[styles.description, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
              Keep related memories together on this device.
            </Text>

            <View style={styles.createRow}>
              <TextInput
                accessibilityLabel="New collection name"
                value={name}
                onChangeText={setName}
                maxLength={48}
                placeholder="Collection name"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                style={[
                  styles.input,
                  {
                    color: theme.colors.onSurface,
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                    fontFamily: theme.fonts.ui,
                  },
                ]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Create collection"
                disabled={!name.trim()}
                onPress={() => void handleCreate()}
                style={({ pressed }) => [
                  styles.createButton,
                  {
                    backgroundColor: theme.colors.primary,
                    borderRadius: theme.radii.sm,
                    opacity: !name.trim() ? 0.45 : pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons name="add" size={22} color={theme.colors.onPrimary} />
              </Pressable>
            </View>

            <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold }]}>
              {memoryId ? 'Add this memory to' : 'Your collections'}
            </Text>
          </View>
        }
        ListEmptyComponent={
          <Text style={[styles.emptyText, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
            Your collections will appear here.
          </Text>
        }
        renderItem={({ item: collection }) => {
          const selected = selectedCollectionIds.has(collection.id);
          return (
            <Pressable
              accessibilityRole={memoryId ? 'checkbox' : 'button'}
              accessibilityState={memoryId ? { checked: selected } : undefined}
              accessibilityLabel={`${collection.name}, ${collection.memory_count ?? 0} memories`}
              onPress={() => {
                if (memoryId) {
                  void handleToggle(collection);
                } else {
                  router.push({
                    pathname: '/(tabs)/search' as any,
                    params: { collectionId: collection.id, collectionName: collection.name },
                  });
                }
              }}
              style={({ pressed }) => [
                styles.collectionRow,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: selected ? theme.colors.primary : theme.colors.outline,
                  borderRadius: theme.radii.sm,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <View style={styles.collectionInfo}>
                <Text style={[styles.collectionName, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium }]}>{collection.name}</Text>
                <Text style={[styles.collectionCount, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                  {collection.memory_count ?? 0} memories
                </Text>
              </View>
              {memoryId ? (
                <Ionicons
                  name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={selected ? theme.colors.primary : theme.colors.onSurfaceMuted}
                />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {isFeatureEnabled('bespokeCollectionScrapbook') && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Create AI Magazine for ${collection.name}`}
                      onPress={(e) => {
                        e.stopPropagation?.();
                        setEditionSubtitle('');
                        setStyleHint('');
                        setMagazineCollection(collection);
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: theme.radii.full,
                        borderWidth: 1,
                        borderColor: theme.colors.primary,
                        backgroundColor: theme.colors.background,
                      }}
                    >
                      <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold, fontSize: 12 }}>
                        AI Magazine
                      </Text>
                    </Pressable>
                  )}
                  <Ionicons name="chevron-forward" size={18} color={theme.colors.primary} />
                </View>
              )}
            </Pressable>
          );
        }}
      />

      <Modal
        visible={Boolean(magazineCollection)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          abortRef.current?.abort();
          setMagazineCollection(null);
        }}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.colors.backdrop }]}>
          <PaywallGate feature="bespokeCollectionScrapbook">
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.md,
                },
              ]}
            >
              <Text style={[styles.modalTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                Bespoke AI Magazine (PDF)
              </Text>
              <Text style={[styles.modalSubtitle, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                {magazineCollection?.name} ({magazineCollection?.memory_count ?? 0} memories)
              </Text>
              <Text style={[styles.privacyNotice, { color: theme.colors.onSurface, backgroundColor: theme.colors.background, borderColor: theme.colors.outline, fontFamily: theme.fonts.ui }]}>
                Privacy Notice: Only the unsealed photos and notes inside &ldquo;{magazineCollection?.name}&rdquo; are sent ephemerally when you tap Generate and are deleted immediately after your PDF is returned.
              </Text>

              <TextInput
                accessibilityLabel="Magazine subtitle"
                value={editionSubtitle}
                onChangeText={setEditionSubtitle}
                placeholder="Edition subtitle (optional, e.g. 21st Birthday Issue)"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                style={[styles.modalInput, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background, fontFamily: theme.fonts.ui }]}
              />
              <TextInput
                accessibilityLabel="Magazine style hint"
                value={styleHint}
                onChangeText={setStyleHint}
                placeholder="Style hint (optional, e.g. retro pixel, warm vinyl, editorial)"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                style={[styles.modalInput, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background, fontFamily: theme.fonts.ui }]}
              />
              <TextInput
                accessibilityLabel="Scrapbook service URL"
                value={serviceUrl}
                onChangeText={setServiceUrl}
                placeholder="FastAPI Server URL (optional — leave blank for local A5 PDF)"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                autoCapitalize="none"
                style={[styles.modalInput, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background, fontFamily: theme.fonts.ui }]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Use local USB FastAPI server"
                onPress={() => setServiceUrl('http://localhost:8080')}
                style={{
                  alignSelf: 'flex-start',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: theme.radii.full,
                  borderWidth: 1,
                  borderColor: theme.colors.outline,
                  backgroundColor: theme.colors.background,
                }}
              >
                <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiMedium, fontSize: 11 }}>
                  Use USB Server (http://localhost:8080)
                </Text>
              </Pressable>

              {generationStage && (
                <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>
                  {generationStage === 'preparing'
                    ? 'Preparing & downscaling photos...'
                    : generationStage === 'designing'
                      ? 'Frontier AI Art Director designing bespoke spreads...'
                      : generationStage === 'rendering'
                        ? 'Rendering crisp A5 PDF...'
                        : 'Done!'}
                </Text>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Generate bespoke magazine PDF"
                disabled={isGeneratingPdf}
                onPress={() => void handleGenerateMagazine()}
                style={[
                  styles.modalPrimaryBtn,
                  {
                    backgroundColor: theme.colors.primary,
                    borderRadius: theme.radii.sm,
                    opacity: isGeneratingPdf ? 0.6 : 1,
                  },
                ]}
              >
                <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 14 }}>
                  {isGeneratingPdf ? 'Generating Magazine...' : 'Generate & Share PDF'}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel magazine export"
                onPress={() => {
                  abortRef.current?.abort();
                  setMagazineCollection(null);
                }}
                style={styles.modalCancelBtn}
              >
                <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium, fontSize: 14 }}>
                  Cancel
                </Text>
              </Pressable>
            </View>
          </PaywallGate>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    minHeight: 56,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: { width: 44, height: 44, justifyContent: 'center' },
  headerTitle: { fontSize: 17 },
  content: { padding: 20, gap: 12 },
  description: { fontSize: 14, lineHeight: 20, marginBottom: 4 },
  createRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, minHeight: 48, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  createButton: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 15, marginTop: 12 },
  emptyText: { fontSize: 14, lineHeight: 20 },
  collectionRow: {
    minHeight: 58,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  collectionInfo: { flex: 1, paddingRight: 10, gap: 2 },
  collectionName: { fontSize: 15 },
  collectionCount: { fontSize: 12 },
  modalBackdrop: { flex: 1, justifyContent: 'center', paddingHorizontal: 18 },
  modalCard: { borderWidth: 1, padding: 16, gap: 10 },
  modalTitle: { fontSize: 18 },
  modalSubtitle: { fontSize: 13 },
  privacyNotice: { borderWidth: 1, borderRadius: 6, padding: 10, fontSize: 12, lineHeight: 17 },
  modalInput: { minHeight: 42, borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, fontSize: 13 },
  modalPrimaryBtn: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  modalCancelBtn: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
});
