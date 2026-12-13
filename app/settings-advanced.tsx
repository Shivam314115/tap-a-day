import React, { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useTheme } from '@/src/theme';
import {
  NotebookBackground,
  PaperDivider,
  PaperSurface,
} from '@/src/components';
import { useAiSettingsStore } from '@/src/features/aiActions/aiSettingsStore';
import { getDeviceAiCapabilities } from '@/src/platform/deviceCapabilities';
import {
  canRunLocalSlm,
  DownloadedSlmInfo,
  localAiManager,
  LocalSlmSpec,
} from '@/src/platform/localAi';
import { voiceAsr } from '@/src/platform/voiceAsr';
import { isFeatureEnabled } from '@/src/config/features';
import { haptics } from '@/src/platform/haptics';

export default function SettingsAdvancedScreen() {
  const theme = useTheme();
  const router = useRouter();
  const {
    smartFeaturesEnabled,
    selectedModelId,
    loadSettings,
    setSmartFeaturesEnabled,
    setSelectedModelId,
  } = useAiSettingsStore();

  const [downloadedModels, setDownloadedModels] = useState<DownloadedSlmInfo[]>([]);
  const [downloadingModelId, setDownloadingModelId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string>('Ready');
  const [voiceModelDownloaded, setVoiceModelDownloaded] = useState(false);
  const [downloadingVoiceModel, setDownloadingVoiceModel] = useState(false);
  const [voiceDownloadProgress, setVoiceDownloadProgress] = useState(0);

  const caps = getDeviceAiCapabilities();
  const catalog = localAiManager.getCatalog();
  const voiceAsrSupported =
    isFeatureEnabled('voiceTranscription') && voiceAsr.isSupported();
  const voiceSpec = voiceAsr.getModelSpec();

  const refreshModels = useCallback(async () => {
    try {
      const [list, hasVoiceModel] = await Promise.all([
        localAiManager.getDownloadedModels(),
        voiceAsrSupported ? voiceAsr.isModelDownloaded() : Promise.resolve(false),
      ]);
      setDownloadedModels(list);
      setVoiceModelDownloaded(hasVoiceModel);
      if (list.length > 0 && !useAiSettingsStore.getState().selectedModelId) {
        await setSelectedModelId(list[0].spec.id);
      }
    } catch {
      // Graceful fallback
    }
  }, [setSelectedModelId, voiceAsrSupported]);

  useFocusEffect(
    useCallback(() => {
      void loadSettings();
      void refreshModels();
    }, [loadSettings, refreshModels]),
  );

  const handleToggleSmartFeatures = async (enabled: boolean) => {
    haptics.selection();
    await setSmartFeaturesEnabled(enabled);
    if (!enabled) {
      await localAiManager.cancelActiveInference();
      setStatusMessage('Smart features paused. Deterministic search & stats remain available.');
    } else {
      setStatusMessage('Smart features enabled.');
    }
  };

  const handleDownloadModel = async (spec: LocalSlmSpec) => {
    if (downloadingModelId) return;
    haptics.selection();

    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]?.uri) {
        return;
      }

      setDownloadingModelId(spec.id);
      setDownloadProgress(0);
      setStatusMessage(`Importing ${spec.name} (verifying GGUF integrity)...`);

      const res = await localAiManager.importModelFile(
        spec.id,
        picked.assets[0].uri,
        (p) => setDownloadProgress(p),
      );
      if (!res.success) {
        setStatusMessage(res.error || 'Import failed.');
        if (!res.cancelled) {
          Alert.alert('Import Notice', res.error || 'Could not import model.');
        }
      } else {
        await setSelectedModelId(spec.id);
        await refreshModels();
        setStatusMessage(`${spec.name} verified and ready.`);
      }
    } catch {
      setStatusMessage('The local model could not be imported.');
      Alert.alert('Model Import', 'The local model could not be imported.');
    } finally {
      setDownloadingModelId(null);
      setDownloadProgress(0);
    }
  };

  const handleCancelDownload = async (modelId: string) => {
    await localAiManager.cancelDownload(modelId);
    setDownloadingModelId(null);
    setDownloadProgress(0);
    setStatusMessage('Model import cancelled and partial file removed.');
  };

  const handleDeleteModel = async (modelId: string) => {
    await localAiManager.deleteModel(modelId);
    if (selectedModelId === modelId) {
      await setSelectedModelId(null);
    }
    await refreshModels();
    setStatusMessage('Model deleted from device.');
  };

  const handleDownloadVoiceModel = async () => {
    if (!voiceAsrSupported || downloadingVoiceModel) return;
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]?.uri) {
        return;
      }

      setDownloadingVoiceModel(true);
      setVoiceDownloadProgress(0);
      const res = await voiceAsr.importModelFile(picked.assets[0].uri, (p) =>
        setVoiceDownloadProgress(p),
      );
      if (!res.success && !res.cancelled) {
        Alert.alert('Speech Model', res.error || 'Could not import speech model.');
      }
      await refreshModels();
    } catch {
      Alert.alert('Speech Model', 'Could not import local Whisper model file.');
    } finally {
      setDownloadingVoiceModel(false);
      setVoiceDownloadProgress(0);
    }
  };

  return (
    <NotebookBackground variant="plainPaper">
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
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={styles.headerBackBtn}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.onSurface} />
          </Pressable>
          <Text
            style={[
              styles.headerTitle,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Advanced · On-Device AI
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Master Smart Features Toggle */}
          <PaperSurface style={styles.sectionCard}>
            <View style={styles.rowBetween}>
              <View style={styles.flexText}>
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Smart features
                </Text>
                <Text
                  style={[
                    styles.sectionSubline,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Enables journal AI drafts, extractive summaries, and Ask My Diary Q&A. Everything runs on your device.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Toggle Smart features"
                value={smartFeaturesEnabled}
                onValueChange={(v) => void handleToggleSmartFeatures(v)}
                trackColor={{
                  false: theme.colors.surfaceVariant,
                  true: theme.colors.primary,
                }}
                thumbColor={theme.colors.surface}
              />
            </View>
            <PaperDivider />
            <Text
              style={[
                styles.statusLine,
                { color: theme.colors.primary, fontFamily: theme.fonts.uiMedium },
              ]}
            >
              Status: {statusMessage}
            </Text>
          </PaperSurface>

          {/* Hardware Capabilities */}
          <PaperSurface style={styles.sectionCard}>
            <Text
              style={[
                styles.sectionTitle,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
              ]}
            >
              Device AI Runtime
            </Text>
            <Text
              style={[
                styles.sectionSubline,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              RAM Tier: {caps.tier.replace('_', ' ')}
              {caps.ramMb !== null ? ` (${caps.ramMb} MB detected)` : ' (RAM unreadable — offline fallback only)'}
            </Text>
            <Text
              style={[
                styles.sectionSubline,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              {localAiManager.hasInferenceBridge()
                ? 'Native llama.rn bridge active (n_ctx: 1024, 2 threads, auto-unloads after each run).'
                : 'Using fast offline deterministic engine (zero downloads needed).'}
            </Text>
          </PaperSurface>

          {/* Optional SLM Catalog */}
          <PaperSurface style={styles.sectionCard}>
            <Text
              style={[
                styles.sectionTitle,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
              ]}
            >
              Optional Open-Source Models
            </Text>
            <Text
              style={[
                styles.sectionSubline,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Import a local open-source `.gguf` file from your phone storage. Strict local-only mode makes zero network downloads; partial or corrupt GGUF files are rejected automatically.
            </Text>

            {catalog.map((spec) => {
              const isDownloaded = downloadedModels.some((d) => d.spec.id === spec.id);
              const isDownloadingThis = downloadingModelId === spec.id;
              const isSelected = selectedModelId === spec.id;
              const gate = canRunLocalSlm(spec, caps);

              return (
                <View
                  key={spec.id}
                  style={[
                    styles.modelRow,
                    {
                      backgroundColor: theme.colors.background,
                      borderColor: isSelected ? theme.colors.primary : theme.colors.outline,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                >
                  <View style={styles.modelInfo}>
                    <Text
                      style={[
                        styles.modelName,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      {spec.name} ({spec.approxSizeMb} MB)
                    </Text>
                    <Text
                      style={[
                        styles.modelDesc,
                        { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      {spec.description}
                    </Text>
                    <Text
                      style={[
                        styles.ramNote,
                        {
                          color: gate.allowed ? theme.colors.onSurfaceMuted : theme.colors.danger,
                          fontFamily: theme.fonts.uiMedium,
                        },
                      ]}
                    >
                      {gate.allowed
                        ? `Min RAM: ${(spec.minRamMb / 1024).toFixed(1)} GB · ${
                            isDownloaded ? 'Verified GGUF ready' : 'Optional local GGUF import'
                          }`
                        : gate.reason}
                    </Text>
                  </View>

                  {isDownloaded ? (
                    <View style={styles.actionsCol}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Select ${spec.name}`}
                        onPress={() => void setSelectedModelId(spec.id)}
                        style={[
                          styles.pillBtn,
                          {
                            backgroundColor: isSelected
                              ? theme.colors.primary
                              : theme.colors.surface,
                            borderColor: theme.colors.primary,
                            borderRadius: theme.radii.sm,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: isSelected ? theme.colors.onPrimary : theme.colors.primary,
                            fontFamily: theme.fonts.uiSemiBold,
                            fontSize: 12,
                          }}
                        >
                          {isSelected ? 'Active' : 'Use'}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${spec.name}`}
                        onPress={() => void handleDeleteModel(spec.id)}
                        style={[
                          styles.pillBtn,
                          {
                            borderColor: theme.colors.danger,
                            borderRadius: theme.radii.sm,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: theme.colors.danger,
                            fontFamily: theme.fonts.uiSemiBold,
                            fontSize: 12,
                          }}
                        >
                          Delete
                        </Text>
                      </Pressable>
                    </View>
                  ) : isDownloadingThis ? (
                    <View style={styles.actionsCol}>
                      <Text
                        style={{
                          color: theme.colors.primary,
                          fontFamily: theme.fonts.uiBold,
                          fontSize: 12,
                        }}
                      >
                        {Math.round(downloadProgress * 100)}%
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Cancel ${spec.name} import`}
                        onPress={() => void handleCancelDownload(spec.id)}
                        style={[
                          styles.pillBtn,
                          {
                            borderColor: theme.colors.danger,
                            borderRadius: theme.radii.sm,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: theme.colors.danger,
                            fontFamily: theme.fonts.uiSemiBold,
                            fontSize: 12,
                          }}
                        >
                          Cancel
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Import ${spec.name}`}
                      disabled={!gate.allowed || Boolean(downloadingModelId) || !smartFeaturesEnabled}
                      onPress={() => void handleDownloadModel(spec)}
                      style={[
                        styles.pillBtn,
                        {
                          borderColor: theme.colors.primary,
                          borderRadius: theme.radii.sm,
                          opacity:
                            !gate.allowed || downloadingModelId || !smartFeaturesEnabled ? 0.4 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: theme.colors.primary,
                          fontFamily: theme.fonts.uiSemiBold,
                          fontSize: 12,
                        }}
                      >
                        Import
                      </Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </PaperSurface>

          {voiceAsrSupported && (
            <PaperSurface style={styles.sectionCard}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                ]}
              >
                Voice Transcription (Offline Whisper)
              </Text>
              <Text
                style={[
                  styles.sectionSubline,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                {voiceSpec.description} Audio stays on your device.
              </Text>

              <View
                style={[
                  styles.modelRow,
                  {
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                    backgroundColor: theme.colors.surface,
                  },
                ]}
              >
                <View style={styles.modelInfo}>
                  <Text
                    style={[
                      styles.modelName,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    {voiceSpec.name} (~{voiceSpec.approxSizeMb} MB)
                  </Text>
                  <Text
                    style={[
                      styles.modelDesc,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    {voiceModelDownloaded
                      ? 'Imported and ready for background transcription.'
                      : 'Not imported yet. Import a local ggml-tiny.en-q5_1.bin file from device storage.'}
                  </Text>
                </View>

                {voiceModelDownloaded ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Delete speech model"
                    onPress={() =>
                      void voiceAsr.deleteModel().then(() => refreshModels())
                    }
                    style={[
                      styles.pillBtn,
                      { borderColor: theme.colors.danger, borderRadius: theme.radii.sm },
                    ]}
                  >
                    <Text
                      style={{
                        color: theme.colors.danger,
                        fontFamily: theme.fonts.uiSemiBold,
                        fontSize: 12,
                      }}
                    >
                      Delete
                    </Text>
                  </Pressable>
                ) : downloadingVoiceModel ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Cancel speech model import"
                    onPress={() => void voiceAsr.cancelDownload()}
                    style={[
                      styles.pillBtn,
                      { borderColor: theme.colors.danger, borderRadius: theme.radii.sm },
                    ]}
                  >
                    <Text
                      style={{
                        color: theme.colors.danger,
                        fontFamily: theme.fonts.uiSemiBold,
                        fontSize: 12,
                      }}
                    >
                      Cancel {Math.round(voiceDownloadProgress * 100)}%
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Import speech model"
                    onPress={() => void handleDownloadVoiceModel()}
                    style={[
                      styles.pillBtn,
                      { borderColor: theme.colors.primary, borderRadius: theme.radii.sm },
                    ]}
                  >
                    <Text
                      style={{
                        color: theme.colors.primary,
                        fontFamily: theme.fonts.uiSemiBold,
                        fontSize: 12,
                      }}
                    >
                      Import
                    </Text>
                  </Pressable>
                )}
              </View>
            </PaperSurface>
          )}
        </ScrollView>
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
  headerBackBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 17 },
  headerSpacer: { width: 44 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 40 },
  sectionCard: { gap: 10 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  flexText: { flex: 1, gap: 4 },
  sectionTitle: { fontSize: 16 },
  sectionSubline: { fontSize: 13, lineHeight: 18 },
  statusLine: { fontSize: 13 },
  modelRow: {
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modelInfo: { flex: 1, gap: 4 },
  modelName: { fontSize: 14 },
  modelDesc: { fontSize: 12, lineHeight: 16 },
  ramNote: { fontSize: 12 },
  actionsCol: { gap: 6, alignItems: 'flex-end' },
  pillBtn: {
    minHeight: 44,
    minWidth: 74,
    paddingHorizontal: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
