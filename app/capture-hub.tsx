import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useTheme } from '@/src/theme';
import { NotebookBackground, PaperSurface, PaywallGate } from '@/src/components';
import { audio } from '@/src/platform/audio';
import { voiceAsr } from '@/src/platform/voiceAsr';
import {
  aestheticPacksRepository,
  cleanRantTranscript,
  detectCrisisLanguage,
  loadSupportResourcesText,
  saveOneLineRantResidue,
  saveSoundOfTheDay,
  saveSupportResourcesText,
  scheduleRandomAmbientSoundPrompt,
  SOUND_OF_DAY_MAX_SEC,
} from '@/src/features/capture';
import { AestheticPackManifest } from '@/src/theme/aestheticPacks';
import { haptics } from '@/src/platform/haptics';

export default function CaptureStudioScreen() {
  const theme = useTheme();
  const router = useRouter();

  // 4.3 Sound of the Day (5s ambient clip)
  const [isRecordingAmbient, setIsRecordingAmbient] = useState(false);
  const [ambientSeconds, setAmbientSeconds] = useState(0);
  const [soundSavedMsg, setSoundSavedMsg] = useState<string | null>(null);
  const ambientStopRef = useRef(false);

  // 4.4 Rant Mode
  const [isHoldingRant, setIsHoldingRant] = useState(false);
  const [rantText, setRantText] = useState('');
  const [burnSeconds, setBurnSeconds] = useState<number | null>(null);
  const [residueLine, setResidueLine] = useState('');
  const [crisisDismissed, setCrisisDismissed] = useState(false);
  const [showResourcesModal, setShowResourcesModal] = useState(false);
  const [resourcesText, setResourcesText] = useState('');

  // 4.7 Aesthetic Packs
  const [packs, setPacks] = useState<AestheticPackManifest[]>([]);
  const [activePackId, setActivePackId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [allPacks, active, supportText] = await Promise.all([
      aestheticPacksRepository.listAllPacks(),
      aestheticPacksRepository.getActivePack(),
      loadSupportResourcesText(),
    ]);
    setPacks(allPacks);
    setActivePackId(active?.id ?? null);
    setResourcesText(supportText);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  // Ephemeral non-logged check
  const showCrisisBanner = !crisisDismissed && detectCrisisLanguage(rantText);

  const handleStopAmbient = useCallback(async () => {
    if (!isRecordingAmbient && !ambientStopRef.current) return;
    setIsRecordingAmbient(false);
    try {
      const res = await audio.stopRecordingAsync();
      if (res?.uri) {
        await saveSoundOfTheDay({
          sourceUri: res.uri,
          durationSec: Math.max(1, Math.min(SOUND_OF_DAY_MAX_SEC, ambientSeconds || 5)),
        });
        haptics.success();
        setSoundSavedMsg('Saved 5s ambient sound to Today.');
      }
    } catch {
      // Ignored if no audio runtime
    }
  }, [ambientSeconds, isRecordingAmbient]);

  useEffect(() => {
    if (!isRecordingAmbient) return;
    const t = setInterval(() => {
      setAmbientSeconds((prev) => {
        if (prev + 1 >= SOUND_OF_DAY_MAX_SEC && !ambientStopRef.current) {
          ambientStopRef.current = true;
          void handleStopAmbient();
          return SOUND_OF_DAY_MAX_SEC;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [isRecordingAmbient, handleStopAmbient]);

  const burnActive = burnSeconds !== null;
  useEffect(() => {
    if (!burnActive) return;
    const timer = setInterval(() => {
      setBurnSeconds((s) => {
        if (s === null) return null;
        if (s <= 1) {
          haptics.light();
          setRantText('');
          Alert.alert('Rant Burned', 'Your temporary rant has been cleared and was never saved.');
          return null;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [burnActive]);

  const handleStartAmbient = async () => {
    try {
      const ok = await audio.requestPermissionsAsync();
      if (!ok) {
        Alert.alert('Microphone', 'Allow microphone permission for 5-second Sound of the Day.');
        return;
      }
      ambientStopRef.current = false;
      setAmbientSeconds(0);
      setSoundSavedMsg(null);
      await audio.startRecordingAsync();
      setIsRecordingAmbient(true);
    } catch {
      Alert.alert('Sound of the Day', 'Could not start ambient capture.');
    }
  };

  const handleStartHoldRant = async () => {
    try {
      const ok = await audio.requestPermissionsAsync();
      if (!ok) return;
      await audio.startRecordingAsync();
      setIsHoldingRant(true);
    } catch {
      // Fallback: typed rant remains usable
    }
  };

  const handleReleaseHoldRant = async () => {
    if (!isHoldingRant) return;
    setIsHoldingRant(false);
    try {
      const res = await audio.stopRecordingAsync();
      if (res?.uri && voiceAsr.isSupported() && (await voiceAsr.isModelDownloaded())) {
        const transcript = await voiceAsr.transcribeAudioAsync(res.uri);
        if (transcript.text) {
          setRantText((prev) =>
            cleanRantTranscript(prev ? `${prev} ${transcript.text}` : transcript.text),
          );
        }
      }
    } catch {
      // Graceful fallback
    }
  };

  const handleImportPackFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      const content = await FileSystem.readAsStringAsync(res.assets[0].uri);
      const imported = await aestheticPacksRepository.importPackFromJson(content);
      if (!imported.success) {
        Alert.alert('Aesthetic Pack', imported.error || 'Could not validate manifest.');
        return;
      }
      await loadData();
      Alert.alert('Pack Imported', `${imported.pack?.name} added to your local shelf packs.`);
    } catch {
      Alert.alert('Aesthetic Pack', 'Unable to import JSON theme manifest.');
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
            Sound, Rant & Packs
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* 4.3 Sound of the Day */}
          <PaywallGate feature="soundOfTheDay">
            <PaperSurface style={styles.card}>
              <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                Sound of the Day (5s Ambient)
              </Text>
              <Text style={[styles.subline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                Capture 5 seconds of rain, chatter, or quiet room tone into today&apos;s page.
              </Text>
              <View style={styles.rowGap}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={isRecordingAmbient ? 'Stop ambient recording' : 'Record 5 second ambient clip'}
                  onPress={() =>
                    isRecordingAmbient ? void handleStopAmbient() : void handleStartAmbient()
                  }
                  style={[
                    styles.primaryBtn,
                    {
                      flex: 1,
                      backgroundColor: isRecordingAmbient ? theme.colors.danger : theme.colors.primary,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                >
                  <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>
                    {isRecordingAmbient
                      ? `Capturing ${ambientSeconds}s / ${SOUND_OF_DAY_MAX_SEC}s`
                      : 'Record 5s Sound'}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Schedule random ambient sound prompt"
                  onPress={() =>
                    void scheduleRandomAmbientSoundPrompt(true).then(() =>
                      Alert.alert('Prompt Scheduled', 'Scheduled one random daytime local reminder.'),
                    )
                  }
                  style={[styles.outlineBtn, { borderColor: theme.colors.outline, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold, fontSize: 12 }}>
                    Random Prompt
                  </Text>
                </Pressable>
              </View>
              {soundSavedMsg ? (
                <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>
                  {soundSavedMsg}
                </Text>
              ) : null}
            </PaperSurface>
          </PaywallGate>

          {/* 4.4 Rant Mode */}
          <PaywallGate feature="rantMode">
            <PaperSurface style={styles.card}>
              <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                Rant Mode (Ephemeral Burn Pad)
              </Text>
              <Text style={[styles.subline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                Hold to talk or let it out in text. Nothing here is stored unless you save a 1-line residue.
              </Text>

              {showCrisisBanner && (
                <View style={[styles.supportCard, { borderColor: theme.colors.primary, backgroundColor: theme.colors.background, borderRadius: theme.radii.sm }]}>
                  <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium, fontSize: 13, lineHeight: 19 }}>
                    You don&apos;t have to carry heavy moments alone. Support contacts and crisis help are one tap away.
                  </Text>
                  <View style={styles.rowGap}>
                    <Pressable onPress={() => setShowResourcesModal(true)} style={[styles.smallBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                      <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>
                        Support Resources
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => setCrisisDismissed(true)} style={[styles.smallBtn, { borderColor: theme.colors.outline, borderWidth: 1, borderRadius: theme.radii.sm }]}>
                      <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiSemiBold, fontSize: 12 }}>
                        Dismiss
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hold to talk rant recorder"
                onPressIn={() => void handleStartHoldRant()}
                onPressOut={() => void handleReleaseHoldRant()}
                style={[
                  styles.holdBtn,
                  {
                    backgroundColor: isHoldingRant ? theme.colors.danger : theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                  },
                ]}
              >
                <Ionicons
                  name="mic-outline"
                  size={18}
                  color={isHoldingRant ? theme.colors.onPrimary : theme.colors.onSurface}
                />
                <Text
                  style={{
                    color: isHoldingRant ? theme.colors.onPrimary : theme.colors.onSurface,
                    fontFamily: theme.fonts.uiBold,
                    fontSize: 13,
                  }}
                >
                  {isHoldingRant ? 'Listening… release to finish' : 'Hold to Talk'}
                </Text>
              </Pressable>

              <TextInput
                accessibilityLabel="Rant scratchpad text"
                multiline
                value={rantText}
                onChangeText={setRantText}
                placeholder="Type or speak whatever needs letting out..."
                placeholderTextColor={theme.colors.onSurfaceMuted}
                style={[
                  styles.rantInput,
                  {
                    color: theme.colors.onSurface,
                    borderColor: theme.colors.outline,
                    backgroundColor: theme.colors.background,
                    opacity: burnSeconds !== null && burnSeconds <= 3 ? 0.45 : 1,
                  },
                ]}
              />

              <View style={styles.rowGap}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clean up filler words deterministically"
                  onPress={() => setRantText((t) => cleanRantTranscript(t))}
                  style={[styles.smallBtn, { borderColor: theme.colors.outline, borderWidth: 1, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold, fontSize: 12 }}>
                    Clean Fillers
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Burn rant in 10 seconds"
                  onPress={() => setBurnSeconds(10)}
                  style={[styles.smallBtn, { backgroundColor: theme.colors.danger, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>
                    {burnSeconds !== null ? `Burning in ${burnSeconds}s…` : 'Burn (10s)'}
                  </Text>
                </Pressable>
              </View>

              <TextInput
                accessibilityLabel="One-line residue to keep after burning"
                value={residueLine}
                onChangeText={setResidueLine}
                placeholder="Optional 1-line residue to keep (e.g. 'Needed rest today')"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                style={[styles.input, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
              />
              {residueLine.trim().length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    void saveOneLineRantResidue({ residueLine }).then(() => {
                      setResidueLine('');
                      Alert.alert('Saved Residue', 'Saved your one-line reflection to Today.');
                    })
                  }
                  style={[styles.primaryBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>
                    Keep 1-Line Residue
                  </Text>
                </Pressable>
              )}
            </PaperSurface>
          </PaywallGate>

          {/* 4.7 Aesthetic Packs */}
          <PaywallGate feature="aestheticPacks">
            <PaperSurface style={styles.card}>
              <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                Aesthetic Stationery Packs
              </Text>
              <Text style={[styles.subline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                Bundled JSON theme manifests & stickers. Export or import local pack files with zero server links.
              </Text>
              {packs.map((pack) => {
                const isActive = activePackId === pack.id;
                return (
                  <View
                    key={pack.id}
                    style={[
                      styles.packRow,
                      {
                        borderColor: isActive ? theme.colors.primary : theme.colors.outline,
                        backgroundColor: theme.colors.background,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <View style={[styles.swatch, { backgroundColor: pack.paperColor, borderColor: pack.accentColor }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold, fontSize: 14 }}>
                        {pack.name}
                      </Text>
                      <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 12 }}>
                        {pack.description}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Use ${pack.name} pack`}
                      onPress={() =>
                        void aestheticPacksRepository
                          .setActivePack(isActive ? null : pack.id)
                          .then(loadData)
                      }
                      style={[
                        styles.packBtn,
                        {
                          backgroundColor: isActive ? theme.colors.primary : theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontFamily: theme.fonts.uiSemiBold,
                          color: isActive ? theme.colors.onPrimary : theme.colors.onSurface,
                        }}
                      >
                        {isActive ? 'Active' : 'Apply'}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Export ${pack.name} JSON`}
                      onPress={() => void aestheticPacksRepository.exportPackViaShareSheet(pack)}
                      style={styles.backBtn}
                    >
                      <Ionicons name="share-outline" size={18} color={theme.colors.primary} />
                    </Pressable>
                  </View>
                );
              })}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Import custom aesthetic pack JSON file"
                onPress={() => void handleImportPackFile()}
                style={[styles.outlineBtn, { borderColor: theme.colors.primary, borderRadius: theme.radii.sm }]}
              >
                <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>
                  Import Custom Pack (.json)
                </Text>
              </Pressable>
            </PaperSurface>
          </PaywallGate>
        </ScrollView>

        <Modal
          visible={showResourcesModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowResourcesModal(false)}
        >
          <View style={[styles.modalOverlay, { backgroundColor: theme.colors.backdrop }]}>
            <View style={[styles.modalCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline, borderRadius: theme.radii.md }]}>
              <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                Support Resources (Editable)
              </Text>
              <TextInput
                multiline
                value={resourcesText}
                onChangeText={setResourcesText}
                style={[styles.rantInput, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
              />
              <View style={styles.rowGap}>
                <Pressable
                  onPress={() =>
                    void saveSupportResourcesText(resourcesText).then(() =>
                      setShowResourcesModal(false),
                    )
                  }
                  style={[styles.smallBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>
                    Save Resources
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setShowResourcesModal(false)}
                  style={[styles.smallBtn, { borderColor: theme.colors.outline, borderWidth: 1, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>
                    Close
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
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
  headerTitle: { fontSize: 17 },
  headerSpacer: { width: 44 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 48 },
  card: { padding: 14, gap: 10 },
  sectionTitle: { fontSize: 16 },
  subline: { fontSize: 13, lineHeight: 18 },
  rowGap: { flexDirection: 'row', gap: 8 },
  primaryBtn: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  outlineBtn: { minHeight: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  smallBtn: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  holdBtn: { minHeight: 48, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  rantInput: { minHeight: 110, borderWidth: 1, borderRadius: 6, padding: 10, fontSize: 14, textAlignVertical: 'top' },
  input: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  supportCard: { borderWidth: 1, padding: 12, gap: 8 },
  packRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, padding: 10 },
  swatch: { width: 28, height: 28, borderRadius: 6, borderWidth: 2 },
  packBtn: { minHeight: 44, minWidth: 64, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  modalOverlay: { flex: 1, justifyContent: 'center', padding: 18 },
  modalCard: { padding: 16, borderWidth: 1, gap: 10 },
});
