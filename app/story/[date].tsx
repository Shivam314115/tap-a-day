import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Share,
  Image,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import { useTheme, MoodType } from '@/src/theme';
import { MoodBadge } from '@/src/components/MoodBadge';
import { MapPreview } from '@/src/components/MapPreview';
import { VoiceNoteCard } from '@/src/components/VoiceNoteCard';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { createMediaSignedUrl } from '@/src/lib/storage';

export default function MemoryStoryScreen() {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const dateStr = params.date || format(new Date(), 'yyyy-MM-dd');

  const [memory, setMemory] = useState<LocalMemory | null>(null);
  const [items, setItems] = useState<LocalMemoryItem[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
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

  useEffect(() => {
    let isMounted = true;
    async function loadStory() {
      try {
        const mem = await localMemoryRepository.getMemoryByDate(dateStr);
        if (!isMounted) return;
        setMemory(mem);

        if (mem) {
          const loadedItems = await localMemoryRepository.getItemsByMemoryId(mem.id);
          if (!isMounted) return;
          setItems(loadedItems);

          // Fetch signed URLs for remote storage items
          const remoteMediaItems = loadedItems.filter(
            (item) =>
              (item.item_type === 'photo' || item.item_type === 'voice') &&
              item.media_path &&
              !item.media_path.startsWith('file://') &&
              !item.media_path.startsWith('http://') &&
              !item.media_path.startsWith('https://'),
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
  }, [dateStr]);

  const textItems = useMemo(() => {
    return items.filter((item) => item.item_type === 'text' && item.text_content);
  }, [items]);

  const photoItems = useMemo(() => {
    return items.filter((item) => item.item_type === 'photo');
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
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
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
          <Ionicons
            name="arrow-back"
            size={24}
            color={theme.colors.onSurface}
          />
        </Pressable>

        <Text
          style={[
            styles.headerTitle,
            { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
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
                  size={22}
                  color={theme.colors.onSurface}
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
                  size={22}
                  color={theme.colors.onSurface}
                />
              </Pressable>
            </>
          )}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
          </View>
        ) : !hasAnyContent ? (
          <View style={styles.emptyContainer}>
            <Ionicons
              name="book-outline"
              size={54}
              color={theme.colors.onSurfaceMuted}
            />
            <Text
              style={[
                styles.emptyTitle,
                { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
              ]}
            >
              No Memory Story Yet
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
                {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.full,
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
                  {
                    color: theme.colors.onPrimary,
                    fontFamily: 'Inter_600SemiBold',
                  },
                ]}
              >
                Capture Memory
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.storyContent}>
            {/* Date Editorial Header */}
            <View style={styles.dateHeader}>
              <Text
                style={[
                  styles.editorialDate,
                  { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
                ]}
              >
                {formattedDate}
              </Text>

              {/* Badges Row (Mood + Highlight) */}
              <View style={styles.badgesRow}>
                {memory?.mood && (
                  <MoodBadge mood={memory.mood as MoodType} size="md" />
                )}

                {memory?.is_highlight && (
                  <View
                    style={[
                      styles.highlightBadge,
                      {
                        backgroundColor: theme.colors.surfaceVariant,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.full,
                      },
                    ]}
                  >
                    <Ionicons
                      name="star"
                      size={14}
                      color={theme.colors.primary}
                      style={styles.highlightIcon}
                    />
                    <Text
                      style={[
                        styles.highlightText,
                        {
                          color: theme.colors.primary,
                          fontFamily: 'Inter_600SemiBold',
                        },
                      ]}
                    >
                      Highlight
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Story Title */}
            {memory?.title && (
              <Text
                style={[
                  styles.storyTitle,
                  { color: theme.colors.onSurface, fontFamily: 'Lora_700Bold' },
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
                  size={18}
                  color={theme.colors.primary}
                />
                <Text
                  style={[
                    styles.placeName,
                    {
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: 'Inter_500Medium',
                    },
                  ]}
                >
                  {effectivePlaceName}
                </Text>
              </View>
            )}

            {/* Hero / Photos Gallery */}
            {photoItems.length > 0 && (
              <View style={styles.photosSection}>
                {photoItems.map((item) => {
                  const imageSourceUri =
                    item.media_path?.startsWith('file://')
                      ? item.media_path
                      : signedUrls[item.id] || item.media_path;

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
                        accessibilityLabel={item.text_content || 'View Photo in Full Screen'}
                        onPress={() => {
                          if (imageSourceUri) {
                            setSelectedPhoto({
                              uri: imageSourceUri,
                              caption: item.text_content,
                            });
                          }
                        }}
                        style={styles.photoTouchable}
                      >
                        {imageSourceUri ? (
                          <Image
                            source={{ uri: imageSourceUri }}
                            style={styles.photoImage}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={styles.placeholderBox}>
                            <Ionicons
                              name="image-outline"
                              size={48}
                              color={theme.colors.onSurfaceMuted}
                            />
                          </View>
                        )}
                      </Pressable>

                      {item.text_content && (
                        <View style={styles.captionContainer}>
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
            )}

            {/* Reading Text Notes in Lora */}
            {textItems.length > 0 && (
              <View style={styles.textSection}>
                {textItems.map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.textArticle,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.lg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.storyBodyText,
                        {
                          color: theme.colors.onSurface,
                          fontFamily: 'Lora_400Regular',
                        },
                      ]}
                      maxFontSizeMultiplier={2.0}
                    >
                      {item.text_content}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* Voice Notes */}
            {voiceItems.length > 0 && (
              <View style={styles.voiceSection}>
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
                  ]}
                >
                  Voice Notes
                </Text>
                {voiceItems.map((item) => {
                  const audioUri =
                    item.media_path?.startsWith('file://')
                      ? item.media_path
                      : signedUrls[item.id] || item.media_path;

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
              <View
                style={[
                  styles.footerDivider,
                  { backgroundColor: theme.colors.outline },
                ]}
              />
              <Text
                style={[
                  styles.footerText,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: 'Inter_400Regular',
                  },
                ]}
              >
                Recorded on {formattedDate}
              </Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Full-Screen Photo Modal */}
      {selectedPhoto && (
        <Modal
          visible={true}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setSelectedPhoto(null)}
        >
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
                  accessibilityLabel="Close photo view"
                  onPress={() => setSelectedPhoto(null)}
                  style={styles.modalCloseButton}
                >
                  <Ionicons
                    name="close"
                    size={28}
                    color={theme.colors.onSurface}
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
                      styles.modalCaptionBox,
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
        </Modal>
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
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 48,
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
    gap: 14,
  },
  emptyTitle: {
    fontSize: 22,
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 20,
  },
  captureButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
    minHeight: 48,
    marginTop: 12,
  },
  captureIcon: {
    marginRight: 6,
  },
  captureButtonText: {
    fontSize: 15,
  },
  storyContent: {
    gap: 20,
  },
  dateHeader: {
    gap: 10,
  },
  editorialDate: {
    fontSize: 22,
    lineHeight: 28,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  highlightBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  highlightIcon: {
    marginRight: 4,
  },
  highlightText: {
    fontSize: 12,
  },
  storyTitle: {
    fontSize: 26,
    lineHeight: 34,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  placeName: {
    fontSize: 15,
  },
  photosSection: {
    gap: 16,
  },
  photoCard: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  photoTouchable: {
    width: '100%',
    aspectRatio: 16 / 10,
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  placeholderBox: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionContainer: {
    padding: 12,
  },
  captionText: {
    fontSize: 13,
    lineHeight: 18,
  },
  textSection: {
    gap: 16,
  },
  textArticle: {
    padding: 20,
    borderWidth: 1,
  },
  storyBodyText: {
    fontSize: 17,
    lineHeight: 28, // 1.6x+ comfortable reading ratio
  },
  voiceSection: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
  },
  mapSection: {
    marginTop: 4,
  },
  storyFooter: {
    alignItems: 'center',
    marginTop: 12,
    gap: 12,
  },
  footerDivider: {
    width: 60,
    height: 2,
    borderRadius: 1,
  },
  footerText: {
    fontSize: 13,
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
    paddingVertical: 10,
  },
  modalCloseButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalImage: {
    width: '100%',
    height: '75%',
  },
  modalCaptionBox: {
    marginTop: 16,
    padding: 12,
    maxWidth: '90%',
  },
  modalCaptionText: {
    fontSize: 14,
    textAlign: 'center',
  },
});
