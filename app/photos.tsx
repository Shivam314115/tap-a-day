import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import { useTheme, useJournalFont } from '@/src/theme';
import {
  NotebookBackground,
  PolaroidCard,
  PaperSurface,
} from '@/src/components';
import { imagePicker, IPickedImage } from '@/src/platform/imagePicker';
import { photoUploadQueue } from '@/src/features/photos/photoUploadQueue';
import { photoUploadRepository } from '@/src/features/photos/photoUploadRepository';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { generateAutoPhotoCaption } from '@/src/features/ocr/imageContextGenerator';
import { isCloudSyncEnabled } from '@/src/features/sync/cloudSyncConfig';
import { canAddPhoto } from '@/src/config/plans';
import { crypto } from '@/src/platform/crypto';
import { useAuthStore } from '@/src/features/auth';
import { useSoftArchiveLock } from '@/src/utils/dateLimits';

export default function PhotosScreen() {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const { user } = useAuthStore();

  const selectedDate = params.date || format(new Date(), 'yyyy-MM-dd');
  const { isLocked } = useSoftArchiveLock(selectedDate);
  const [pickedImage, setPickedImage] = useState<IPickedImage | null>(null);
  const [origin, setOrigin] = useState<'camera' | 'gallery'>('camera');
  const [caption, setCaption] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [quotaMessage, setQuotaMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isCloudSyncEnabled()) {
      return;
    }

    let isMounted = true;
    async function checkQuota() {
      try {
        const usedBytes = await photoUploadRepository.getTotalStorageUsed();
        const quotaCheck = canAddPhoto('free', usedBytes, 180 * 1024);
        if (isMounted) {
          if (!quotaCheck.allowed && quotaCheck.gentleMessage) {
            setQuotaMessage(quotaCheck.gentleMessage);
          } else {
            setQuotaMessage(null);
          }
        }
      } catch {
        // Graceful fallback
      }
    }
    void checkQuota();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleLaunchCamera = async () => {
    if (isLocked) {
      setErrorMessage('Memories older than 30 days cannot be edited.');
      return;
    }
    setErrorMessage(null);
    try {
      const result = await imagePicker.launchCameraAsync();
      if (result) {
        setOrigin('camera');
        setPickedImage(result);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to open camera');
    }
  };

  const handleLaunchLibrary = async () => {
    if (isLocked) {
      setErrorMessage('Memories older than 30 days cannot be edited.');
      return;
    }
    setErrorMessage(null);
    try {
      const result = await imagePicker.launchImageLibraryAsync();
      if (result) {
        setOrigin('gallery');
        setPickedImage(result);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to open gallery');
    }
  };

  const handleSave = async () => {
    if (isLocked) {
      setErrorMessage('Memories older than 30 days cannot be edited.');
      return;
    }
    if (!pickedImage || isSaving) return;

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const ownerId = user?.id || 'local_user';
      const cloudEnabled = isCloudSyncEnabled();

      let memory = await localMemoryRepository.getMemoryByDate(selectedDate);
      if (!memory) {
        const memId = crypto.generateUUID();
        const now = new Date().toISOString();
        memory = {
          id: memId,
          owner_id: ownerId,
          date: selectedDate,
          title: null,
          mood: null,
          is_highlight: false,
          sync_status: cloudEnabled ? 'pending_insert' : 'synced',
          created_at: now,
          updated_at: now,
        };
        await localMemoryRepository.saveMemory(memory);
        if (cloudEnabled) {
          await syncQueueRepository.enqueue({
            entity_type: 'memory',
            entity_id: memId,
            operation: 'insert',
            payload: JSON.stringify(memory),
          });
        }
      }

      const finalCaption =
        caption.trim() ||
        generateAutoPhotoCaption({
          title: memory.title,
          mood: memory.mood,
          placeName: memory.place_name,
          date: selectedDate,
        });

      const result = await photoUploadQueue.queuePhoto({
        ownerId,
        memoryId: memory.id,
        uri: pickedImage.uri,
        caption: finalCaption,
        plan: 'free',
        origin,
        assetId: pickedImage.assetId ?? null,
        fileSize: pickedImage.fileSize,
        mimeType: pickedImage.mimeType,
      });

      if (!result.success) {
        setErrorMessage(result.error || 'Failed to queue photo');
        setIsSaving(false);
        return;
      }

      router.replace({
        pathname: '/day/[date]' as any,
        params: { date: selectedDate },
      });
    } catch (err: any) {
      setErrorMessage(err?.message || 'An unexpected error occurred');
      setIsSaving(false);
    }
  };

  const formattedDate = format(parseISO(selectedDate), 'EEEE, MMMM d, yyyy');

  return (
    <NotebookBackground variant="subtlePaper">
      <SafeAreaView style={styles.safeArea}>
        {/* Top Header */}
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
            accessibilityLabel="Back"
            style={({ pressed }) => [
              styles.iconButton,
              { opacity: pressed ? 0.6 : 1 },
            ]}
            onPress={() => router.back()}
          >
            <Ionicons name="close" size={24} color={theme.colors.onSurface} />
          </Pressable>

          <View style={styles.headerTitleContainer}>
            <Text
              style={[
                styles.headerTitle,
                {
                  color: theme.colors.onSurface,
                  fontFamily: theme.fonts.uiBold,
                },
              ]}
            >
              Add Photo
            </Text>
            <Text
              style={[
                styles.headerDate,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              {formattedDate}
            </Text>
          </View>

          <View style={styles.iconButton} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Storage Quota Warning Banner */}
          {quotaMessage && (
            <PaperSurface
              style={{
                backgroundColor: theme.colors.notebook.highlight,
                borderColor: theme.colors.inkOutline,
                padding: 14,
                marginBottom: 16,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <Ionicons
                name="cloud-outline"
                size={20}
                color={theme.colors.notebook.highlightInk}
                style={styles.quotaIcon}
              />
              <Text
                style={[
                  styles.quotaText,
                  {
                    color: theme.colors.notebook.highlightInk,
                    fontFamily: theme.fonts.uiMedium,
                  },
                ]}
              >
                {quotaMessage}
              </Text>
            </PaperSurface>
          )}

          {/* Locked Banner */}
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
              <Ionicons name="lock-closed" size={18} color={theme.colors.onSurfaceMuted} />
              <Text
                style={[
                  styles.lockedText,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                Memories older than 30 days are locked and cannot be edited.
              </Text>
            </View>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <View
              style={[
                styles.errorBanner,
                {
                  backgroundColor: theme.colors.danger,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Text
                style={[
                  styles.errorText,
                  { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                {errorMessage}
              </Text>
            </View>
          )}

          {/* Pick or Polaroid Preview Photo */}
          {!pickedImage ? (
            <View style={styles.pickerSection}>
              <Text
                style={[
                  styles.sectionInstruction,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: theme.fonts.ui,
                  },
                ]}
              >
                Snap a photograph or pick a keepsake from your library to paste onto today&apos;s page.
              </Text>

              <View style={styles.actionGrid}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Take Photo with Camera"
                  disabled={Boolean(quotaMessage) || isLocked}
                  style={({ pressed }) => [
                    styles.pickCard,
                    theme.shadows.paper,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.sm,
                      opacity: quotaMessage || isLocked ? 0.4 : pressed ? 0.8 : 1,
                    },
                  ]}
                  onPress={handleLaunchCamera}
                >
                  <View
                    style={[
                      styles.pickIconWrapper,
                      {
                        backgroundColor: theme.colors.primary,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.full,
                      },
                    ]}
                  >
                    <Ionicons
                      name="camera-outline"
                      size={24}
                      color={theme.colors.onPrimary}
                    />
                  </View>
                  <Text
                    style={[
                      styles.pickTitle,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    Take Photo
                  </Text>
                  <Text
                    style={[
                      styles.pickSubtitle,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    Use your device camera
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Choose from Library"
                  disabled={Boolean(quotaMessage) || isLocked}
                  style={({ pressed }) => [
                    styles.pickCard,
                    theme.shadows.paper,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.sm,
                      opacity: quotaMessage || isLocked ? 0.4 : pressed ? 0.8 : 1,
                    },
                  ]}
                  onPress={handleLaunchLibrary}
                >
                  <View
                    style={[
                      styles.pickIconWrapper,
                      {
                        backgroundColor: theme.colors.notebook.violet,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.full,
                      },
                    ]}
                  >
                    <Ionicons
                      name="images-outline"
                      size={24}
                      color={theme.colors.onPrimary}
                    />
                  </View>
                  <Text
                    style={[
                      styles.pickTitle,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    Choose from Library
                  </Text>
                  <Text
                    style={[
                      styles.pickSubtitle,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    Select from your photos
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.previewSection}>
              {/* Polaroid Preview Card */}
              <PolaroidCard
                imageUri={pickedImage.uri}
                caption={caption.trim() || null}
                dateLabel={formattedDate}
                aspectRatio={4 / 3}
                overlayTopRight={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remove photo"
                    style={({ pressed }) => [
                      styles.removeBadge,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.full,
                        opacity: pressed ? 0.75 : 0.92,
                      },
                    ]}
                    onPress={() => setPickedImage(null)}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={18}
                      color={theme.colors.danger}
                    />
                  </Pressable>
                }
              />

              {/* Caption Input */}
              <View style={styles.captionContainer}>
                <Text
                  style={[
                    styles.captionLabel,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  CAPTION (OPTIONAL)
                </Text>
                <TextInput
                  value={caption}
                  onChangeText={setCaption}
                  placeholder="What was special about this moment?"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  multiline
                  numberOfLines={3}
                  style={[
                    styles.captionInput,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.sm,
                      color: theme.colors.onSurface,
                      fontFamily: journalFont.fontFamily,
                    },
                  ]}
                />
              </View>

              {/* Save Button */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save Photo"
                disabled={isSaving || Boolean(quotaMessage)}
                style={({ pressed }) => [
                  styles.saveButton,
                  theme.shadows.paper,
                  {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.inkOutline,
                    borderRadius: theme.radii.sm,
                    opacity: isSaving || quotaMessage ? 0.5 : pressed ? 0.85 : 1,
                  },
                ]}
                onPress={handleSave}
              >
                {isSaving ? (
                  <ActivityIndicator color={theme.colors.onPrimary} size="small" />
                ) : (
                  <Text
                    style={[
                      styles.saveButtonText,
                      { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    Save Photo
                  </Text>
                )}
              </Pressable>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </NotebookBackground>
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
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 22,
    lineHeight: 28,
  },
  headerDate: {
    fontSize: 12,
    marginTop: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 48,
  },
  quotaIcon: {
    marginRight: 10,
  },
  quotaText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  lockedText: {
    fontSize: 13,
    flex: 1,
  },
  errorBanner: {
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 13,
    textAlign: 'center',
  },
  pickerSection: {
    gap: 20,
    marginTop: 8,
  },
  sectionInstruction: {
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
    paddingHorizontal: 10,
  },
  actionGrid: {
    gap: 14,
  },
  pickCard: {
    padding: 20,
    borderWidth: 1,
    alignItems: 'center',
    gap: 8,
  },
  pickIconWrapper: {
    width: 52,
    height: 52,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  pickTitle: {
    fontSize: 16,
  },
  pickSubtitle: {
    fontSize: 13,
  },
  previewSection: {
    gap: 18,
    marginTop: 8,
  },
  removeBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 36,
    height: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionContainer: {
    gap: 8,
  },
  captionLabel: {
    fontSize: 11,
    letterSpacing: 0.8,
  },
  captionInput: {
    padding: 14,
    borderWidth: 1,
    fontSize: 17,
    lineHeight: 24,
    minHeight: 84,
    textAlignVertical: 'top',
  },
  saveButton: {
    paddingVertical: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  saveButtonText: {
    fontSize: 16,
  },
});
