import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useTheme } from '@/src/theme';
import {
  PrimaryButton,
  SecondaryButton,
  NotebookBackground,
  PaperSurface,
} from '@/src/components';
import {
  getBackupStatus,
  triggerManualSync,
  formatBytes,
  BackupStatus,
  exportUserData,
} from '@/src/features/backup';

export default function BackupScreen() {
  const theme = useTheme();
  const router = useRouter();

  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function fetchStatus() {
      try {
        const data = await getBackupStatus();
        if (isMounted) {
          setStatus(data);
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
                  fontFamily: theme.fonts.handwrittenNeat,
                },
              ]}
            >
              Backup & Export
            </Text>
            <View style={styles.backPlaceholder} />
          </View>

          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={theme.colors.primary} />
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
                      Always free, portable, and complete.
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.exportDescription,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Download a full archive of all your diary entries, mood records,
                  places, and media metadata. Delivered directly through your
                  system share sheet.
                </Text>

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
                  <SecondaryButton
                    title={isExporting ? 'Preparing Archive...' : 'Export Journal Backup (JSON)'}
                    onPress={handleExport}
                    disabled={isExporting}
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
});
