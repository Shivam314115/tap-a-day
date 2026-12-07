import React, { useState } from 'react';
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
  PaperSurface,
  VideoMemoryCard,
} from '@/src/components';
import { imagePicker, IPickedImage } from '@/src/platform/imagePicker';
import { photoUploadQueue } from '@/src/features/photos/photoUploadQueue';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { crypto } from '@/src/platform/crypto';
import { useAuthStore } from '@/src/features/auth';
import { isMemoryDateLocked } from '@/src/utils/dateLimits';

export default function VideoScreen() {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const { user } = useAuthStore();

  const selectedDate = params.date || format(new Date(), 'yyyy-MM-dd');
  const isLocked = isMemoryDateLocked(selectedDate);
  const [pickedVideo, setPickedVideo] = useState<IPickedImage | null>(null);
  const [origin, setOrigin] = useState<'camera' | 'gallery'>('camera');
  const [caption, setCaption] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRecordVideo = async () => {
    if (isLocked) {
      setErrorMessage('Memories older than 30 days cannot be edited.');
      return;
    }
    setErrorMessage(null);
    try {
      const granted = await imagePicker.requestCameraPermissionsAsync();
      if (!granted) {
        setErrorMessage('Camera permission is required to record video.');
        return;
      }
      const result = await imagePicker.launchVideoCameraAsync({ maxDurationSec: 120 });
      if (result) {
        setOrigin('camera');
        setPickedVideo(result);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to launch video camera');
    }
  };

  const handlePickFromGallery = async () => {
    if (isLocked) {
      setErrorMessage('Memories older than 30 days cannot be edited.');
      return;
    }
    setErrorMessage(null);
    try {
      const granted = await imagePicker.requestMediaLibraryPermissionsAsync();
      if (!granted) {
        setErrorMessage('Gallery permission is required to attach a video.');
        return;
      }
      const result = await imagePicker.launchVideoLibraryAsync();
      if (result) {
        setOrigin('gallery');
        setPickedVideo(result);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to open video library');
    }
  };

  const handleSave = async () => {
    if (isLocked) {
      setErrorMessage('Memories older than 30 days cannot be edited.');
      return;
    }
    if (!pickedVideo || isSaving) return;

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const ownerId = user?.id || 'local_user';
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
          sync_status: 'synced',
          created_at: now,
          updated_at: now,
        };
        await localMemoryRepository.saveMemory(memory);
      }

      const result = await photoUploadQueue.queueVideo({
        ownerId,
        memoryId: memory.id,
        uri: pickedVideo.uri,
        durationSec: pickedVideo.durationSec ?? null,
        caption: caption.trim() || null,
        origin,
        assetId: pickedVideo.assetId ?? null,
        fileSize: pickedVideo.fileSize,
        mimeType: pickedVideo.mimeType,
      });

      if (!result.success) {
        setErrorMessage(result.error || 'Failed to save video');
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
            style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.6 : 1 }]}
            onPress={() => router.back()}
          >
            <Ionicons name="close" size={24} color={theme.colors.onSurface} />
          </Pressable>

          <View style={styles.headerTitleContainer}>
            <Text
              style={[
                styles.headerTitle,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.handwrittenNeat },
              ]}
            >
              Add Video
            </Text>
            <Text
              numberOfLines={1}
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

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {isLocked && (
            <PaperSurface style={styles.bannerSurface}>
              <View style={styles.bannerRow}>
                <Ionicons name="lock-closed" size={16} color={theme.colors.onSurfaceMuted} />
                <Text
                  style={[
                    styles.bannerText,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  Memories older than 30 days are locked and read-only.
                </Text>
              </View>
            </PaperSurface>
          )}

          {errorMessage && (
            <PaperSurface
              style={[styles.bannerSurface, { borderColor: theme.colors.danger }]}
            >
              <Text
                style={[
                  styles.bannerText,
                  { color: theme.colors.danger, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                {errorMessage}
              </Text>
            </PaperSurface>
          )}

          {!pickedVideo ? (
            <PaperSurface shadowLevel="paper" style={styles.pickerCard}>
              <Text
                style={[
                  styles.pickerHeading,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.handwrittenNeat },
                ]}
              >
                Capture or Attach a Video
              </Text>
              <Text
                style={[
                  styles.pickerSubtext,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                Recorded clips are saved in your private Tap a Day folder. Videos attached from your gallery are linked without duplicating them.
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Record Video with Camera"
                disabled={isLocked}
                onPress={handleRecordVideo}
                style={({ pressed }) => [
                  styles.optionButton,
                  theme.shadows.paper,
                  {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.inkOutline,
                    borderRadius: theme.radii.sm,
                    opacity: isLocked ? 0.5 : pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Ionicons name="videocam" size={20} color={theme.colors.onPrimary} />
                <Text
                  style={[
                    styles.optionText,
                    { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Record Video
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose Video from Gallery"
                disabled={isLocked}
                onPress={handlePickFromGallery}
                style={({ pressed }) => [
                  styles.optionButton,
                  {
                    backgroundColor: theme.colors.background,
                    borderColor: theme.colors.inkOutline,
                    borderRadius: theme.radii.sm,
                    opacity: isLocked ? 0.5 : pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Ionicons name="folder-open-outline" size={20} color={theme.colors.onSurface} />
                <Text
                  style={[
                    styles.optionText,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Choose Video from Gallery
                </Text>
              </Pressable>
            </PaperSurface>
          ) : (
            <View style={styles.previewSection}>
              <VideoMemoryCard
                uri={pickedVideo.uri}
                durationSec={pickedVideo.durationSec}
                mediaSource={origin === 'gallery' ? 'external_gallery' : 'app_folder'}
              />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose a different video"
                onPress={() => setPickedVideo(null)}
                style={styles.changeButton}
              >
                <Text
                  style={[
                    styles.changeText,
                    { color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Choose another video
                </Text>
              </Pressable>

              <PaperSurface style={styles.captionCard}>
                <Text
                  style={[
                    styles.captionLabel,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  CAPTION
                </Text>
                <TextInput
                  style={[
                    styles.captionInput,
                    {
                      color: journalFont.inkColor,
                      fontFamily: journalFont.fontFamily,
                    },
                  ]}
                  placeholder="What happened in this clip?"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  value={caption}
                  onChangeText={setCaption}
                  multiline
                  maxLength={280}
                />
              </PaperSurface>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save Video"
                onPress={handleSave}
                disabled={isSaving}
                style={({ pressed }) => [
                  styles.saveButton,
                  theme.shadows.paper,
                  {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.inkOutline,
                    borderRadius: theme.radii.sm,
                    opacity: isSaving || pressed ? 0.8 : 1,
                  },
                ]}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color={theme.colors.onPrimary} />
                ) : (
                  <Text
                    style={[
                      styles.saveButtonText,
                      { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    Save Video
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
  },
  headerTitle: {
    fontSize: 22,
    lineHeight: 28,
  },
  headerDate: {
    fontSize: 12,
  },
  scrollContent: {
    padding: 20,
    gap: 16,
  },
  bannerSurface: {
    padding: 12,
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bannerText: {
    fontSize: 13,
    flex: 1,
  },
  pickerCard: {
    padding: 20,
    gap: 14,
  },
  pickerHeading: {
    fontSize: 24,
    lineHeight: 30,
  },
  pickerSubtext: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 6,
  },
  optionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderWidth: 1,
    minHeight: 50,
  },
  optionText: {
    fontSize: 15,
  },
  previewSection: {
    gap: 14,
  },
  changeButton: {
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  changeText: {
    fontSize: 14,
  },
  captionCard: {
    padding: 14,
    gap: 6,
  },
  captionLabel: {
    fontSize: 11,
    letterSpacing: 1,
  },
  captionInput: {
    fontSize: 18,
    lineHeight: 26,
    minHeight: 68,
    textAlignVertical: 'top',
  },
  saveButton: {
    paddingVertical: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
  },
  saveButtonText: {
    fontSize: 15,
  },
});
