import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useTheme } from '@/src/theme';
import { NotebookBackground, PaperSurface, PaywallGate } from '@/src/components';
import {
  focusSessionRepository,
  formatFocusDuration,
} from '@/src/features/retention/chaptersAndTemplates';
import { imagePicker } from '@/src/platform/imagePicker';
import { haptics } from '@/src/platform/haptics';

const DURATION_PRESETS_MIN = [15, 25, 45];

export default function FocusTimerScreen() {
  const theme = useTheme();
  const router = useRouter();
  const [presetMinutes, setPresetMinutes] = useState(25);
  const [remainingSec, setRemainingSec] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [label, setLabel] = useState('Deep Study / Reading');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isRunning]);

  const elapsedSec = Math.max(1, presetMinutes * 60 - remainingSec);
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const clockStr = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;

  const handleSelectPreset = (minutes: number) => {
    setIsRunning(false);
    setPresetMinutes(minutes);
    setRemainingSec(minutes * 60);
  };

  const handlePickPhoto = async () => {
    try {
      const picked = await imagePicker.launchImageLibraryAsync();
      if (picked?.uri) {
        setPhotoUri(picked.uri);
      }
    } catch {
      // Optional photo ignored on cancel
    }
  };

  const handleSaveEntryStub = async () => {
    if (saving) return;
    setSaving(true);
    setIsRunning(false);
    try {
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      const recordedDuration = remainingSec === 0 ? presetMinutes * 60 : Math.max(60, elapsedSec);
      await focusSessionRepository.recordSessionAsEntryStub({
        date: todayStr,
        durationSec: recordedDuration,
        label,
        photoUri,
      });
      haptics.selection();
      router.replace({ pathname: '/day/[date]' as any, params: { date: todayStr } });
    } catch {
      Alert.alert('Focus Timer', 'Could not save focus session entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <NotebookBackground variant="plainPaper">
      <SafeAreaView style={styles.safeArea}>
        <View
          style={[
            styles.header,
            { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.outline },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.onSurface} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
            Focus Session Timer
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <PaywallGate
          feature="templatesAndFocus"
          fallback={
            <View style={{ padding: 16 }}>
              <PaperSurface style={styles.card}>
                <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold, fontSize: 16 }}>
                  Focus Timer Streamlined for v1
                </Text>
                <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 13, lineHeight: 19 }}>
                  Use Today&apos;s Write page or Shelf Desk &amp; Studio to capture daily reflections and memories.
                </Text>
              </PaperSurface>
            </View>
          }
        >
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <PaperSurface style={styles.card}>
              <View style={styles.presetRow}>
                {DURATION_PRESETS_MIN.map((m) => (
                  <Pressable
                    key={m}
                    accessibilityRole="button"
                    onPress={() => handleSelectPreset(m)}
                    style={[
                      styles.presetBtn,
                      {
                        borderColor: presetMinutes === m ? theme.colors.primary : theme.colors.outline,
                        backgroundColor: presetMinutes === m ? theme.colors.primary : theme.colors.background,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontFamily: theme.fonts.uiBold,
                        color: presetMinutes === m ? theme.colors.onPrimary : theme.colors.onSurface,
                      }}
                    >
                      {m} min
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.clockText, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                {clockStr}
              </Text>

              <TextInput
                accessibilityLabel="Focus session activity label"
                value={label}
                onChangeText={setLabel}
                placeholder="What are you focusing on?"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                style={[styles.input, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
              />

              <View style={styles.presetRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={isRunning ? 'Pause timer' : 'Start timer'}
                  onPress={() => {
                    haptics.selection();
                    setIsRunning((r) => !r);
                  }}
                  style={[styles.actionBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 14 }}>
                    {isRunning ? 'Pause' : 'Start Timer'}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reset timer"
                  onPress={() => handleSelectPreset(presetMinutes)}
                  style={[styles.actionBtn, { borderColor: theme.colors.outline, borderWidth: 1, backgroundColor: theme.colors.background, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold, fontSize: 14 }}>
                    Reset
                  </Text>
                </Pressable>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Attach optional photo to focus entry"
                onPress={() => void handlePickPhoto()}
                style={[styles.photoBtn, { borderColor: theme.colors.outline, borderRadius: theme.radii.sm }]}
              >
                <Ionicons name="image-outline" size={18} color={theme.colors.primary} />
                <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>
                  {photoUri ? 'Change Session Photo' : 'Attach Optional Photo'}
                </Text>
              </Pressable>

              {photoUri ? (
                <Image source={{ uri: photoUri }} style={styles.previewImg} resizeMode="cover" />
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save focus session as entry stub"
                disabled={saving}
                onPress={() => void handleSaveEntryStub()}
                style={[styles.saveStubBtn, { backgroundColor: theme.colors.notebook.violet, borderRadius: theme.radii.sm }]}
              >
                <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 14 }}>
                  {saving
                    ? 'Saving entry stub...'
                    : `Save Today's Stub (${formatFocusDuration(remainingSec === 0 ? presetMinutes * 60 : Math.max(60, elapsedSec))})`}
                </Text>
              </Pressable>
            </PaperSurface>
          </ScrollView>
        </PaywallGate>
      </SafeAreaView>
    </NotebookBackground>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18 },
  headerSpacer: { width: 44 },
  scrollContent: { padding: 16 },
  card: { padding: 18, gap: 14 },
  presetRow: { flexDirection: 'row', gap: 10 },
  presetBtn: { flex: 1, minHeight: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  clockText: { fontSize: 48, textAlign: 'center', paddingVertical: 8 },
  input: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  actionBtn: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  photoBtn: { minHeight: 44, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  previewImg: { width: '100%', height: 180, borderRadius: 8 },
  saveStubBtn: { minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
});
