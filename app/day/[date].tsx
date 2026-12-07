import React, { useState, useCallback } from 'react';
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
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO, isFuture } from 'date-fns';
import {
  useTheme,
  useJournalFont,
  MoodType,
  NOTEBOOK_LINE_HEIGHT,
} from '@/src/theme';
import {
  MoodBadge,
  VoiceNoteCard,
  VideoMemoryCard,
  MapPreview,
  NotebookBackground,
  PolaroidCard,
  HandDrawnHighlight,
  PaperDivider,
} from '@/src/components';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import {
  photoUploadQueue,
  LocalMediaUpload,
} from '@/src/features/photos';
import { localMediaManager } from '@/src/features/media/localMediaManager';
import {
  isLocalMediaUri,
  isRemoteHttpUrl,
  resolveMediaDisplayUri,
} from '@/src/features/media/resolveMediaUri';
import { createMediaSignedUrl } from '@/src/lib/storage';
import { isCloudSyncEnabled } from '@/src/features/sync/cloudSyncConfig';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { isMemoryDateLocked } from '@/src/utils/dateLimits';

export default function DayScreen() {
  const theme = useTheme();
  const journalFont = useJournalFont();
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

        if (isCloudSyncEnabled()) {
          const remoteMediaItems = loadedItems.filter(
            (item) =>
              (item.item_type === 'photo' ||
                item.item_type === 'video' ||
                item.item_type === 'voice') &&
              item.media_path &&
              !isLocalMediaUri(item.media_path) &&
              !isRemoteHttpUrl(item.media_path),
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
        }
      } else {
        setItems([]);
        setUploads([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [dateStr]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
      const unsubscribe = photoUploadQueue.subscribe(() => {
        void loadData();
      });
      return unsubscribe;
    }, [loadData]),
  );

  const handleToggleHighlight = async () => {
    if (!memory || isLocked) return;
    const newHighlight = !memory.is_highlight;
    const cloudEnabled = isCloudSyncEnabled();
    const updated: LocalMemory = {
      ...memory,
      is_highlight: newHighlight,
      sync_status: cloudEnabled ? 'pending_update' : 'synced',
      updated_at: new Date().toISOString(),
    };
    await localMemoryRepository.saveMemory(updated);
    setMemory(updated);
  };

  const handleRetryUpload = async (uploadId: string) => {
    await photoUploadQueue.retryUpload(uploadId);
  };

  const photoItems = items.filter((i) => i.item_type === 'photo');
  const videoItems = items.filter((i) => i.item_type === 'video');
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
    const targetItem = items.find((i) => i.id === itemId);
    Alert.alert('Delete Item', `Are you sure you want to delete this ${itemType}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await localMemoryRepository.deleteItem(itemId);
          if (targetItem) {
            await localMediaManager.deleteLocalMediaItem(targetItem);
          }
          if (memory && isCloudSyncEnabled()) {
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
            for (const item of items) {
              await localMediaManager.deleteLocalMediaItem(item);
            }
            await localMemoryRepository.deleteMemory(memId);
            if (isCloudSyncEnabled()) {
              await syncQueueRepository.enqueue({
                entity_type: 'memory',
                entity_id: memId,
                operation: 'delete',
                payload: JSON.stringify({ id: memId }),
              });
              void syncWorker.triggerSync();
            }
            router.replace('/(tabs)/home' as any);
          },
        },
      ],
    );
  };

  const formattedDate = format(parseISO(dateStr), 'EEEE, MMMM d, yyyy');

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      {/* Top Paper Toolbar Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: theme.colors.surface,
              borderBottomColor: theme.colors.outline,
            },
          ]}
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
            <Ionicons name="arrow-back" size={22} color={theme.colors.onSurface} />
          </Pressable>

          <View style={styles.headerTitleContainer}>
            <Text
              numberOfLines={1}
              style={[
                styles.headerDate,
                {
                  color: theme.colors.onSurface,
                  fontFamily: theme.fonts.handwrittenNeat,
                },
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
                    color={theme.colors.notebook.violet}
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
                        size={21}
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
          style={styles.scrollView}
          contentContainerStyle={styles.scrollFill}
          showsVerticalScrollIndicator={false}
        >
          <NotebookBackground variant="fullNotebook" marginLeft={34}>
            <View style={styles.scrollContent}>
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
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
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
              <View
                style={[
                  styles.emptyIconCircle,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.full,
                  },
                ]}
              >
                <Ionicons
                  name="calendar-outline"
                  size={34}
                  color={theme.colors.notebook.violet}
                />
              </View>
              <Text
                style={[
                  styles.emptyTitle,
                  {
                    color: theme.colors.onSurface,
                    fontFamily: theme.fonts.handwrittenNeat,
                  },
                ]}
              >
                No Memory for This Day
              </Text>
              <Text
                style={[
                  styles.emptySubtitle,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: theme.fonts.ui,
                  },
                ]}
              >
                Capture thoughts, a photo, or feelings from this date.
              </Text>
              {isLocked ? (
                <Text
                  style={[
                    styles.lockedEmptyText,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  This date is older than 30 days and can no longer be edited.
                </Text>
              ) : isFutureDate ? (
                <Text
                  style={[
                    styles.lockedEmptyText,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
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
                      theme.shadows.paper,
                      {
                        backgroundColor: theme.colors.primary,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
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
                        { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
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
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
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
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Add Photo
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add Video"
                    style={({ pressed }) => [
                      styles.secondaryButton,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                    onPress={() =>
                      router.push({
                        pathname: '/video' as any,
                        params: { date: dateStr },
                      })
                    }
                  >
                    <Ionicons
                      name="videocam-outline"
                      size={18}
                      color={theme.colors.onSurface}
                      style={styles.buttonIcon}
                    />
                    <Text
                      style={[
                        styles.secondaryButtonText,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Add Video
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Record Voice"
                    style={({ pressed }) => [
                      styles.secondaryButton,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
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
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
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
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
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
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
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
              {/* Handwritten Date Annotation + Mood & Highlight Stamps */}
              <View style={styles.pageMetaHeader}>
                <Text
                  style={[
                    styles.pageDateAnnotation,
                    {
                      color: theme.colors.primary,
                      fontFamily: theme.fonts.handwrittenNeat,
                    },
                  ]}
                >
                  {formattedDate}
                </Text>

                <View style={styles.stampsRow}>
                  {memory?.mood && (
                    <MoodBadge mood={memory.mood as MoodType} size="md" />
                  )}
                  {memory?.is_highlight && <HandDrawnHighlight size="md" />}
                </View>
              </View>

              {/* Title in expressive handwritten typography */}
              {memory?.title && (
                <Text
                  style={[
                    styles.memoryTitle,
                    {
                      color: journalFont.inkColor,
                      fontFamily: theme.fonts.handwrittenCursive,
                      includeFontPadding: false,
                    },
                  ]}
                >
                  {memory.title}
                </Text>
              )}

              {/* Continuous Diary Writing directly on ruled paper */}
              {textItems.map((item) => (
                <View key={item.id} style={styles.ruledNoteBlock}>
                  {!isLocked && (
                    <View style={styles.inlineNoteActions}>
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
                          size={17}
                          color={theme.colors.primary}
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
                          size={17}
                          color={theme.colors.danger}
                        />
                      </Pressable>
                    </View>
                  )}

                  <Text
                    style={[
                      styles.textContent,
                      {
                        color: journalFont.inkColor,
                        fontFamily: journalFont.fontFamily,
                        fontSize: journalFont.fontSize,
                        lineHeight: NOTEBOOK_LINE_HEIGHT,
                        letterSpacing: journalFont.penTip.letterSpacing,
                        includeFontPadding: false,
                      },
                    ]}
                  >
                    {item.text_content}
                  </Text>
                </View>
              ))}

              {/* Photos Gallery as Scrapbook Polaroids */}
              {photoItems.length > 0 && (
                <View style={styles.gallerySection}>
                  <Text
                    style={[
                      styles.sectionHeading,
                      {
                        color: theme.colors.onSurfaceMuted,
                        fontFamily: theme.fonts.uiBold,
                      },
                    ]}
                  >
                    Photos
                  </Text>

                  <View style={styles.photoGrid}>
                    {photoItems.map((item) => {
                      const upload = uploads.find((u) => u.item_id === item.id);
                      const imageSourceUri = resolveMediaDisplayUri({
                        mediaPath: item.media_path,
                        localUploadUri: upload?.local_uri,
                        signedUrl: signedUrls[item.id],
                      });

                      const isUploading = upload?.status === 'uploading';
                      const isFailed = upload?.status === 'failed';

                      return (
                        <PolaroidCard
                          key={item.id}
                          imageUri={imageSourceUri}
                          caption={item.text_content}
                          dateLabel={formattedDate}
                          aspectRatio={16 / 10}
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
                          placeholder={
                            <View style={styles.placeholderImage}>
                              <ActivityIndicator
                                size="small"
                                color={theme.colors.primary}
                              />
                            </View>
                          }
                          overlayTopRight={
                            !isLocked ? (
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
                                    opacity: pressed ? 0.7 : 0.92,
                                  },
                                ]}
                              >
                                <Ionicons
                                  name="trash-outline"
                                  size={16}
                                  color={theme.colors.danger}
                                />
                              </Pressable>
                            ) : undefined
                          }
                          overlayCenter={
                            isUploading ? (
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
                                      fontFamily: theme.fonts.uiMedium,
                                    },
                                  ]}
                                >
                                  Uploading...
                                </Text>
                              </View>
                            ) : isFailed && upload ? (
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
                                      fontFamily: theme.fonts.uiMedium,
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
                                        fontFamily: theme.fonts.uiSemiBold,
                                      },
                                    ]}
                                  >
                                    Retry
                                  </Text>
                                </Pressable>
                              </View>
                            ) : undefined
                          }
                        />
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Videos Section */}
              {videoItems.length > 0 && (
                <View style={styles.gallerySection}>
                  <Text
                    style={[
                      styles.sectionHeading,
                      {
                        color: theme.colors.onSurfaceMuted,
                        fontFamily: theme.fonts.uiBold,
                      },
                    ]}
                  >
                    Videos
                  </Text>
                  <View style={styles.photoGrid}>
                    {videoItems.map((item) => {
                      const upload = uploads.find((u) => u.item_id === item.id);
                      const videoSourceUri = resolveMediaDisplayUri({
                        mediaPath: item.media_path,
                        localUploadUri: upload?.local_uri,
                        signedUrl: signedUrls[item.id],
                      });
                      return (
                        <VideoMemoryCard
                          key={item.id}
                          uri={videoSourceUri}
                          durationSec={item.duration_sec}
                          caption={item.text_content}
                          mediaSource={item.media_source}
                          onDelete={
                            isLocked
                              ? undefined
                              : () => handleDeleteItem(item.id, 'video')
                          }
                        />
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Voice Notes Section */}
              {voiceItems.length > 0 && (
                <View style={styles.voiceSection}>
                  <Text
                    style={[
                      styles.sectionHeading,
                      {
                        color: theme.colors.onSurfaceMuted,
                        fontFamily: theme.fonts.uiBold,
                      },
                    ]}
                  >
                    Voice Notes
                  </Text>
                  <View style={styles.voiceList}>
                    {voiceItems.map((item) => {
                      const upload = uploads.find((u) => u.item_id === item.id);
                      const audioSourceUri = resolveMediaDisplayUri({
                        mediaPath: item.media_path,
                        localUploadUri: upload?.local_uri,
                        signedUrl: signedUrls[item.id],
                      });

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
                          onDelete={
                            isLocked
                              ? undefined
                              : () => handleDeleteItem(item.id, 'voice note')
                          }
                        />
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Location Stamp Section */}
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

              {!isLocked && (
                <>
                  <PaperDivider />
                  <View style={styles.addMoreRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Add Photo to this day"
                      style={({ pressed }) => [
                        styles.addMoreButton,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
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
                        color={theme.colors.primary}
                        style={styles.buttonIcon}
                      />
                      <Text
                        style={[
                          styles.addMoreText,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        Add Photo
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Add Video to this day"
                      style={({ pressed }) => [
                        styles.addMoreButton,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                      onPress={() =>
                        router.push({
                          pathname: '/video' as any,
                          params: { date: dateStr },
                        })
                      }
                    >
                      <Ionicons
                        name="videocam-outline"
                        size={16}
                        color={theme.colors.primary}
                        style={styles.buttonIcon}
                      />
                      <Text
                        style={[
                          styles.addMoreText,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        Add Video
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Record Voice note for this day"
                      style={({ pressed }) => [
                        styles.addMoreButton,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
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
                        color={theme.colors.notebook.violet}
                        style={styles.buttonIcon}
                      />
                      <Text
                        style={[
                          styles.addMoreText,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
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
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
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
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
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
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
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
                        color={theme.colors.primary}
                        style={styles.buttonIcon}
                      />
                      <Text
                        style={[
                          styles.addMoreText,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        {effectivePlaceName ? 'Edit Place' : 'Place'}
                      </Text>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          )}
            </View>
          </NotebookBackground>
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
                  <Ionicons name="close" size={28} color={theme.colors.onSurface} />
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
                  <Ionicons name="trash-outline" size={24} color={theme.colors.danger} />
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
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modalCaptionText,
                        {
                          color: theme.colors.onSurface,
                          fontFamily: journalFont.fontFamily,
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
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  headerDate: {
    fontSize: 17,
    lineHeight: 22,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollFill: {
    flexGrow: 1,
  },
  scrollContent: {
    paddingLeft: 46, // Past pink margin line
    paddingRight: 18,
    paddingTop: 18,
    paddingBottom: 60,
  },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderWidth: 1,
    marginBottom: 14,
  },
  lockedText: {
    fontSize: 13,
    flex: 1,
  },
  loadingContainer: {
    paddingVertical: 64,
    alignItems: 'center',
  },
  emptyContainer: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 12,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 24,
    lineHeight: 30,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 12,
  },
  lockedEmptyText: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },
  emptyButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 14,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderWidth: 1,
    minHeight: 46,
  },
  primaryButtonText: {
    fontSize: 14,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderWidth: 1,
    minHeight: 46,
  },
  secondaryButtonText: {
    fontSize: 14,
  },
  buttonIcon: {
    marginRight: 6,
  },
  dayDetails: {
    gap: 16,
  },
  pageMetaHeader: {
    gap: 8,
  },
  pageDateAnnotation: {
    fontSize: 16,
    lineHeight: 22,
  },
  stampsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  memoryTitle: {
    fontSize: 30,
    lineHeight: 38,
  },
  ruledNoteBlock: {
    position: 'relative',
    paddingVertical: 2,
  },
  inlineNoteActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 6,
    marginBottom: 2,
  },
  cardActionButton: {
    padding: 4,
  },
  textContent: {
    // Line-height matched to NOTEBOOK_LINE_HEIGHT (28) inline
  },
  gallerySection: {
    gap: 12,
    marginTop: 6,
  },
  sectionHeading: {
    fontSize: 12,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  photoGrid: {
    gap: 18,
  },
  placeholderImage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoDeleteOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 34,
    height: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusOverlay: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusText: {
    fontSize: 12,
  },
  failedOverlay: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    padding: 10,
    gap: 6,
    alignItems: 'center',
  },
  failedText: {
    fontSize: 12,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  retryIcon: {
    marginRight: 4,
  },
  retryButtonText: {
    fontSize: 12,
  },
  voiceSection: {
    gap: 10,
    marginTop: 4,
  },
  voiceList: {
    gap: 10,
  },
  placeSection: {
    marginTop: 4,
  },
  addMoreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  addMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderWidth: 1,
    minHeight: 42,
  },
  addMoreText: {
    fontSize: 13,
  },
  modalOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 100,
  },
  modalSafeArea: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalBody: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
    gap: 16,
  },
  modalImage: {
    width: '100%',
    height: '75%',
  },
  modalCaptionContainer: {
    padding: 14,
    borderWidth: 1,
  },
  modalCaptionText: {
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
  },
});
