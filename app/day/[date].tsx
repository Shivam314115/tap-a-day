import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Image,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO, isFuture } from 'date-fns';
import { useTheme, MoodType } from '@/src/theme';
import { MoodChip, VoiceNoteCard, MapPreview } from '@/src/components';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import {
  photoUploadQueue,
  LocalMediaUpload,
} from '@/src/features/photos';
import { createMediaSignedUrl } from '@/src/lib/storage';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { isMemoryDateLocked } from '@/src/utils/dateLimits';

export default function DayScreen() {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ date: string }>();
  const dateStr = params.date || format(new Date(), 'yyyy-MM-dd');
  const isLocked = isMemoryDateLocked(dateStr);
  const isFutureDate = isFuture(parseISO(dateStr));

  const [memory, setMemory] = useState<LocalMemory | null>(null);
  const [items, setItems] = useState<LocalMemoryItem[]>([]);
  const [uploads, setUploads] = useState<LocalMediaUpload[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPhoto, setSelectedPhoto] = useState<{
    id: string;
    uri: string;
    caption?: string | null;
  } | null>(null);

  // Load memory, items, and uploads
  const loadData = useCallback(async () => {
    try {
      const mem = await localMemoryRepository.getMemoryByDate(dateStr);
      setMemory(mem);

      if (mem) {
        const [loadedItems, loadedUploads] = await Promise.all([
          localMemoryRepository.getItemsByMemoryId(mem.id),
          photoUploadQueue.getUploadsForMemory(mem.id),
        ]);
        setItems(loadedItems);
        setUploads(loadedUploads);

        // Request signed URLs for synced media items that don't have a local uri
        const remoteMediaItems = loadedItems.filter(
          (item) =>
            (item.item_type === 'photo' || item.item_type === 'voice') &&
            item.media_path &&
            !item.media_path.startsWith('file://'),
        );
        if (remoteMediaItems.length > 0) {
          const urlEntries = await Promise.all(
            remoteMediaItems.map(async (item) => {
              const { signedUrl } = await createMediaSignedUrl(item.media_path!, 600);
              return signedUrl ? ([item.id, signedUrl] as const) : null;
            }),
          );
          const newUrls: Record<string, string> = {};
          for (const entry of urlEntries) {
            if (entry) {
              newUrls[entry[0]] = entry[1];
            }
          }
          if (Object.keys(newUrls).length > 0) {
            setSignedUrls((prev) => ({ ...prev, ...newUrls }));
          }
        }
      } else {
        setItems([]);
        setUploads([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [dateStr]);

  useEffect(() => {
    void loadData();
    // Subscribe to background upload queue updates
    const unsubscribe = photoUploadQueue.subscribe(() => {
      void loadData();
    });
    return unsubscribe;
  }, [loadData]);

  // Highlight toggle
  const handleToggleHighlight = async () => {
    if (!memory || isLocked) return;
    const newHighlight = !memory.is_highlight;
    const updated: LocalMemory = {
      ...memory,
      is_highlight: newHighlight,
      updated_at: new Date().toISOString(),
    };
    await localMemoryRepository.saveMemory(updated);
    setMemory(updated);
  };

  const handleRetryUpload = async (uploadId: string) => {
    await photoUploadQueue.retryUpload(uploadId);
  };

  const photoItems = items.filter((i) => i.item_type === 'photo');
  const voiceItems = items.filter((i) => i.item_type === 'voice');
  const textItems = items.filter((i) => i.item_type === 'text');
  const placeItem = items.find((i) => i.item_type === 'place');

  const effectivePlaceName = memory?.place_name || placeItem?.place_name || null;
  const effectiveLatitude = memory?.latitude ?? placeItem?.latitude ?? null;
  const effectiveLongitude = memory?.longitude ?? placeItem?.longitude ?? null;

  const handleRemovePlace = async () => {
    if (!memory || isLocked) return;
    const updatedMem: LocalMemory = {
      ...memory,
      place_name: null,
      latitude: null,
      longitude: null,
      sync_status: 'pending_update',
      updated_at: new Date().toISOString(),
    };
    await localMemoryRepository.saveMemory(updatedMem);
    setMemory(updatedMem);

    await syncQueueRepository.enqueue({
      entity_type: 'memory',
      entity_id: memory.id,
      operation: 'update',
      payload: JSON.stringify(updatedMem),
    });

    const placeItems = items.filter((i) => i.item_type === 'place');
    for (const pi of placeItems) {
      await localMemoryRepository.deleteItem(pi.id);
      await syncQueueRepository.enqueue({
        entity_type: 'memory_item',
        entity_id: pi.id,
        operation: 'delete',
        payload: JSON.stringify({ id: pi.id, memory_id: memory.id }),
      });
    }

    void syncWorker.triggerSync();
    await loadData();
  };

  const handleDeleteItem = async (itemId: string, itemType: string) => {
    if (isLocked) return;
    Alert.alert('Delete Item', `Are you sure you want to delete this ${itemType}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await localMemoryRepository.deleteItem(itemId);
          if (memory) {
            await syncQueueRepository.enqueue({
              entity_type: 'memory_item',
              entity_id: itemId,
              operation: 'delete',
              payload: JSON.stringify({ id: itemId, memory_id: memory.id }),
            });
            void syncWorker.triggerSync();
          }
          await loadData();
        },
      },
    ]);
  };

  const handleDeleteMemory = async () => {
    if (!memory || isLocked) return;
    Alert.alert(
      'Delete Memory',
      'Are you sure you want to delete this day and all its items?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const memId = memory.id;
            await localMemoryRepository.deleteMemory(memId);
            await syncQueueRepository.enqueue({
              entity_type: 'memory',
              entity_id: memId,
              operation: 'delete',
              payload: JSON.stringify({ id: memId }),
            });
            void syncWorker.triggerSync();
            router.replace('/(tabs)/home' as any);
          },
        },
      ],
    );
  };

  const formattedDate = format(parseISO(dateStr), 'EEEE, MMMM d, yyyy');

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      {/* Header */}
      <View
        style={[styles.header, { borderBottomColor: theme.colors.outline }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [
            styles.iconButton,
            { opacity: pressed ? 0.6 : 1 },
          ]}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color={theme.colors.onSurface} />
        </Pressable>

        <View style={styles.headerTitleContainer}>
          <Text
            style={[
              styles.headerDate,
              { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
            ]}
          >
            {formattedDate}
          </Text>
        </View>

        <View style={styles.headerRightActions}>
          {memory ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Memory Story"
                style={({ pressed }) => [
                  styles.iconButton,
                  { opacity: pressed ? 0.6 : 1 },
                ]}
                onPress={() =>
                  router.push({
                    pathname: '/story/[date]' as any,
                    params: { date: dateStr },
                  })
                }
              >
                <Ionicons
                  name="book-outline"
                  size={20}
                  color={theme.colors.onSurface}
                />
              </Pressable>

              {isLocked ? (
                <View style={styles.iconButton}>
                  <Ionicons name="lock-closed" size={18} color={theme.colors.onSurfaceMuted} />
                </View>
              ) : (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      memory.is_highlight ? 'Remove Highlight' : 'Set as Highlight'
                    }
                    style={({ pressed }) => [
                      styles.iconButton,
                      { opacity: pressed ? 0.6 : 1 },
                    ]}
                    onPress={handleToggleHighlight}
                  >
                    <Ionicons
                      name={memory.is_highlight ? 'star' : 'star-outline'}
                      size={22}
                      color={
                        memory.is_highlight
                          ? theme.colors.primary
                          : theme.colors.onSurfaceMuted
                      }
                    />
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Delete day entry"
                    style={({ pressed }) => [
                      styles.iconButton,
                      { opacity: pressed ? 0.6 : 1 },
                    ]}
                    onPress={handleDeleteMemory}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={20}
                      color={theme.colors.danger}
                    />
                  </Pressable>
                </>
              )}
            </>
          ) : (
            <View style={styles.iconButton} />
          )}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {isLocked && (
          <View
            style={[
              styles.lockedBanner,
              {
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.sm,
              },
            ]}
          >
            <Ionicons name="lock-closed" size={16} color={theme.colors.onSurfaceMuted} />
            <Text
              style={[
                styles.lockedText,
                { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
              ]}
            >
              Memories older than 30 days are locked and read-only.
            </Text>
          </View>
        )}
        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
          </View>
        ) : !memory && items.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons
              name="calendar-outline"
              size={48}
              color={theme.colors.onSurfaceMuted}
            />
            <Text
              style={[
                styles.emptyTitle,
                { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
              ]}
            >
              No Memory for This Day
            </Text>
            <Text
              style={[
                styles.emptySubtitle,
                {
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: 'Inter_400Regular',
                },
              ]}
            >
              Capture thoughts, a photo, or feelings from this date.
            </Text>
            {isLocked ? (
              <Text
                style={[
                  styles.lockedEmptyText,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: 'Inter_400Regular',
                  },
                ]}
              >
                This date is older than 30 days and can no longer be edited.
              </Text>
            ) : isFutureDate ? (
              <Text
                style={[
                  styles.lockedEmptyText,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: 'Inter_400Regular',
                  },
                ]}
              >
                Future dates cannot be recorded or edited.
              </Text>
            ) : (
              <View style={styles.emptyButtons}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Write Memory"
                  style={({ pressed }) => [
                    styles.primaryButton,
                    {
                      backgroundColor: theme.colors.primary,
                      borderRadius: theme.radii.full,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: '/write' as any,
                      params: { date: dateStr },
                    })
                  }
                >
                  <Ionicons
                    name="create-outline"
                    size={18}
                    color={theme.colors.onPrimary}
                    style={styles.buttonIcon}
                  />
                  <Text
                    style={[
                      styles.primaryButtonText,
                      {
                        color: theme.colors.onPrimary,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    Write Note
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add Photo"
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    {
                      backgroundColor: theme.colors.surfaceVariant,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.full,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: '/photos' as any,
                      params: { date: dateStr },
                    })
                  }
                >
                  <Ionicons
                    name="camera-outline"
                    size={18}
                    color={theme.colors.onSurface}
                    style={styles.buttonIcon}
                  />
                  <Text
                    style={[
                      styles.secondaryButtonText,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    Add Photo
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Record Voice"
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    {
                      backgroundColor: theme.colors.surfaceVariant,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.full,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: '/voice' as any,
                      params: { date: dateStr },
                    })
                  }
                >
                  <Ionicons
                    name="mic-outline"
                    size={18}
                    color={theme.colors.onSurface}
                    style={styles.buttonIcon}
                  />
                  <Text
                    style={[
                      styles.secondaryButtonText,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    Voice
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add Place"
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    {
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.full,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: '/place' as any,
                      params: { date: dateStr },
                    })
                  }
                >
                  <Ionicons
                    name="location-outline"
                    size={18}
                    color={theme.colors.onSurface}
                    style={styles.buttonIcon}
                  />
                  <Text
                    style={[
                      styles.secondaryButtonText,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    Place
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.dayDetails}>
            {/* Mood indicator */}
            {memory?.mood && (
              <View style={styles.moodRow}>
                <MoodChip
                  mood={memory.mood as MoodType}
                  isSelected={true}
                  onPress={() => {}}
                />
              </View>
            )}

            {/* Title */}
            {memory?.title && (
              <Text
                style={[
                  styles.memoryTitle,
                  { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
                ]}
              >
                {memory.title}
              </Text>
            )}

            {/* Place preview card (M7) */}
            {effectivePlaceName && (
              <View style={styles.placeSection}>
                <MapPreview
                  placeName={effectivePlaceName}
                  latitude={effectiveLatitude}
                  longitude={effectiveLongitude}
                  onEdit={
                    isLocked
                      ? undefined
                      : () =>
                          router.push({
                            pathname: '/place' as any,
                            params: { date: dateStr },
                          })
                  }
                  onRemove={isLocked ? undefined : handleRemovePlace}
                />
              </View>
            )}

            {/* Text Notes */}
            {textItems.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.textCard,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.md,
                  },
                ]}
              >
                <View style={styles.textCardHeader}>
                  <Text
                    style={[
                      styles.itemTypeLabel,
                      { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_500Medium' },
                    ]}
                  >
                    Note
                  </Text>
                  {!isLocked && (
                    <View style={styles.cardActionRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Edit note"
                        onPress={() =>
                          router.push({
                            pathname: '/write' as any,
                            params: { date: dateStr },
                          })
                        }
                        style={({ pressed }) => [
                          styles.cardActionButton,
                          { opacity: pressed ? 0.6 : 1 },
                        ]}
                      >
                        <Ionicons
                          name="create-outline"
                          size={18}
                          color={theme.colors.onSurface}
                        />
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Delete note"
                        onPress={() => handleDeleteItem(item.id, 'note')}
                        style={({ pressed }) => [
                          styles.cardActionButton,
                          { opacity: pressed ? 0.6 : 1 },
                        ]}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={18}
                          color={theme.colors.danger}
                        />
                      </Pressable>
                    </View>
                  )}
                </View>

                <Text
                  style={[
                    styles.textContent,
                    { color: theme.colors.onSurface, fontFamily: 'Inter_400Regular' },
                  ]}
                >
                  {item.text_content}
                </Text>
              </View>
            ))}

            {/* Photos Gallery */}
            {photoItems.length > 0 && (
              <View style={styles.gallerySection}>
                <Text
                  style={[
                    styles.sectionHeading,
                    { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
                  ]}
                >
                  Photos
                </Text>

                <View style={styles.photoGrid}>
                  {photoItems.map((item) => {
                    const upload = uploads.find((u) => u.item_id === item.id);
                    const imageSourceUri =
                      item.media_path?.startsWith('file://')
                        ? item.media_path
                        : upload?.local_uri ||
                          signedUrls[item.id] ||
                          item.media_path;

                    const isUploading = upload?.status === 'uploading';
                    const isFailed = upload?.status === 'failed';

                    return (
                      <View
                        key={item.id}
                        style={[
                          styles.photoCard,
                          {
                            backgroundColor: theme.colors.surfaceVariant,
                            borderColor: theme.colors.outline,
                            borderRadius: theme.radii.lg,
                          },
                        ]}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            item.text_content || 'View Photo in Full Screen'
                          }
                          onPress={() => {
                            if (imageSourceUri) {
                              setSelectedPhoto({
                                id: item.id,
                                uri: imageSourceUri,
                                caption: item.text_content,
                              });
                            }
                          }}
                          style={styles.imageWrapper}
                        >
                          {imageSourceUri ? (
                            <Image
                              source={{ uri: imageSourceUri }}
                              style={styles.photoImage}
                              resizeMode="cover"
                            />
                          ) : (
                            <View
                              style={[
                                styles.placeholderImage,
                                { backgroundColor: theme.colors.surfaceVariant },
                              ]}
                            >
                              <ActivityIndicator
                                size="small"
                                color={theme.colors.primary}
                              />
                            </View>
                          )}

                          {/* Upload Status Overlay (T5.1) */}
                          {isUploading && (
                            <View
                              style={[
                                styles.statusOverlay,
                                { backgroundColor: theme.colors.surface },
                              ]}
                            >
                              <ActivityIndicator
                                size="small"
                                color={theme.colors.primary}
                              />
                              <Text
                                style={[
                                  styles.statusText,
                                  {
                                    color: theme.colors.onSurface,
                                    fontFamily: 'Inter_500Medium',
                                  },
                                ]}
                              >
                                Uploading...
                              </Text>
                            </View>
                          )}

                          {isFailed && upload && (
                            <View
                              style={[
                                styles.failedOverlay,
                                { backgroundColor: theme.colors.surface },
                              ]}
                            >
                              <Ionicons
                                name="alert-circle"
                                size={22}
                                color={theme.colors.danger}
                              />
                              <Text
                                style={[
                                  styles.failedText,
                                  {
                                    color: theme.colors.danger,
                                    fontFamily: 'Inter_500Medium',
                                  },
                                ]}
                              >
                                Upload failed
                              </Text>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Retry Upload"
                                style={({ pressed }) => [
                                  styles.retryButton,
                                  {
                                    backgroundColor: theme.colors.primary,
                                    borderRadius: theme.radii.full,
                                    opacity: pressed ? 0.8 : 1,
                                  },
                                ]}
                                onPress={() => handleRetryUpload(upload.id)}
                              >
                                <Ionicons
                                  name="refresh"
                                  size={14}
                                  color={theme.colors.onPrimary}
                                  style={styles.retryIcon}
                                />
                                <Text
                                  style={[
                                    styles.retryButtonText,
                                    {
                                      color: theme.colors.onPrimary,
                                      fontFamily: 'Inter_600SemiBold',
                                    },
                                  ]}
                                >
                                  Retry
                                </Text>
                              </Pressable>
                            </View>
                          )}
                          {/* Delete photo overlay button */}
                          {!isLocked && (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Delete photo"
                              onPress={() => handleDeleteItem(item.id, 'photo')}
                              style={({ pressed }) => [
                                styles.photoDeleteOverlay,
                                {
                                  backgroundColor: theme.colors.surface,
                                  borderColor: theme.colors.outline,
                                  borderRadius: theme.radii.full,
                                  opacity: pressed ? 0.7 : 0.9,
                                },
                              ]}
                            >
                              <Ionicons
                                name="trash-outline"
                                size={16}
                                color={theme.colors.danger}
                              />
                            </Pressable>
                          )}
                        </Pressable>

                        {/* Caption below photo */}
                        {item.text_content && (
                          <View style={styles.captionWrapper}>
                            <Text
                              style={[
                                styles.captionText,
                                {
                                  color: theme.colors.onSurface,
                                  fontFamily: 'Inter_400Regular',
                                },
                              ]}
                            >
                              {item.text_content}
                            </Text>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Voice Notes Section (M6) */}
            {voiceItems.length > 0 && (
              <View style={styles.voiceSection}>
                <Text
                  style={[
                    styles.sectionHeading,
                    { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
                  ]}
                >
                  Voice Notes
                </Text>
                <View style={styles.voiceList}>
                  {voiceItems.map((item) => {
                    const upload = uploads.find((u) => u.item_id === item.id);
                    const audioSourceUri =
                      item.media_path?.startsWith('file://')
                        ? item.media_path
                        : upload?.local_uri ||
                          signedUrls[item.id] ||
                          item.media_path;

                    return (
                      <VoiceNoteCard
                        key={item.id}
                        uri={audioSourceUri || ''}
                        durationSec={item.duration_sec || 15}
                        caption={item.text_content}
                        uploadStatus={upload?.status || 'synced'}
                        onRetryUpload={
                          upload ? () => handleRetryUpload(upload.id) : undefined
                        }
                        onDelete={isLocked ? undefined : () => handleDeleteItem(item.id, 'voice note')}
                      />
                    );
                  })}
                </View>
              </View>
            )}

            {/* Add More Section */}
            {!isLocked && (
              <View style={styles.addMoreRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add Photo to this day"
                style={({ pressed }) => [
                  styles.addMoreButton,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.full,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
                onPress={() =>
                  router.push({
                    pathname: '/photos' as any,
                    params: { date: dateStr },
                  })
                }
              >
                <Ionicons
                  name="camera-outline"
                  size={16}
                  color={theme.colors.onSurface}
                  style={styles.buttonIcon}
                />
                <Text
                  style={[
                    styles.addMoreText,
                    {
                      color: theme.colors.onSurface,
                      fontFamily: 'Inter_600SemiBold',
                    },
                  ]}
                >
                  Add Photo
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Record Voice note for this day"
                style={({ pressed }) => [
                  styles.addMoreButton,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.full,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
                onPress={() =>
                  router.push({
                    pathname: '/voice' as any,
                    params: { date: dateStr },
                  })
                }
              >
                <Ionicons
                  name="mic-outline"
                  size={16}
                  color={theme.colors.onSurface}
                  style={styles.buttonIcon}
                />
                <Text
                  style={[
                    styles.addMoreText,
                    {
                      color: theme.colors.onSurface,
                      fontFamily: 'Inter_600SemiBold',
                    },
                  ]}
                >
                  Voice
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Write more notes for this day"
                style={({ pressed }) => [
                  styles.addMoreButton,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.full,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
                onPress={() =>
                  router.push({
                    pathname: '/write' as any,
                    params: { date: dateStr },
                  })
                }
              >
                <Ionicons
                  name="create-outline"
                  size={16}
                  color={theme.colors.onSurface}
                  style={styles.buttonIcon}
                />
                <Text
                  style={[
                    styles.addMoreText,
                    {
                      color: theme.colors.onSurface,
                      fontFamily: 'Inter_600SemiBold',
                    },
                  ]}
                >
                  Write Note
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Set or edit place for this day"
                style={({ pressed }) => [
                  styles.addMoreButton,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.full,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
                onPress={() =>
                  router.push({
                    pathname: '/place' as any,
                    params: { date: dateStr },
                  })
                }
              >
                <Ionicons
                  name="location-outline"
                  size={16}
                  color={theme.colors.onSurface}
                  style={styles.buttonIcon}
                />
                <Text
                  style={[
                    styles.addMoreText,
                    {
                      color: theme.colors.onSurface,
                      fontFamily: 'Inter_600SemiBold',
                    },
                  ]}
                >
                  {effectivePlaceName ? 'Edit Place' : 'Place'}
                </Text>
              </Pressable>
            </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Expanded Photo Preview Modal */}
      {selectedPhoto && (
        <View
          style={[
            styles.modalOverlay,
            { backgroundColor: theme.colors.background },
          ]}
        >
          <SafeAreaView style={styles.modalSafeArea}>
            <View style={styles.modalHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close photo preview"
                style={({ pressed }) => [
                  styles.iconButton,
                  { opacity: pressed ? 0.6 : 1 },
                ]}
                onPress={() => setSelectedPhoto(null)}
              >
                <Ionicons
                  name="close"
                  size={28}
                  color={theme.colors.onSurface}
                />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete this photo"
                style={({ pressed }) => [
                  styles.iconButton,
                  { opacity: pressed ? 0.6 : 1 },
                ]}
                onPress={() => {
                  const photoId = selectedPhoto.id;
                  setSelectedPhoto(null);
                  void handleDeleteItem(photoId, 'photo');
                }}
              >
                <Ionicons
                  name="trash-outline"
                  size={24}
                  color={theme.colors.danger}
                />
              </Pressable>
            </View>

            <View style={styles.modalBody}>
              <Image
                source={{ uri: selectedPhoto.uri }}
                style={styles.modalImage}
                resizeMode="contain"
              />
              {selectedPhoto.caption && (
                <View
                  style={[
                    styles.modalCaptionContainer,
                    {
                      backgroundColor: theme.colors.surfaceVariant,
                      borderRadius: theme.radii.md,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.modalCaptionText,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: 'Inter_400Regular',
                      },
                    ]}
                  >
                    {selectedPhoto.caption}
                  </Text>
                </View>
              )}
            </View>
          </SafeAreaView>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerDate: {
    fontSize: 16,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  emptyTitle: {
    fontSize: 20,
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 24,
  },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    marginBottom: 16,
    gap: 8,
  },
  lockedText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  lockedEmptyText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 16,
    paddingHorizontal: 24,
  },
  emptyButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
    width: '100%',
  },
  primaryButton: {
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  primaryButtonText: {
    fontSize: 14,
  },
  secondaryButton: {
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    minHeight: 48,
    borderWidth: 1,
  },
  secondaryButtonText: {
    fontSize: 14,
  },
  buttonIcon: {
    marginRight: 6,
  },
  dayDetails: {
    gap: 20,
  },
  moodRow: {
    flexDirection: 'row',
  },
  memoryTitle: {
    fontSize: 24,
    lineHeight: 30,
  },
  placeSection: {
    marginTop: 4,
  },
  textCard: {
    padding: 16,
    borderWidth: 1,
  },
  textCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  itemTypeLabel: {
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  cardActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardActionButton: {
    padding: 4,
  },
  textContent: {
    fontSize: 15,
    lineHeight: 22,
  },
  gallerySection: {
    marginTop: 8,
    gap: 12,
  },
  voiceSection: {
    marginTop: 8,
    gap: 12,
  },
  voiceList: {
    gap: 12,
  },
  sectionHeading: {
    fontSize: 18,
  },
  photoGrid: {
    gap: 16,
  },
  photoCard: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  imageWrapper: {
    position: 'relative',
    width: '100%',
    aspectRatio: 4 / 3,
  },
  photoDeleteOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    zIndex: 10,
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  placeholderImage: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusOverlay: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    gap: 8,
    opacity: 0.92,
  },
  statusText: {
    fontSize: 12,
  },
  failedOverlay: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    opacity: 0.95,
  },
  failedText: {
    fontSize: 12,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  retryIcon: {
    marginRight: 4,
  },
  retryButtonText: {
    fontSize: 11,
  },
  captionWrapper: {
    padding: 12,
  },
  captionText: {
    fontSize: 13,
    lineHeight: 18,
  },
  addMoreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 8,
    width: '100%',
  },
  addMoreButton: {
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    minHeight: 48,
    borderWidth: 1,
  },
  addMoreText: {
    fontSize: 13,
  },
  modalOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 999,
  },
  modalSafeArea: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  modalBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalImage: {
    width: '100%',
    height: '80%',
  },
  modalCaptionContainer: {
    marginTop: 16,
    padding: 12,
    maxWidth: '90%',
  },
  modalCaptionText: {
    fontSize: 14,
    textAlign: 'center',
  },
});
