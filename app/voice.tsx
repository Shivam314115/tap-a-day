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
import { useTheme, useJournalFont } from '@/src/theme';
import {
  WaveformVisualizer,
  VoiceNoteCard,
  NotebookBackground,
  PaperSurface,
} from '@/src/components';
import { audio, IAudioRecordingStatus } from '@/src/platform/audio';
import { crypto } from '@/src/platform/crypto';
import { photoUploadQueue } from '@/src/features/photos/photoUploadQueue';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { isCloudSyncEnabled } from '@/src/features/sync/cloudSyncConfig';
import { PLANS } from '@/src/config/plans';
import { useAuthStore } from '@/src/features/auth';
import { useSoftArchiveLock } from '@/src/utils/dateLimits';
import { voiceAsr } from '@/src/platform/voiceAsr';
import { voiceTranscriptionQueue } from '@/src/features/voice/transcriptionQueue';
import { isFeatureEnabled } from '@/src/config/features';

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export default function VoiceScreen() {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const { user } = useAuthStore();

  const selectedDate = params.date || format(new Date(), 'yyyy-MM-dd');
  const { isLocked } = useSoftArchiveLock(selectedDate);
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

      if (result.itemId && isFeatureEnabled('voiceTranscription') && voiceAsr.isSupported()) {
        void voiceTranscriptionQueue.enqueueVoiceItem(result.itemId);
      }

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
                {
                  color: theme.colors.onSurface,
                  fontFamily: theme.fonts.uiBold,
                },
              ]}
            >
              Voice Note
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
          {/* Cap Warning Banner */}
          {limitWarning && (
            <PaperSurface
              style={{
                backgroundColor: theme.colors.notebook.highlight,
                borderColor: theme.colors.inkOutline,
                padding: 12,
                marginBottom: 16,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <Ionicons
                name="time-outline"
                size={20}
                color={theme.colors.notebook.highlightInk}
                style={styles.bannerIcon}
              />
              <Text
                style={[
                  styles.warningText,
                  {
                    color: theme.colors.notebook.highlightInk,
                    fontFamily: theme.fonts.uiMedium,
                  },
                ]}
              >
                {limitWarning}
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

          {!recordedUri ? (
            /* Live Cassette Recording Deck */
            <View style={styles.recordSection}>
              <Text
                style={[
                  styles.instructionText,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: theme.fonts.ui,
                  },
                ]}
              >
                {isRecording
                  ? 'Listening... Speak your thoughts freely.'
                  : 'Tap the button below to record an audio keepsake for today.'}
              </Text>

              {/* Analog Cassette Waveform Box */}
              <PaperSurface
                shadowLevel="raised"
                style={{
                  padding: 20,
                  width: '100%',
                  gap: 16,
                }}
              >
                <View
                  style={[
                    styles.cassetteTopRow,
                    { borderBottomColor: theme.colors.notebook.notebookBlue },
                  ]}
                >
                  <Text
                    style={[
                      styles.cassetteLabel,
                      {
                        color: theme.colors.notebook.violet,
                        fontFamily: theme.fonts.uiBold,
                      },
                    ]}
                  >
                    SIDE A • AUDIO TAPE
                  </Text>
                  <Text
                    style={[
                      styles.limitCapText,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                    ]}
                  >
                    Max {formatTimer(maxDurationSec)}
                  </Text>
                </View>

                <View style={styles.waveformWrapper}>
                  <WaveformVisualizer
                    mode="live"
                    isActive={isRecording}
                    metering={isRecording ? metering : 0.2}
                    height={64}
                    barCount={30}
                  />
                </View>

                <View style={styles.timerContainer}>
                  <Text
                    style={[
                      styles.timerText,
                      {
                        color: isRecording
                          ? theme.colors.primary
                          : theme.colors.onSurface,
                        fontFamily: theme.fonts.uiBold,
                      },
                    ]}
                  >
                    {formatTimer(durationSec)}
                  </Text>
                </View>
              </PaperSurface>

              {/* Circular Record Button */}
              <View style={styles.recordButtonWrapper}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    isRecording ? 'Stop Recording' : 'Start Recording'
                  }
                  disabled={isLocked}
                  style={({ pressed }) => [
                    styles.recordButton,
                    theme.shadows.raised,
                    {
                      backgroundColor: isRecording
                        ? theme.colors.danger
                        : theme.colors.primary,
                      borderColor: theme.colors.inkOutline,
                      borderRadius: theme.radii.full,
                      opacity: isLocked ? 0.4 : pressed ? 0.85 : 1,
                    },
                  ]}
                  onPress={isRecording ? handleStopRecording : handleStartRecording}
                >
                  <Ionicons
                    name={isRecording ? 'square' : 'mic'}
                    size={30}
                    color={theme.colors.onPrimary}
                  />
                </Pressable>
                <Text
                  style={[
                    styles.recordButtonLabel,
                    {
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiBold,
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
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                Review Your Voice Note
              </Text>

              <VoiceNoteCard uri={recordedUri} durationSec={finalDuration} />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Discard and Record Again"
                style={({ pressed }) => [
                  styles.rerecordButton,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.inkOutline,
                    borderRadius: theme.radii.sm,
                    opacity: pressed ? 0.75 : 1,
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
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Rerecord
                </Text>
              </Pressable>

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
                  placeholder="What did you talk about?"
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

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save Voice Note"
                disabled={isSaving}
                style={({ pressed }) => [
                  styles.saveButton,
                  theme.shadows.paper,
                  {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.inkOutline,
                    borderRadius: theme.radii.sm,
                    opacity: isSaving ? 0.5 : pressed ? 0.85 : 1,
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
                    Save Voice Note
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
  bannerIcon: {
    marginRight: 10,
  },
  warningText: {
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
  recordSection: {
    alignItems: 'center',
    gap: 24,
    marginTop: 8,
  },
  instructionText: {
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  cassetteTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  cassetteLabel: {
    fontSize: 11,
    letterSpacing: 0.8,
  },
  waveformWrapper: {
    paddingVertical: 10,
  },
  timerContainer: {
    alignItems: 'center',
  },
  timerText: {
    fontSize: 34,
    letterSpacing: 2,
  },
  limitCapText: {
    fontSize: 12,
  },
  recordButtonWrapper: {
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  recordButton: {
    width: 78,
    height: 78,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordButtonLabel: {
    fontSize: 14,
  },
  previewSection: {
    gap: 18,
    marginTop: 8,
  },
  previewHeading: {
    fontSize: 24,
    lineHeight: 30,
  },
  rerecordButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderWidth: 1,
    minHeight: 46,
  },
  buttonIcon: {
    marginRight: 6,
  },
  rerecordText: {
    fontSize: 14,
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
