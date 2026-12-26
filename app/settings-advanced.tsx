import React, { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import {
  NotebookBackground,
  PaperDivider,
  PaperSurface,
} from '@/src/components';
import { useAiSettingsStore } from '@/src/features/aiActions/aiSettingsStore';
import {
  DownloadedSlmInfo,
  localAiManager,
  LocalSlmSpec,
} from '@/src/platform/localAi';
import { voiceAsr } from '@/src/platform/voiceAsr';
import {
  getDevFeatureOverride,
  isDevOverrideEnvironment,
  isFeatureEnabled,
  loadDevFeatureOverrides,
  saveDevFeatureOverride,
} from '@/src/config/features';
import {
  DEFAULT_SCRAPBOOK_SERVICE_URL,
  getScrapbookServerConfig,
  saveScrapbookServerConfig,
} from '@/src/features/exports/collectionScrapbookService';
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
  const [devServerEnabled, setDevServerEnabled] = useState(false);
  const [devServerUrl, setDevServerUrl] = useState('');
  const [devServerToken, setDevServerToken] = useState('');
  const [devServerNotice, setDevServerNotice] = useState<string | null>(null);
  const isDevMode = isDevOverrideEnvironment();
  const [devSharedTrips, setDevSharedTrips] = useState(false);
  const [devFaceMatch, setDevFaceMatch] = useState(false);

  const catalog = localAiManager.getCatalog();
  const localSlmEnabled = isFeatureEnabled('localSlm');
  const voiceAsrSupported =
    isFeatureEnabled('voiceTranscription') && voiceAsr.isSupported();
  const voiceSpec = voiceAsr.getModelSpec();

  const refreshModels = useCallback(async () => {
    try {
      const [list, hasVoiceModel, serverCfg] = await Promise.all([
        localSlmEnabled ? localAiManager.getDownloadedModels() : Promise.resolve([]),
        voiceAsrSupported ? voiceAsr.isModelDownloaded() : Promise.resolve(false),
        getScrapbookServerConfig(),
      ]);
      if (isDevMode) {
        await loadDevFeatureOverrides();
        setDevSharedTrips(Boolean(getDevFeatureOverride('sharedTripCapsules')));
        setDevFaceMatch(Boolean(getDevFeatureOverride('onDeviceFaceMatch')));
      }
      setDownloadedModels(list);
      setVoiceModelDownloaded(hasVoiceModel);
      setDevServerEnabled(serverCfg.useCustomServer);
      setDevServerUrl(serverCfg.customUrl);
      setDevServerToken(serverCfg.customToken);
      if (localSlmEnabled && list.length > 0 && !useAiSettingsStore.getState().selectedModelId) {
        await setSelectedModelId(list[0].spec.id);
      }
    } catch {
      // Graceful fallback
    }
  }, [isDevMode, localSlmEnabled, setSelectedModelId, voiceAsrSupported]);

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
      setDownloadingModelId(spec.id);
      setDownloadProgress(0);
      setStatusMessage(`Downloading ${spec.name} (${spec.approxSizeMb} MB)...`);

      const res = await localAiManager.downloadModel(spec.id, (p) =>
        setDownloadProgress(p),
      );
      if (!res.success) {
        setStatusMessage(res.error || 'Download failed.');
        if (!res.cancelled) {
          Alert.alert('Download Notice', res.error || 'Could not download model.');
        }
      } else {
        await setSelectedModelId(spec.id);
        await refreshModels();
        setStatusMessage(`${spec.name} downloaded and ready.`);
      }
    } catch {
      setStatusMessage('The local model could not be downloaded.');
      Alert.alert('Model Download', 'The local model could not be downloaded.');
    } finally {
      setDownloadingModelId(null);
      setDownloadProgress(0);
    }
  };

  const handleCancelDownload = async (modelId: string) => {
    await localAiManager.cancelDownload(modelId);
    setDownloadingModelId(null);
    setDownloadProgress(0);
    setStatusMessage('Model download cancelled and partial file removed.');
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
      setDownloadingVoiceModel(true);
      setVoiceDownloadProgress(0);
      const res = await voiceAsr.downloadModel((p) =>
        setVoiceDownloadProgress(p),
      );
      if (!res.success && !res.cancelled) {
        Alert.alert('Speech Model', res.error || 'Could not download speech model.');
      }
      await refreshModels();
    } catch {
      Alert.alert('Speech Model', 'Could not download Whisper model.');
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

          {/* Runtime Status */}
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
              {localSlmEnabled && localAiManager.hasInferenceBridge()
                ? 'Native llama.rn bridge active (n_ctx: 1024, 2 threads, auto-unloads after each run).'
                : 'Using fast offline deterministic AI engine (FTS5 search, extractive summaries, and ML Kit OCR — zero model downloads needed).'}
            </Text>
          </PaperSurface>

          {/* Optional SLM Catalog (only shown when localSlm feature flag is enabled) */}
          {localSlmEnabled && (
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
              Download any model below to run richer on-device drafts and Q&A. Models are verified automatically and run 100% offline once downloaded.
            </Text>

            {catalog.map((spec) => {
              const isDownloaded = downloadedModels.some((d) => d.spec.id === spec.id);
              const isDownloadingThis = downloadingModelId === spec.id;
              const isSelected = selectedModelId === spec.id;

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
                          color: theme.colors.onSurfaceMuted,
                          fontFamily: theme.fonts.uiMedium,
                        },
                      ]}
                    >
                      Recommended: {(spec.minRamMb / 1024).toFixed(1)} GB+ RAM ·{' '}
                      {isDownloaded ? 'Downloaded & ready' : 'Ready to download'}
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
                        accessibilityLabel={`Cancel ${spec.name} download`}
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
                      accessibilityLabel={`Download ${spec.name}`}
                      disabled={Boolean(downloadingModelId) || !smartFeaturesEnabled}
                      onPress={() => void handleDownloadModel(spec)}
                      style={[
                        styles.pillBtn,
                        {
                          borderColor: theme.colors.primary,
                          borderRadius: theme.radii.sm,
                          opacity: downloadingModelId || !smartFeaturesEnabled ? 0.4 : 1,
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
                        Download
                      </Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
            </PaperSurface>
          )}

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
                      ? 'Downloaded and ready for background transcription.'
                      : 'Not downloaded yet. Tap Download to fetch the ~31 MB Whisper model.'}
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
                    accessibilityLabel="Cancel speech model download"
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
                    accessibilityLabel="Download speech model"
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
                      Download
                    </Text>
                  </Pressable>
                )}
              </View>
            </PaperSurface>
          )}

          {/* Developer / Self-Hosted Bespoke Scrapbook Server Override */}
          <PaperSurface style={styles.sectionCard}>
            <View style={styles.rowBetween}>
              <View style={styles.flexText}>
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Cloud Server (AI Magazine & Trip Relay)
                </Text>
                <Text
                  style={[
                    styles.sectionSubline,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  {DEFAULT_SCRAPBOOK_SERVICE_URL
                    ? 'Override the default FastAPI backend URL for Bespoke Magazines and E2EE Shared Trips.'
                    : 'Point Bespoke Magazine PDF exports and Shared Trips to your deployed FastAPI server.'}
                </Text>
              </View>
              <Switch
                accessibilityLabel="Toggle Developer Self-Hosted Server"
                value={devServerEnabled}
                onValueChange={(v) => {
                  haptics.selection();
                  setDevServerEnabled(v);
                  setDevServerNotice(null);
                  void saveScrapbookServerConfig({
                    useCustomServer: v,
                    customUrl: devServerUrl,
                    customToken: devServerToken,
                  });
                }}
                trackColor={{
                  false: theme.colors.surfaceVariant,
                  true: theme.colors.primary,
                }}
                thumbColor={theme.colors.surface}
              />
            </View>

            {devServerEnabled && (
              <View style={{ gap: 10 }}>
                <TextInput
                  accessibilityLabel="Self-hosted scrapbook server URL"
                  value={devServerUrl}
                  onChangeText={setDevServerUrl}
                  placeholder="https://your-service.run.app or http://localhost:8080"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.serverInput,
                    {
                      color: theme.colors.onSurface,
                      backgroundColor: theme.colors.background,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.sm,
                      fontFamily: theme.fonts.ui,
                    },
                  ]}
                />
                <TextInput
                  accessibilityLabel="Self-hosted scrapbook API token"
                  value={devServerToken}
                  onChangeText={setDevServerToken}
                  placeholder="API token (optional)"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  autoCapitalize="none"
                  secureTextEntry
                  style={[
                    styles.serverInput,
                    {
                      color: theme.colors.onSurface,
                      backgroundColor: theme.colors.background,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.sm,
                      fontFamily: theme.fonts.ui,
                    },
                  ]}
                />
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Use localhost USB preset"
                    onPress={() => setDevServerUrl('http://localhost:8080')}
                    style={[
                      styles.pillBtn,
                      {
                        borderColor: theme.colors.outline,
                        backgroundColor: theme.colors.background,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>
                      USB (localhost:8080)
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Save self-hosted server settings"
                    onPress={() =>
                      void saveScrapbookServerConfig({
                        useCustomServer: devServerEnabled,
                        customUrl: devServerUrl,
                        customToken: devServerToken,
                      }).then(() => setDevServerNotice('Server settings saved locally.'))
                    }
                    style={[
                      styles.pillBtn,
                      {
                        borderColor: theme.colors.primary,
                        backgroundColor: theme.colors.primary,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>
                      Save Server
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Test server health endpoint"
                    onPress={() => {
                      const target = (devServerUrl || DEFAULT_SCRAPBOOK_SERVICE_URL || '').trim().replace(/\/+$/, '');
                      if (!target) {
                        setDevServerNotice('Enter a server URL first.');
                        return;
                      }
                      setDevServerNotice(`Checking ${target}/health...`);
                      void fetch(`${target}/health`)
                        .then(async (res) => {
                          if (!res.ok) {
                            setDevServerNotice(`Server returned HTTP ${res.status}.`);
                            return;
                          }
                          const data = (await res.json()) as {
                            version?: string;
                            dependencies?: { relay_ephemeral?: boolean; frontier_configured?: boolean };
                            frontier_configured?: boolean;
                          };
                          const relayOk = data.dependencies?.relay_ephemeral ? 'Relay ready' : 'Relay missing';
                          setDevServerNotice(`Connected (v${data.version || '1'}) · ${relayOk}`);
                        })
                        .catch((err: any) => {
                          setDevServerNotice(`Offline: ${err?.message || 'Could not reach server'}`);
                        });
                    }}
                    style={[
                      styles.pillBtn,
                      {
                        borderColor: theme.colors.outline,
                        backgroundColor: theme.colors.background,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>
                      Test Connection
                    </Text>
                  </Pressable>
                </View>
                {devServerNotice && (
                  <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>
                    {devServerNotice}
                  </Text>
                )}
              </View>
            )}
          </PaperSurface>

          {isDevMode && (
            <PaperSurface style={styles.sectionCard}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                ]}
              >
                Developer · v2 Multiplayer Overrides (__DEV__ Only)
              </Text>
              <Text
                style={[
                  styles.sectionSubline,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                Temporarily unlock gated v2 features in local development builds. Hidden and disabled in tester and release APKs/AABs.
              </Text>

              <View style={styles.rowBetween}>
                <View style={styles.flexText}>
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiSemiBold,
                      fontSize: 14,
                    }}
                  >
                    Shared Trip Capsules (v2)
                  </Text>
                  <Text
                    style={{
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: theme.fonts.ui,
                      fontSize: 12,
                    }}
                  >
                    QR-joined E2EE groups and shared trip magazine export
                  </Text>
                </View>
                <Switch
                  accessibilityLabel="Developer toggle Shared Trip Capsules"
                  value={devSharedTrips}
                  onValueChange={(v) => {
                    haptics.selection();
                    setDevSharedTrips(v);
                    void saveDevFeatureOverride('sharedTripCapsules', v);
                  }}
                  trackColor={{
                    false: theme.colors.surfaceVariant,
                    true: theme.colors.primary,
                  }}
                  thumbColor={theme.colors.surface}
                />
              </View>

              <PaperDivider />

              <View style={styles.rowBetween}>
                <View style={styles.flexText}>
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiSemiBold,
                      fontSize: 14,
                    }}
                  >
                    On-Device Face Matching (v2)
                  </Text>
                  <Text
                    style={{
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: theme.fonts.ui,
                      fontSize: 12,
                    }}
                  >
                    QR face-embedding contact exchange and local-only photo matching
                  </Text>
                </View>
                <Switch
                  accessibilityLabel="Developer toggle On-Device Face Matching"
                  value={devFaceMatch}
                  onValueChange={(v) => {
                    haptics.selection();
                    setDevFaceMatch(v);
                    void saveDevFeatureOverride('onDeviceFaceMatch', v);
                  }}
                  trackColor={{
                    false: theme.colors.surfaceVariant,
                    true: theme.colors.primary,
                  }}
                  thumbColor={theme.colors.surface}
                />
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
  serverInput: {
    minHeight: 44,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
});
