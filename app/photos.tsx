import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Image,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import { useTheme } from '@/src/theme';
import { imagePicker, IPickedImage } from '@/src/platform/imagePicker';
import { photoUploadQueue } from '@/src/features/photos/photoUploadQueue';
import { photoUploadRepository } from '@/src/features/photos/photoUploadRepository';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { canAddPhoto } from '@/src/config/plans';
import { useAuthStore } from '@/src/features/auth';
import { isMemoryDateLocked } from '@/src/utils/dateLimits';

export default function PhotosScreen() {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const { user } = useAuthStore();

  const selectedDate = params.date || format(new Date(), 'yyyy-MM-dd');
  const isLocked = isMemoryDateLocked(selectedDate);
  const [pickedImage, setPickedImage] = useState<IPickedImage | null>(null);
  const [caption, setCaption] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [quotaMessage, setQuotaMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Check quota on mount
  useEffect(() => {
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
      const ownerId = user?.id || 'offline_user';

      // 1. Ensure Memory exists for date
      let memory = await localMemoryRepository.getMemoryByDate(selectedDate);
      if (!memory) {
        const memId = `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const now = new Date().toISOString();
        memory = {
          id: memId,
          owner_id: ownerId,
          date: selectedDate,
          title: null,
          mood: null,
          is_highlight: false,
          sync_status: 'pending_insert',
          created_at: now,
          updated_at: now,
        };
        await localMemoryRepository.saveMemory(memory);
        await syncQueueRepository.enqueue({
          entity_type: 'memory',
          entity_id: memId,
          operation: 'insert',
          payload: JSON.stringify(memory),
        });
      }

      // 2. Queue photo upload
      const result = await photoUploadQueue.queuePhoto({
        ownerId,
        memoryId: memory.id,
        uri: pickedImage.uri,
        caption: caption.trim() || null,
        plan: 'free',
      });

      if (!result.success) {
        setErrorMessage(result.error || 'Failed to queue photo');
        setIsSaving(false);
        return;
      }

      // 3. Navigate to Day page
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
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      {/* Top Header */}
      <View
        style={[styles.header, { borderBottomColor: theme.colors.outline }]}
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
              { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
            ]}
          >
            Add Photo
          </Text>
          <Text
            style={[
              styles.headerDate,
              { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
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
        {/* Storage Quota Warning Banner (T5.3) */}
        {quotaMessage && (
          <View
            style={[
              styles.quotaBanner,
              {
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <Ionicons
              name="cloud-outline"
              size={20}
              color={theme.colors.onSurface}
              style={styles.quotaIcon}
            />
            <Text
              style={[
                styles.quotaText,
                { color: theme.colors.onSurface, fontFamily: 'Inter_500Medium' },
              ]}
            >
              {quotaMessage}
            </Text>
          </View>
        )}

        {/* Locked Banner */}
        {isLocked && (
          <View
            style={[
              styles.lockedBanner,
              {
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <Ionicons name="lock-closed" size={18} color={theme.colors.onSurfaceMuted} />
            <Text
              style={[
                styles.lockedText,
                { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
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
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <Text
              style={[
                styles.errorText,
                { color: theme.colors.onPrimary, fontFamily: 'Inter_500Medium' },
              ]}
            >
              {errorMessage}
            </Text>
          </View>
        )}

        {/* Pick or Preview Photo */}
        {!pickedImage ? (
          <View style={styles.pickerSection}>
            <Text
              style={[
                styles.sectionInstruction,
                {
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: 'Inter_400Regular',
                },
              ]}
            >
              Capture a moment from today or choose one from your library.
            </Text>

            <View style={styles.actionGrid}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Take Photo with Camera"
                disabled={Boolean(quotaMessage) || isLocked}
                style={({ pressed }) => [
                  styles.pickCard,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.lg,
                    opacity: quotaMessage || isLocked ? 0.4 : pressed ? 0.75 : 1,
                  },
                ]}
                onPress={handleLaunchCamera}
              >
                <View
                  style={[
                    styles.pickIconWrapper,
                    {
                      backgroundColor: theme.colors.primary,
                      borderRadius: theme.radii.full,
                    },
                  ]}
                >
                  <Ionicons
                    name="camera"
                    size={28}
                    color={theme.colors.onPrimary}
                  />
                </View>
                <Text
                  style={[
                    styles.pickTitle,
                    {
                      color: theme.colors.onSurface,
                      fontFamily: 'Inter_600SemiBold',
                    },
                  ]}
                >
                  Take Photo
                </Text>
                <Text
                  style={[
                    styles.pickSubtitle,
                    {
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: 'Inter_400Regular',
                    },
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
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.lg,
                    opacity: quotaMessage || isLocked ? 0.4 : pressed ? 0.75 : 1,
                  },
                ]}
                onPress={handleLaunchLibrary}
              >
                <View
                  style={[
                    styles.pickIconWrapper,
                    {
                      backgroundColor: theme.colors.primary,
                      borderRadius: theme.radii.full,
                    },
                  ]}
                >
                  <Ionicons
                    name="images"
                    size={28}
                    color={theme.colors.onPrimary}
                  />
                </View>
                <Text
                  style={[
                    styles.pickTitle,
                    {
                      color: theme.colors.onSurface,
                      fontFamily: 'Inter_600SemiBold',
                    },
                  ]}
                >
                  Choose from Library
                </Text>
                <Text
                  style={[
                    styles.pickSubtitle,
                    {
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: 'Inter_400Regular',
                    },
                  ]}
                >
                  Select from your photos
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.previewSection}>
            <View
              style={[
                styles.imageContainer,
                {
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.lg,
                },
              ]}
            >
              <Image
                source={{ uri: pickedImage.uri }}
                style={[
                  styles.previewImage,
                  { borderRadius: theme.radii.lg },
                ]}
                resizeMode="cover"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove photo"
                style={({ pressed }) => [
                  styles.removeBadge,
                  {
                    backgroundColor: theme.colors.surface,
                    borderRadius: theme.radii.full,
                    opacity: pressed ? 0.7 : 1,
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
            </View>

            {/* Caption Input */}
            <View style={styles.captionContainer}>
              <Text
                style={[
                  styles.captionLabel,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: 'Inter_500Medium',
                  },
                ]}
              >
                Caption (optional)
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
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.md,
                    color: theme.colors.onSurface,
                    fontFamily: 'Inter_400Regular',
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
                {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.full,
                  opacity: isSaving || quotaMessage ? 0.6 : pressed ? 0.85 : 1,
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
                    {
                      color: theme.colors.onPrimary,
                      fontFamily: 'Inter_600SemiBold',
                    },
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
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
  },
  headerDate: {
    fontSize: 12,
    marginTop: 2,
  },
  scrollContent: {
    padding: 20,
  },
  quotaBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    marginBottom: 20,
  },
  quotaIcon: {
    marginRight: 10,
  },
  quotaText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    marginBottom: 20,
    gap: 10,
  },
  lockedText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  errorBanner: {
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 14,
  },
  pickerSection: {
    marginTop: 10,
  },
  sectionInstruction: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
    paddingHorizontal: 16,
  },
  actionGrid: {
    gap: 16,
  },
  pickCard: {
    alignItems: 'center',
    padding: 24,
    borderWidth: 1,
  },
  pickIconWrapper: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  pickTitle: {
    fontSize: 17,
    marginBottom: 4,
  },
  pickSubtitle: {
    fontSize: 13,
  },
  previewSection: {
    gap: 20,
  },
  imageContainer: {
    position: 'relative',
    width: '100%',
    aspectRatio: 4 / 3,
    borderWidth: 1,
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  removeBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  captionContainer: {
    gap: 8,
  },
  captionLabel: {
    fontSize: 13,
  },
  captionInput: {
    borderWidth: 1,
    padding: 14,
    fontSize: 15,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  saveButton: {
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  saveButtonText: {
    fontSize: 16,
  },
});
