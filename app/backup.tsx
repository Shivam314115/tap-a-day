import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Alert,
  Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { format } from 'date-fns';
import { useTheme } from '@/src/theme';
import {
  PrimaryButton,
  SecondaryButton,
  NotebookBackground,
  PaperSurface,
} from '@/src/components';
import { AnimatedPencilLoader } from '@/src/animation';
import {
  getBackupStatus,
  triggerManualSync,
  formatBytes,
  BackupStatus,
  exportUserData,
  restoreUserDataArchive,
  estimateBackupArchiveSize,
  exportFullZipBackup,
  restoreFullZipBackup,
  BackupSizeEstimate,
} from '@/src/features/backup';

export default function BackupScreen() {
  const theme = useTheme();
  const router = useRouter();

  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [sizeEstimate, setSizeEstimate] = useState<BackupSizeEstimate | null>(null);
  const [includeGalleryMedia, setIncludeGalleryMedia] = useState(false);
  const [progress01, setProgress01] = useState(0);
  const [progressStage, setProgressStage] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function fetchStatus() {
      try {
        const [data, estimate] = await Promise.all([
          getBackupStatus(),
          estimateBackupArchiveSize().catch(() => null),
        ]);
        if (isMounted) {
          setStatus(data);
          if (estimate) setSizeEstimate(estimate);
        }
      } catch {
        // Ignore
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }
    void fetchStatus();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSyncNow = async () => {
    setIsSyncing(true);
    try {
      const updated = await triggerManualSync();
      setStatus(updated);
    } catch (err: any) {
      Alert.alert('Sync Notice', err?.message || 'Could not connect to cloud.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRestore = async () => {
    let pickerCacheUri: string | null = null;
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const asset = picked.assets[0];
      pickerCacheUri = asset.uri;
      if ((asset.size ?? 0) > 25 * 1024 * 1024) {
        Alert.alert('Archive is too large', 'Choose a Tap a Day JSON archive under 25 MB.');
        return;
      }
      const contents = await FileSystem.readAsStringAsync(asset.uri);
      Alert.alert(
        'Merge this local archive?',
        'New dates will be added. Dates already on this device will stay unchanged. JSON backups include journal data and media references, not photo, video, or voice file bytes.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Merge archive',
            onPress: () => {
              void (async () => {
                setIsRestoring(true);
                setExportMessage(null);
                try {
                  const result = await restoreUserDataArchive(contents);
                  if (result.success) {
                    setExportMessage(
                      `Restored ${result.importedMemories} ${result.importedMemories === 1 ? 'memory' : 'memories'}; skipped ${result.skippedExistingDates} existing dates.`,
                    );
                  } else {
                    Alert.alert('Restore Notice', result.error || 'Could not restore this archive.');
                  }
                } finally {
                  setIsRestoring(false);
                }
              })();
            },
          },
        ],
      );
    } catch (error) {
      Alert.alert(
        'Restore Notice',
        error instanceof Error ? error.message : 'Could not read the selected archive.',
      );
    } finally {
      if (pickerCacheUri) {
        await FileSystem.deleteAsync(pickerCacheUri, { idempotent: true }).catch(() => {});
      }
    }
  };

  const handleExportZip = async () => {
    setIsExporting(true);
    setExportMessage(null);
    setProgress01(0);
    setProgressStage('Starting full backup...');
    try {
      const result = await exportFullZipBackup({
        includeGalleryMedia,
        onProgress: (p, stage) => {
          setProgress01(p);
          setProgressStage(stage);
        },
      });
      if (result.success) {
        setExportMessage(
          `Full ZIP backup ready! ${result.memoryCount} memories & ${result.bundledMediaCount} media files (${formatBytes(result.totalBytes)}).`,
        );
      } else {
        Alert.alert('Export Notice', result.error || 'Failed to export ZIP backup.');
      }
    } catch (err: any) {
      Alert.alert('Export Notice', err?.message || 'Failed to export ZIP backup.');
    } finally {
      setIsExporting(false);
      setProgressStage(null);
    }
  };

  const handleRestoreZip = async () => {
    let pickerCacheUri: string | null = null;
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/zip', 'application/x-zip-compressed', '*/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const asset = picked.assets[0];
      pickerCacheUri = asset.uri;

      setIsRestoring(true);
      setExportMessage(null);
      setProgress01(0);
      setProgressStage('Checking backup integrity...');
      const result = await restoreFullZipBackup(asset.uri, {
        onProgress: (p, stage) => {
          setProgress01(p);
          setProgressStage(stage);
        },
      });
      if (result.success) {
        setExportMessage(
          `Verified & restored ${result.importedMemories} memories and ${result.restoredMediaFiles} media files (skipped ${result.skippedExistingDates} existing dates).`,
        );
        const refreshed = await getBackupStatus();
        setStatus(refreshed);
      } else {
        Alert.alert('Restore Notice', result.error || 'Could not verify or restore this ZIP backup.');
      }
    } catch (error) {
      Alert.alert(
        'Restore Notice',
        error instanceof Error ? error.message : 'Could not read the selected ZIP archive.',
      );
    } finally {
      setIsRestoring(false);
      setProgressStage(null);
      if (pickerCacheUri) {
        await FileSystem.deleteAsync(pickerCacheUri, { idempotent: true }).catch(() => {});
      }
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    setExportMessage(null);
    try {
      const result = await exportUserData();
      if (result.success) {
        setExportMessage(
          `Export completed! Archived ${result.memoryCount} ${result.memoryCount === 1 ? 'memory' : 'memories'}.`,
        );
      } else {
        Alert.alert('Export Notice', result.error || 'Failed to export memories.');
      }
    } catch (err: any) {
      Alert.alert('Export Notice', err?.message || 'Failed to export memories.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <NotebookBackground variant="plainPaper">
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.headerRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back to settings"
              onPress={() => router.back()}
              style={({ pressed }) => [
                styles.backButton,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.full,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Ionicons
                name="chevron-back"
                size={20}
                color={theme.colors.onSurface}
              />
            </Pressable>
            <Text
              style={[
                styles.screenTitle,
                {
                  color: theme.colors.onSurface,
                  fontFamily: theme.fonts.uiBold,
                },
              ]}
            >
              Backup & Export
            </Text>
            <View style={styles.backPlaceholder} />
          </View>

          {isLoading ? (
            <View style={styles.loadingContainer}>
              <AnimatedPencilLoader color={theme.colors.primary} label="Inspecting local folder..." />
            </View>
          ) : (
            <>
              {/* Local Storage Usage Card */}
              <PaperSurface style={styles.card}>
                <View style={styles.cardHeader}>
                  <View
                    style={[
                      styles.iconCircle,
                      {
                        backgroundColor: theme.colors.surfaceVariant,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.full,
                      },
                    ]}
                  >
                    <Ionicons
                      name="folder-open-outline"
                      size={22}
                      color={theme.colors.notebook.violet}
                    />
                  </View>
                  <View style={styles.cardHeaderText}>
                    <Text
                      style={[
                        styles.cardTitle,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      On-Device Media Folder
                    </Text>
                    <Text
                      style={[
                        styles.cardSubtitle,
                        { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      {formatBytes(status?.usedBytes ?? 0)} stored privately in app folder
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.statsGrid,
                    {
                      borderTopColor: theme.colors.notebook.notebookBlue,
                      borderBottomColor: theme.colors.notebook.notebookBlue,
                    },
                  ]}
                >
                  <View style={styles.statItem}>
                    <Text
                      style={[
                        styles.statNumber,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      {status?.memoryCount ?? 0}
                    </Text>
                    <Text
                      style={[
                        styles.statLabel,
                        { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      Memories
                    </Text>
                  </View>

                  <View style={styles.statItem}>
                    <Text
                      style={[
                        styles.statNumber,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      {status?.photoCount ?? 0}
                    </Text>
                    <Text
                      style={[
                        styles.statLabel,
                        { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      Photos
                    </Text>
                  </View>

                  <View style={styles.statItem}>
                    <Text
                      style={[
                        styles.statNumber,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      {status?.videoCount ?? 0}
                    </Text>
                    <Text
                      style={[
                        styles.statLabel,
                        { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      Videos
                    </Text>
                  </View>

                  <View style={styles.statItem}>
                    <Text
                      style={[
                        styles.statNumber,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      {status?.voiceCount ?? 0}
                    </Text>
                    <Text
                      style={[
                        styles.statLabel,
                        { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      Voice
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.gentlePlanNotice,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Captured photos ({formatBytes(status?.photosBytes ?? 0)}), videos ({formatBytes(status?.videosBytes ?? 0)}), and voice notes ({formatBytes(status?.voiceBytes ?? 0)}) stay in Tap a Day&apos;s folder. Gallery links ({status?.galleryLinkedCount ?? 0}) reference originals without copying.
                </Text>
              </PaperSurface>

              {/* Future Paid Cloud Sync Tier Card */}
              <PaperSurface style={styles.card}>
                <View style={styles.cardHeader}>
                  <View
                    style={[
                      styles.iconCircle,
                      {
                        backgroundColor: theme.colors.surfaceVariant,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.full,
                      },
                    ]}
                  >
                    <Ionicons
                      name={
                        status?.cloudSyncEnabled
                          ? 'cloud-done-outline'
                          : 'cloud-offline-outline'
                      }
                      size={22}
                      color={theme.colors.primary}
                    />
                  </View>
                  <View style={styles.cardHeaderText}>
                    <Text
                      style={[
                        styles.cardTitle,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      Cloud Sync Tier
                    </Text>
                    <Text
                      style={[
                        styles.cardSubtitle,
                        { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      {status?.cloudSyncEnabled
                        ? isSyncing
                          ? 'Syncing with cloud...'
                          : `${status.pendingSyncCount} changes waiting to sync`
                        : 'Paid Cloud Backup — Coming Soon'}
                    </Text>
                  </View>
                </View>

                {status?.cloudSyncEnabled ? (
                  <>
                    <View style={styles.detailRow}>
                      <Text
                        style={[
                          styles.detailLabel,
                          { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                        ]}
                      >
                        Last sync:
                      </Text>
                      <Text
                        style={[
                          styles.detailValue,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                        ]}
                      >
                        {status?.lastSyncAt
                          ? format(new Date(status.lastSyncAt), 'MMM d, yyyy h:mm a')
                          : 'Not synced yet'}
                      </Text>
                    </View>

                    <View style={styles.buttonWrapper}>
                      <PrimaryButton
                        title={isSyncing ? 'Syncing...' : 'Sync Now'}
                        onPress={handleSyncNow}
                        disabled={isSyncing}
                      />
                    </View>
                  </>
                ) : (
                  <Text
                    style={[
                      styles.gentlePlanNotice,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    Your memories are saved locally on this device right now. An optional Paid Cloud Tier is planned so subscribers can also sync and back up memories across devices.
                  </Text>
                )}
              </PaperSurface>

              {/* Export Everything Card */}
              <PaperSurface style={styles.card}>
                <View style={styles.cardHeader}>
                  <View
                    style={[
                      styles.iconCircle,
                      {
                        backgroundColor: theme.colors.surfaceVariant,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.full,
                      },
                    ]}
                  >
                    <Ionicons
                      name="download-outline"
                      size={22}
                      color={theme.colors.primary}
                    />
                  </View>
                  <View style={styles.cardHeaderText}>
                    <Text
                      style={[
                        styles.cardTitle,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      Export Your Data
                    </Text>
                    <Text
                      style={[
                        styles.cardSubtitle,
                        { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      Optional local JSON backup
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.exportDescription,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Full ZIP backups include your journal data, all private app-folder media, and a SHA-256 manifest so restoring on another device relinks photos, videos, and voice notes automatically.
                </Text>

                {sizeEstimate && (
                  <View style={styles.detailRow}>
                    <Text
                      style={[
                        styles.detailLabel,
                        { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      Estimated ZIP size:
                    </Text>
                    <Text
                      style={[
                        styles.detailValue,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      {formatBytes(
                        includeGalleryMedia
                          ? sizeEstimate.totalWithGalleryMediaBytes
                          : sizeEstimate.totalWithAppMediaBytes,
                      )}
                    </Text>
                  </View>
                )}

                {(status?.galleryLinkedCount ?? 0) > 0 || (sizeEstimate?.galleryMediaCount ?? 0) > 0 ? (
                  <View style={styles.galleryToggleRow}>
                    <View style={styles.galleryToggleText}>
                      <Text
                        style={[
                          styles.detailValue,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        Copy Gallery-referenced files into archive
                      </Text>
                      <Text
                        style={[
                          styles.cardSubtitle,
                          { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                        ]}
                      >
                        Adds {sizeEstimate?.galleryMediaCount ?? status?.galleryLinkedCount ?? 0} linked gallery item(s) ({formatBytes(sizeEstimate?.galleryMediaBytes ?? 0)})
                      </Text>
                    </View>
                    <Switch
                      accessibilityLabel="Copy Gallery-referenced files into backup archive"
                      value={includeGalleryMedia}
                      onValueChange={setIncludeGalleryMedia}
                      trackColor={{
                        false: theme.colors.surfaceVariant,
                        true: theme.colors.primary,
                      }}
                      thumbColor={theme.colors.surface}
                    />
                  </View>
                ) : null}

                {progressStage ? (
                  <View style={styles.progressWrap}>
                    <View
                      style={[
                        styles.progressTrack,
                        { backgroundColor: theme.colors.surfaceVariant },
                      ]}
                    >
                      <View
                        style={[
                          styles.progressFill,
                          {
                            backgroundColor: theme.colors.primary,
                            width: `${Math.round(progress01 * 100)}%`,
                          },
                        ]}
                      />
                    </View>
                    <Text
                      style={[
                        styles.cardSubtitle,
                        { color: theme.colors.primary, fontFamily: theme.fonts.uiMedium },
                      ]}
                    >
                      {progressStage} ({Math.round(progress01 * 100)}%)
                    </Text>
                  </View>
                ) : null}

                {exportMessage ? (
                  <View
                    style={[
                      styles.messageBanner,
                      {
                        backgroundColor: theme.colors.notebook.softGreen,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={theme.colors.notebook.ink}
                      style={styles.messageIcon}
                    />
                    <Text
                      style={[
                        styles.messageText,
                        { color: theme.colors.notebook.ink, fontFamily: theme.fonts.uiMedium },
                      ]}
                    >
                      {exportMessage}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.buttonWrapper}>
                  <PrimaryButton
                    title={isExporting ? 'Building Full Backup...' : 'Export Full Backup (.zip)'}
                    onPress={() => void handleExportZip()}
                    disabled={isExporting || isRestoring}
                    loading={isExporting}
                  />
                  <SecondaryButton
                    title={isRestoring ? 'Restoring Archive...' : 'Restore Full Backup (.zip)'}
                    onPress={() => void handleRestoreZip()}
                    disabled={isRestoring || isExporting}
                  />
                  <SecondaryButton
                    title={isExporting ? 'Preparing Archive...' : 'Export Journal Backup (JSON)'}
                    onPress={handleExport}
                    disabled={isExporting || isRestoring}
                  />
                  <SecondaryButton
                    title={isRestoring ? 'Restoring Archive...' : 'Restore from JSON Archive'}
                    onPress={() => void handleRestore()}
                    disabled={isRestoring || isExporting}
                  />
                </View>
              </PaperSurface>
            </>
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
  scrollContent: {
    padding: 18,
    paddingBottom: 48,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  backButton: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPlaceholder: {
    width: 40,
  },
  screenTitle: {
    fontSize: 26,
    lineHeight: 32,
  },
  loadingContainer: {
    paddingVertical: 64,
    alignItems: 'center',
  },
  card: {
    padding: 18,
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardHeaderText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 17,
  },
  cardSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  detailLabel: {
    fontSize: 13,
  },
  detailValue: {
    fontSize: 13,
  },
  buttonWrapper: {
    gap: 10,
    marginTop: 4,
  },
  progressBarTrack: {
    height: 10,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 14,
  },
  progressBarFill: {
    height: '100%',
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    marginBottom: 12,
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 18,
  },
  statLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  gentlePlanNotice: {
    fontSize: 12,
    lineHeight: 18,
  },
  exportDescription: {
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 14,
  },
  messageBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  messageIcon: {
    marginRight: 8,
  },
  messageText: {
    fontSize: 13,
    flex: 1,
  },
  galleryToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  galleryToggleText: {
    flex: 1,
  },
  progressWrap: {
    gap: 6,
    marginBottom: 14,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
});
