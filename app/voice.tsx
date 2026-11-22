import React, { useState, useEffect, useRef } from 'react';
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
import { useTheme } from '@/src/theme';
import { WaveformVisualizer, VoiceNoteCard } from '@/src/components';
import { audio, IAudioRecordingStatus } from '@/src/platform/audio';
import { photoUploadQueue } from '@/src/features/photos/photoUploadQueue';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { PLANS } from '@/src/config/plans';
import { useAuthStore } from '@/src/features/auth';
import { isMemoryDateLocked } from '@/src/utils/dateLimits';

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export default function VoiceScreen() {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const { user } = useAuthStore();

  const selectedDate = params.date || format(new Date(), 'yyyy-MM-dd');
  const isLocked = isMemoryDateLocked(selectedDate);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [finalDuration, setFinalDuration] = useState(0);
  const [metering, setMetering] = useState(0.4);
  const [caption, setCaption] = useState('');
  const [limitWarning, setLimitWarning] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const isMountedRef = useRef(true);
  const maxDurationSec = PLANS.free.voiceSeconds; // 180 seconds

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      void audio.stopAsync();
      void audio.cancelRecordingAsync();
    };
  }, []);

  const handleStartRecording = async () => {
    if (isLocked) {
      setErrorMessage('Memories older than 30 days cannot be edited.');
      return;
    }
    setErrorMessage(null);
    setLimitWarning(null);
    try {
      const hasPermission = await audio.requestPermissionsAsync();
      if (!hasPermission) {
        setErrorMessage('Microphone permission is required to record voice notes.');
        return;
      }

      setIsRecording(true);
      setDurationSec(0);

      await audio.startRecordingAsync((status: IAudioRecordingStatus) => {
        if (!isMountedRef.current) return;
        setDurationSec(status.durationSec);
        setMetering(status.metering);

        if (status.limitReached) {
          setLimitWarning(
            `Voice notes on the Free plan are limited to ${Math.round(maxDurationSec / 60)} minutes.`,
          );
          void handleStopRecording();
        }
      }, 'free');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to start recording');
      setIsRecording(false);
    }
  };

  const handleStopRecording = async () => {
    if (!isRecording) return;
    try {
      const result = await audio.stopRecordingAsync();
      setIsRecording(false);
      setRecordedUri(result.uri);
      setFinalDuration(result.durationSec);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to stop recording');
      setIsRecording(false);
    }
  };

  const handleRerecord = async () => {
    await audio.cancelRecordingAsync();
    setRecordedUri(null);
    setDurationSec(0);
    setFinalDuration(0);
    setLimitWarning(null);
    setErrorMessage(null);
  };

  const handleSave = async () => {
    if (isLocked) {
      setErrorMessage('Memories older than 30 days cannot be edited.');
      return;
    }
    if (!recordedUri || isSaving) return;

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

      // 2. Queue voice note upload
      const result = await photoUploadQueue.queueVoiceNote({
        ownerId,
        memoryId: memory.id,
        uri: recordedUri,
        durationSec: finalDuration,
        caption: caption.trim() || null,
        plan: 'free',
      });

      if (!result.success) {
        setErrorMessage(result.error || 'Failed to save voice note');
        setIsSaving(false);
        return;
      }

      // 3. Navigate to Day page
      router.replace({
        pathname: '/day/[date]' as any,
        params: { date: selectedDate },
      });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to save voice note');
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
          accessibilityLabel="Close"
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
            Voice Note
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
        {/* Cap Warning Banner (T6.1) */}
        {limitWarning && (
          <View
            style={[
              styles.warningBanner,
              {
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <Ionicons
              name="time-outline"
              size={20}
              color={theme.colors.onSurface}
              style={styles.bannerIcon}
            />
            <Text
              style={[
                styles.warningText,
                { color: theme.colors.onSurface, fontFamily: 'Inter_500Medium' },
              ]}
            >
              {limitWarning}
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

        {!recordedUri ? (
          /* Live Recording Screen */
          <View style={styles.recordSection}>
            <Text
              style={[
                styles.instructionText,
                {
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: 'Inter_400Regular',
                },
              ]}
            >
              {isRecording
                ? 'Listening... Speak your thoughts freely.'
                : 'Tap the button below to start recording your voice memory.'}
            </Text>

            {/* Live Waveform Visualizer */}
            <View
              style={[
                styles.waveformWrapper,
                {
                  backgroundColor: theme.colors.surfaceVariant,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.lg,
                },
              ]}
            >
              <WaveformVisualizer
                mode="live"
                metering={isRecording ? metering : 0.2}
                height={64}
                barCount={30}
              />
            </View>

            {/* Timer Display */}
            <View style={styles.timerContainer}>
              <Text
                style={[
                  styles.timerText,
                  {
                    color: isRecording ? theme.colors.primary : theme.colors.onSurface,
                    fontFamily: 'Lora_600SemiBold',
                  },
                ]}
              >
                {formatTimer(durationSec)}
              </Text>
              <Text
                style={[
                  styles.limitCapText,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: 'Inter_400Regular',
                  },
                ]}
              >
                Max {formatTimer(maxDurationSec)}
              </Text>
            </View>

            {/* Big Record Button */}
            <View style={styles.recordButtonWrapper}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  isRecording ? 'Stop Recording' : 'Start Recording'
                }
                disabled={isLocked}
                style={({ pressed }) => [
                  styles.recordButton,
                  {
                    backgroundColor: isRecording
                      ? theme.colors.danger
                      : theme.colors.primary,
                    borderRadius: theme.radii.full,
                    opacity: isLocked ? 0.4 : pressed ? 0.85 : 1,
                  },
                ]}
                onPress={isRecording ? handleStopRecording : handleStartRecording}
              >
                <Ionicons
                  name={isRecording ? 'square' : 'mic'}
                  size={36}
                  color={theme.colors.onPrimary}
                />
              </Pressable>
              <Text
                style={[
                  styles.recordButtonLabel,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: 'Inter_500Medium',
                  },
                ]}
              >
                {isRecording ? 'Tap to Stop' : 'Tap to Record'}
              </Text>
            </View>
          </View>
        ) : (
          /* Preview & Save Screen */
          <View style={styles.previewSection}>
            <Text
              style={[
                styles.previewHeading,
                { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
              ]}
            >
              Review Your Voice Note
            </Text>

            {/* Audio Preview Card */}
            <VoiceNoteCard
              uri={recordedUri}
              durationSec={finalDuration}
            />

            {/* Rerecord Button */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Discard and Record Again"
              style={({ pressed }) => [
                styles.rerecordButton,
                {
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.full,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
              onPress={handleRerecord}
            >
              <Ionicons
                name="refresh-outline"
                size={16}
                color={theme.colors.onSurface}
                style={styles.buttonIcon}
              />
              <Text
                style={[
                  styles.rerecordText,
                  {
                    color: theme.colors.onSurface,
                    fontFamily: 'Inter_500Medium',
                  },
                ]}
              >
                Rerecord
              </Text>
            </Pressable>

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
                placeholder="What did you talk about?"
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
              accessibilityLabel="Save Voice Note"
              disabled={isSaving}
              style={({ pressed }) => [
                styles.saveButton,
                {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.full,
                  opacity: isSaving ? 0.6 : pressed ? 0.85 : 1,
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
                  Save Voice Note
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
    paddingBottom: 40,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    marginBottom: 20,
  },
  bannerIcon: {
    marginRight: 10,
  },
  warningText: {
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
  recordSection: {
    alignItems: 'center',
    gap: 24,
    marginTop: 10,
  },
  instructionText: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 16,
  },
  waveformWrapper: {
    width: '100%',
    paddingVertical: 24,
    paddingHorizontal: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  timerContainer: {
    alignItems: 'center',
    gap: 4,
  },
  timerText: {
    fontSize: 36,
  },
  limitCapText: {
    fontSize: 13,
  },
  recordButtonWrapper: {
    alignItems: 'center',
    gap: 12,
    marginTop: 20,
  },
  recordButton: {
    width: 88,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  recordButtonLabel: {
    fontSize: 14,
  },
  previewSection: {
    gap: 20,
  },
  previewHeading: {
    fontSize: 20,
    marginBottom: 4,
  },
  rerecordButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderWidth: 1,
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  buttonIcon: {
    marginRight: 6,
  },
  rerecordText: {
    fontSize: 13,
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
