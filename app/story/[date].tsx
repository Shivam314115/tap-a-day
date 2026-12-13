import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import {
  useTheme,
  useJournalFont,
  MoodType,
  NOTEBOOK_LINE_HEIGHT,
} from '@/src/theme';
import {
  MoodBadge,
  MapPreview,
  VoiceNoteCard,
  VideoMemoryCard,
  NotebookBackground,
  PolaroidCard,
  HandDrawnHighlight,
  PaperDivider,
  PhotoViewerModal,
} from '@/src/components';
import {
  AnimatedDoodleCharacter,
  AnimatedNotebookEntrance,
  AnimatedPencilLoader,
} from '@/src/animation';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import {
  isLocalMediaUri,
  isRemoteHttpUrl,
  resolveMediaDisplayUri,
} from '@/src/features/media/resolveMediaUri';
import { isCloudSyncEnabled } from '@/src/features/sync/cloudSyncConfig';
import { createMediaSignedUrl } from '@/src/lib/storage';
import { isFeatureEnabled } from '@/src/config/features';
import { capsulesRepository, LocalCapsule } from '@/src/features/retention/capsulesRepository';

export default function MemoryStoryScreen() {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const dateStr = params.date || format(new Date(), 'yyyy-MM-dd');

  const [memory, setMemory] = useState<LocalMemory | null>(null);
  const [items, setItems] = useState<LocalMemoryItem[]>([]);
  const [sealedCapsule, setSealedCapsule] = useState<LocalCapsule | null>(null);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const timeCapsulesEnabled = isFeatureEnabled('timeCapsules');
  const [selectedPhoto, setSelectedPhoto] = useState<{
    uri: string;
    caption: string | null;
  } | null>(null);

  const formattedDate = useMemo(() => {
    try {
      return format(parseISO(dateStr), 'EEEE, MMMM d, yyyy');
    } catch {
      return dateStr;
    }
  }, [dateStr]);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      async function loadStory() {
        try {
          const mem = await localMemoryRepository.getMemoryByDate(dateStr);
          if (!isMounted) return;
          setMemory(mem);

          if (mem) {
            if (
              timeCapsulesEnabled &&
              typeof capsulesRepository.unlockDueCapsules === 'function'
            ) {
              await capsulesRepository.unlockDueCapsules().catch(() => {});
              const sealState = await capsulesRepository
                .isMemorySealed(mem.id)
                .catch(() => ({ sealed: false, capsule: null }));
              if (!isMounted) return;
              if (sealState.sealed && sealState.capsule) {
                setSealedCapsule(sealState.capsule);
                setItems([]);
                return;
              }
            }
            setSealedCapsule(null);

            const loadedItems = await localMemoryRepository.getItemsByMemoryId(mem.id);
            if (!isMounted) return;
            setItems(loadedItems);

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
                const urlMap: Record<string, string> = {};
                await Promise.all(
                  remoteMediaItems.map(async (item) => {
                    if (item.media_path) {
                      const { signedUrl } = await createMediaSignedUrl(item.media_path);
                      if (signedUrl && isMounted) {
                        urlMap[item.id] = signedUrl;
                      }
                    }
                  }),
                );
                if (isMounted) {
                  setSignedUrls(urlMap);
                }
              }
            }
          } else {
            setItems([]);
          }
        } catch {
          // Gracefully handle error
        } finally {
          if (isMounted) {
            setIsLoading(false);
          }
        }
      }

      void loadStory();
      return () => {
        isMounted = false;
      };
    }, [dateStr, timeCapsulesEnabled]),
  );

  const textItems = useMemo(() => {
    return items.filter((item) => item.item_type === 'text' && item.text_content);
  }, [items]);

  const photoItems = useMemo(() => {
    return items.filter((item) => item.item_type === 'photo');
  }, [items]);

  const videoItems = useMemo(() => {
    return items.filter((item) => item.item_type === 'video');
  }, [items]);

  const voiceItems = useMemo(() => {
    return items.filter((item) => item.item_type === 'voice');
  }, [items]);

  const effectivePlaceName = memory?.place_name;
  const effectiveLatitude = memory?.latitude ?? undefined;
  const effectiveLongitude = memory?.longitude ?? undefined;

  const handleShare = async () => {
    try {
      const parts: string[] = [];
      parts.push(`Memory for ${formattedDate}`);
      if (memory?.title) {
        parts.push(`"${memory.title}"`);
      }
      if (memory?.mood) {
        parts.push(`Feeling: ${memory.mood}`);
      }
      if (effectivePlaceName) {
        parts.push(`Location: ${effectivePlaceName}`);
      }
      for (const t of textItems) {
        if (t.text_content) {
          parts.push(`\n${t.text_content}`);
        }
      }
      parts.push('\nShared via Tap-a-Day');

      await Share.share({
        message: parts.join('\n'),
      });
    } catch {
      // Ignore share cancellation
    }
  };

  const handleEdit = () => {
    router.push({
      pathname: '/day/[date]',
      params: { date: dateStr },
    });
  };

  const hasAnyContent = Boolean(memory || items.length > 0);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      {/* Header */}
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
            onPress={() => router.back()}
            style={styles.headerButton}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.onSurface} />
          </Pressable>

          <Text
            style={[
              styles.headerTitle,
              {
                color: theme.colors.onSurface,
                fontFamily: theme.fonts.uiBold,
              },
            ]}
          >
            Memory Story
          </Text>

          <View style={styles.headerRightActions}>
            {hasAnyContent && (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Share story"
                  onPress={handleShare}
                  style={styles.headerButton}
                >
                  <Ionicons
                    name="share-outline"
                    size={21}
                    color={theme.colors.primary}
                  />
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Edit memory"
                  onPress={handleEdit}
                  style={styles.headerButton}
                >
                  <Ionicons
                    name="create-outline"
                    size={21}
                    color={theme.colors.onSurface}
                  />
                </Pressable>
              </>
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
          {isLoading ? (
            <View style={styles.loadingContainer}>
              <AnimatedPencilLoader color={theme.colors.primary} label="Reading story..." />
            </View>
          ) : sealedCapsule ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="lock-closed" size={44} color={theme.colors.primary} />
              <Text
                style={[
                  styles.emptyTitle,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                ]}
              >
                Time Capsule Sealed
              </Text>
              <Text
                style={[
                  styles.emptySubtitle,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                Unlocks on {sealedCapsule.unlock_date}. Sealed stories stay hidden until their unlock date (app-level lock).
              </Text>
            </View>
          ) : !hasAnyContent ? (
            <View style={styles.emptyContainer}>
              <AnimatedDoodleCharacter>
                <Ionicons
                  name="book-outline"
                  size={46}
                  color={theme.colors.notebook.violet}
                />
              </AnimatedDoodleCharacter>
              <Text
                style={[
                  styles.emptyTitle,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                ]}
              >
                No Memory Story Yet
              </Text>
              <Text
                style={[
                  styles.emptySubtitle,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                Record your thoughts, photos, or voice notes for this day to weave your story.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Capture Memory"
                onPress={() =>
                  router.push({
                    pathname: '/write' as any,
                    params: { date: dateStr },
                  })
                }
                style={({ pressed }) => [
                  styles.captureButton,
                  theme.shadows.paper,
                  {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.inkOutline,
                    borderRadius: theme.radii.sm,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="add"
                  size={20}
                  color={theme.colors.onPrimary}
                  style={styles.captureIcon}
                />
                <Text
                  style={[
                    styles.captureButtonText,
                    { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Capture Memory
                </Text>
              </Pressable>
            </View>
          ) : (
            <AnimatedNotebookEntrance translateY={10}>
              <View style={styles.storyContent}>
                {/* Editorial Date Header */}
                <View style={styles.dateHeader}>
                  <Text
                    style={[
                      styles.editorialDate,
                      {
                        color: theme.colors.primary,
                        fontFamily: theme.fonts.uiSemiBold,
                      },
                    ]}
                  >
                    {formattedDate}
                  </Text>

                  <View style={styles.badgesRow}>
                    {memory?.mood && (
                      <MoodBadge mood={memory.mood as MoodType} size="md" />
                    )}

                    {memory?.is_highlight && <HandDrawnHighlight size="md" />}
                  </View>
                </View>

                {/* Story Title in user-chosen handwritten typography */}
                {memory?.title && (
                  <Text
                    style={[
                      styles.storyTitle,
                      {
                        color: journalFont.inkColor,
                        fontFamily: journalFont.fontFamily,
                        includeFontPadding: false,
                      },
                    ]}
                  >
                    {memory.title}
                  </Text>
                )}

              {/* Place Indicator */}
              {effectivePlaceName && (
                <View style={styles.placeRow}>
                  <Ionicons
                    name="location-outline"
                    size={16}
                    color={theme.colors.primary}
                  />
                  <Text
                    style={[
                      styles.placeName,
                      {
                        color: theme.colors.primary,
                        fontFamily: theme.fonts.uiMedium,
                      },
                    ]}
                  >
                    {effectivePlaceName}
                  </Text>
                </View>
              )}

              {/* Photos Gallery as Scrapbook Polaroid Prints */}
              {photoItems.length > 0 && (
                <View style={styles.photosSection}>
                  {photoItems.map((item, idx) => {
                    const imageSourceUri = resolveMediaDisplayUri({
                      mediaPath: item.media_path,
                      signedUrl: signedUrls[item.id],
                    });
                    const thumbSourceUri =
                      resolveMediaDisplayUri({
                        mediaPath: item.thumbnail_path ?? item.media_path,
                        signedUrl: signedUrls[item.id],
                      }) ?? imageSourceUri;

                    return (
                      <PolaroidCard
                        key={item.id}
                        imageUri={thumbSourceUri}
                        caption={item.text_content}
                        dateLabel={formattedDate}
                        aspectRatio={16 / 10}
                        tiltDeg={idx % 2 === 0 ? -0.6 : 0.6}
                        accessibilityLabel={
                          item.text_content || 'View Photo in Full Screen'
                        }
                        onPress={() => {
                          if (imageSourceUri) {
                            setSelectedPhoto({
                              uri: imageSourceUri,
                              caption: item.text_content,
                            });
                          }
                        }}
                        placeholder={
                          <View style={styles.placeholderBox}>
                            <Ionicons
                              name="image-outline"
                              size={42}
                              color={theme.colors.onSurfaceMuted}
                            />
                          </View>
                        }
                      />
                    );
                  })}
                </View>
              )}

              {/* Continuous Diary Prose directly on the Ruled Paper */}
              {textItems.length > 0 && (
                <View style={styles.textSection}>
                  {textItems.map((item) => (
                    <Text
                      key={item.id}
                      style={[
                        styles.storyBodyText,
                        {
                          color: journalFont.inkColor,
                          fontFamily: journalFont.fontFamily,
                          fontSize: journalFont.fontSize,
                          lineHeight: NOTEBOOK_LINE_HEIGHT,
                          letterSpacing: journalFont.penTip.letterSpacing,
                          includeFontPadding: false,
                        },
                      ]}
                      maxFontSizeMultiplier={2.0}
                    >
                      {item.text_content}
                    </Text>
                  ))}
                </View>
              )}

              {/* Videos Gallery */}
              {videoItems.length > 0 && (
                <View style={styles.photosSection}>
                  {videoItems.map((item) => {
                    const videoSourceUri = resolveMediaDisplayUri({
                      mediaPath: item.media_path,
                      signedUrl: signedUrls[item.id],
                    });
                    return (
                      <VideoMemoryCard
                        key={item.id}
                        uri={videoSourceUri}
                        durationSec={item.duration_sec}
                        caption={item.text_content}
                        mediaSource={item.media_source}
                      />
                    );
                  })}
                </View>
              )}

              {/* Voice Notes */}
              {voiceItems.length > 0 && (
                <View style={styles.voiceSection}>
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    Voice Notes
                  </Text>
                  {voiceItems.map((item) => {
                    const audioUri = resolveMediaDisplayUri({
                      mediaPath: item.media_path,
                      signedUrl: signedUrls[item.id],
                    });

                    return (
                      <VoiceNoteCard
                        key={item.id}
                        uri={audioUri || ''}
                        durationSec={item.duration_sec || 15}
                        caption={item.text_content}
                        uploadStatus="synced"
                      />
                    );
                  })}
                </View>
              )}

              {/* Map Preview */}
              {effectivePlaceName && (
                <View style={styles.mapSection}>
                  <MapPreview
                    placeName={effectivePlaceName}
                    latitude={effectiveLatitude}
                    longitude={effectiveLongitude}
                  />
                </View>
              )}

              {/* Story Footer */}
              <View style={styles.storyFooter}>
                <PaperDivider ornamental />
                <Text
                  style={[
                    styles.footerText,
                    {
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: theme.fonts.uiMedium,
                    },
                  ]}
                >
                  Recorded on {formattedDate}
                </Text>
              </View>
              </View>
            </AnimatedNotebookEntrance>
          )}
            </View>
          </NotebookBackground>
        </ScrollView>

        {/* Full-Screen Photo Modal */}
        <PhotoViewerModal
          visible={Boolean(selectedPhoto)}
          uri={selectedPhoto?.uri ?? null}
          caption={selectedPhoto?.caption}
          closeAccessibilityLabel="Close photo view"
          onClose={() => setSelectedPhoto(null)}
        />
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
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  headerButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 22,
    lineHeight: 28,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  scrollView: {
    flex: 1,
  },
  scrollFill: {
    flexGrow: 1,
  },
  scrollContent: {
    paddingLeft: 46, // Past pink margin line
    paddingRight: 20,
    paddingTop: 18,
    paddingBottom: 54,
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    paddingVertical: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  emptyTitle: {
    fontSize: 24,
    lineHeight: 30,
    marginTop: 6,
  },
  emptySubtitle: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 14,
  },
  captureButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderWidth: 1,
    minHeight: 48,
    marginTop: 8,
  },
  captureIcon: {
    marginRight: 6,
  },
  captureButtonText: {
    fontSize: 15,
  },
  storyContent: {
    gap: 18,
  },
  dateHeader: {
    gap: 10,
  },
  editorialDate: {
    fontSize: 18,
    lineHeight: 24,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  storyTitle: {
    fontSize: 32,
    lineHeight: 40,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  placeName: {
    fontSize: 14,
  },
  photosSection: {
    gap: 18,
  },
  placeholderBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textSection: {
    gap: 16,
    paddingVertical: 4,
  },
  storyBodyText: {
    // Font and 28dp lineHeight set inline from active journalFont
  },
  voiceSection: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 12,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  mapSection: {
    marginTop: 4,
  },
  storyFooter: {
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
  },
  footerText: {
    fontSize: 15,
  },
  modalOverlay: {
    flex: 1,
  },
  modalSafeArea: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalCloseButton: {
    padding: 8,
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
  modalCaptionBox: {
    padding: 14,
    borderWidth: 1,
  },
  modalCaptionText: {
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
  },
});
