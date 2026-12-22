import React, { useCallback, useState } from 'react';
import {
  FlatList,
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
import { FEATURES } from '@/src/config/features';
import { ScrapbookStudioModal } from '@/src/features/exports';

export default function CollectionsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { date } = useLocalSearchParams<{ date?: string }>();
  const [name, setName] = useState('');
  const [collections, setCollections] = useState<LocalCollection[]>([]);
  const [memoryId, setMemoryId] = useState<string | null>(null);
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<Set<string>>(new Set());
  const [magazineCollection, setMagazineCollection] = useState<LocalCollection | null>(null);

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
                  {FEATURES.bespokeCollectionScrapbook.enabled && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Create AI Magazine for ${collection.name}`}
                      onPress={(e) => {
                        e.stopPropagation?.();
                        setMagazineCollection(collection);
                      }}
                      style={{
                        minHeight: 44,
                        justifyContent: 'center',
                        paddingHorizontal: 12,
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

      <ScrapbookStudioModal
        collection={magazineCollection}
        onClose={() => setMagazineCollection(null)}
      />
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
});
