import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { format } from 'date-fns';
import { Ionicons } from '@expo/vector-icons';
import { MoodType, useTheme } from '@/src/theme';
import {
  MoodChip,
  NotebookBackground,
  PaperDivider,
  PaperNote,
  PrimaryButton,
} from '@/src/components';
import { AnimatedSaveStamp } from '@/src/animation';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { crypto, imagePicker } from '@/src/platform';
import { haptics } from '@/src/platform/haptics';
import { recordFirstMemorySavedOnce } from '@/src/features/diagnostics';

const STARTER_MOODS: MoodType[] = ['calm', 'happy', 'grateful', 'excited', 'loved'];

export default function FirstMemoryScreen() {
  const router = useRouter();
  const theme = useTheme();

  const [selectedMood, setSelectedMood] = useState<MoodType>('calm');
  const [noteText, setNoteText] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savedStampVisible, setSavedStampVisible] = useState(false);
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (navTimerRef.current) {
        clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const handlePickPhoto = async () => {
    try {
      const granted = await imagePicker.requestMediaLibraryPermissionsAsync();
      if (!granted) return;
      const picked = await imagePicker.launchImageLibraryAsync();
      if (picked?.uri) {
        setPhotoUri(picked.uri);
        haptics.selection();
      }
    } catch {
      // Gallery picker optional in onboarding
    }
  };

  const handleSaveFirstMemory = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const today = format(new Date(), 'yyyy-MM-dd');
      const now = new Date().toISOString();
      const memoryId = crypto.generateUUID();

      await localMemoryRepository.saveMemory({
        id: memoryId,
        owner_id: 'local_user',
        date: today,
        title: 'First Page',
        mood: selectedMood,
        is_highlight: true,
        sync_status: 'synced',
        created_at: now,
        updated_at: now,
      });

      const trimmed = noteText.trim();
      if (trimmed.length > 0) {
        await localMemoryRepository.saveItem({
          id: crypto.generateUUID(),
          memory_id: memoryId,
          item_type: 'text',
          text_content: trimmed,
          media_path: null,
          latitude: null,
          longitude: null,
          place_name: null,
          order_index: 0,
          sync_status: 'synced',
          created_at: now,
          updated_at: now,
        });
      }

      if (photoUri) {
        await localMemoryRepository.saveItem({
          id: crypto.generateUUID(),
          memory_id: memoryId,
          item_type: 'photo',
          text_content: 'First snapshot',
          media_path: photoUri,
          latitude: null,
          longitude: null,
          place_name: null,
          pos_x: 420,
          pos_y: 48,
          order_index: 1,
          sync_status: 'synced',
          created_at: now,
          updated_at: now,
        });
      }

      await recordFirstMemorySavedOnce();
      haptics.success();
      setSavedStampVisible(true);
      navTimerRef.current = setTimeout(() => {
        router.push('/(onboarding)/reminder-setup' as any);
      }, 450);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <NotebookBackground variant="fullNotebook" marginLeft={34}>
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          <Text
            style={[
              styles.stepIndicator,
              { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Step 1 of 3
          </Text>

          <Text
            style={[
              styles.title,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.handwrittenCursive },
            ]}
          >
            Write your first page
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            Feel the paper first. Drop a mood, a single line, or a snapshot — your entries stay
            private on this device.
          </Text>

          <PaperDivider />

          <Text
            style={[
              styles.sectionLabel,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
            ]}
          >
            How does today feel?
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.moodStrip}
          >
            {STARTER_MOODS.map((mood) => (
              <MoodChip
                key={mood}
                mood={mood}
                isSelected={selectedMood === mood}
                onPress={() => {
                  haptics.selection();
                  setSelectedMood(mood);
                }}
              />
            ))}
          </ScrollView>

          <PaperNote withTape accentEdge="pink" style={styles.noteCard}>
            <TextInput
              accessibilityLabel="Write your first sentence"
              multiline
              value={noteText}
              onChangeText={setNoteText}
              placeholder="Write one sentence about today..."
              placeholderTextColor={theme.colors.onSurfaceMuted}
              style={[
                styles.sentenceInput,
                {
                  color: theme.colors.notebook.ink,
                  fontFamily: theme.fonts.editorial,
                },
              ]}
            />

            {photoUri ? (
              <View style={styles.photoPreviewRow}>
                <Image source={{ uri: photoUri }} style={styles.photoThumb} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Remove attached photo"
                  onPress={() => setPhotoUri(null)}
                  style={styles.removePhotoBtn}
                >
                  <Ionicons name="close-circle" size={20} color={theme.colors.danger} />
                  <Text
                    style={{
                      color: theme.colors.danger,
                      fontFamily: theme.fonts.uiMedium,
                      fontSize: 12,
                    }}
                  >
                    Remove photo
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add one optional photo"
                onPress={() => void handlePickPhoto()}
                style={[
                  styles.photoBtn,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                  },
                ]}
              >
                <Ionicons name="image-outline" size={16} color={theme.colors.primary} />
                <Text
                  style={[
                    styles.photoBtnText,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  Add 1 Photo (Optional)
                </Text>
              </Pressable>
            )}
          </PaperNote>

          {savedStampVisible ? (
            <View style={styles.stampRow}>
              <AnimatedSaveStamp visible label="First memory saved!" />
            </View>
          ) : null}

          <View style={styles.actions}>
            {savedStampVisible ? (
              <PrimaryButton
                title="Continue to Reminders"
                onPress={() => router.push('/(onboarding)/reminder-setup' as any)}
                accessibilityLabel="Continue to reminder setup"
              />
            ) : (
              <PrimaryButton
                title="Save First Page"
                loading={isSaving}
                onPress={() => void handleSaveFirstMemory()}
                accessibilityLabel="Save first memory page"
              />
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip for now"
              onPress={() => router.push('/(onboarding)/reminder-setup' as any)}
              style={styles.skipButton}
            >
              <Text
                style={[
                  styles.skipText,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                Skip for now
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </NotebookBackground>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 48,
    paddingBottom: 36,
  },
  content: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  stepIndicator: {
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 6,
  },
  title: {
    fontSize: 34,
    lineHeight: 42,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    marginTop: 6,
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 14,
    marginTop: 8,
    marginBottom: 8,
  },
  moodStrip: {
    gap: 8,
    paddingBottom: 12,
  },
  noteCard: {
    padding: 16,
    gap: 12,
  },
  sentenceInput: {
    minHeight: 88,
    fontSize: 17,
    lineHeight: 26,
    textAlignVertical: 'top',
  },
  photoBtn: {
    minHeight: 44,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  photoBtnText: {
    fontSize: 13,
  },
  photoPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  photoThumb: {
    width: 64,
    height: 64,
    borderRadius: 6,
  },
  removePhotoBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stampRow: {
    marginTop: 14,
    alignItems: 'center',
  },
  actions: {
    marginTop: 20,
    gap: 10,
  },
  skipButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    fontSize: 14,
  },
});
