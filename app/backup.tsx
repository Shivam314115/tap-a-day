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
import { PrimaryButton, SecondaryButton } from '@/src/components';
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
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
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
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons
              name="chevron-back"
              size={22}
              color={theme.colors.onSurface}
            />
          </Pressable>
          <Text
            style={[
              styles.screenTitle,
              { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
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
            {/* Cloud Sync Status Card */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.lg,
                },
              ]}
            >
              <View style={styles.cardHeader}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: theme.colors.surfaceVariant },
                  ]}
                >
                  <Ionicons
                    name={
                      (status?.pendingSyncCount ?? 0) === 0
                        ? 'cloud-done-outline'
                        : 'cloud-upload-outline'
                    }
                    size={24}
                    color={theme.colors.primary}
                  />
                </View>
                <View style={styles.cardHeaderText}>
                  <Text
                    style={[
                      styles.cardTitle,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    Cloud Backup
                  </Text>
                  <Text
                    style={[
                      styles.cardSubtitle,
                      {
                        color: theme.colors.onSurfaceMuted,
                        fontFamily: 'Inter_400Regular',
                      },
                    ]}
                  >
                    {isSyncing
                      ? 'Syncing with cloud...'
                      : (status?.pendingSyncCount ?? 0) === 0
                        ? 'All memories safely backed up'
                        : `${status?.pendingSyncCount} changes waiting to sync`}
                  </Text>
                </View>
              </View>

              <View style={styles.detailRow}>
                <Text
                  style={[
                    styles.detailLabel,
                    { color: theme.colors.onSurfaceMuted },
                  ]}
                >
                  Last sync:
                </Text>
                <Text
                  style={[
                    styles.detailValue,
                    { color: theme.colors.onSurface, fontFamily: 'Inter_500Medium' },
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
            </View>

            {/* Storage Usage Card (T12.2 AC: numbers match DB) */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.lg,
                },
              ]}
            >
              <View style={styles.cardHeader}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: theme.colors.surfaceVariant },
                  ]}
                >
                  <Ionicons
                    name="pie-chart-outline"
                    size={24}
                    color={theme.colors.primary}
                  />
                </View>
                <View style={styles.cardHeaderText}>
                  <Text
                    style={[
                      styles.cardTitle,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    Storage Usage
                  </Text>
                  <Text
                    style={[
                      styles.cardSubtitle,
                      {
                        color: theme.colors.onSurfaceMuted,
                        fontFamily: 'Inter_400Regular',
                      },
                    ]}
                  >
                    {formatBytes(status?.usedBytes ?? 0)} of{' '}
                    {formatBytes(status?.limitBytes ?? 0)} used (
                    {status?.percentUsed ?? 0}%)
                  </Text>
                </View>
              </View>

              {/* Progress Bar */}
              <View
                accessibilityRole="progressbar"
                accessibilityLabel={`Storage usage: ${formatBytes(
                  status?.usedBytes ?? 0,
                )} of ${formatBytes(status?.limitBytes ?? 0)} used`}
                accessibilityValue={{
                  min: 0,
                  max: 100,
                  now: status?.percentUsed ?? 0,
                }}
                style={[
                  styles.progressBarTrack,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderRadius: theme.radii.full,
                  },
                ]}
              >
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      backgroundColor: theme.colors.primary,
                      borderRadius: theme.radii.full,
                      width: `${Math.max(2, Math.min(100, status?.percentUsed ?? 0))}%`,
                    },
                  ]}
                />
              </View>

              {/* Breakdown stats */}
              <View style={styles.statsGrid}>
                <View style={styles.statItem}>
                  <Text
                    style={[
                      styles.statNumber,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    {status?.photoCount ?? 0}
                  </Text>
                  <Text
                    style={[
                      styles.statLabel,
                      { color: theme.colors.onSurfaceMuted },
                    ]}
                  >
                    Photos
                  </Text>
                </View>

                <View style={styles.statItem}>
                  <Text
                    style={[
                      styles.statNumber,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    {status?.memoryCount ?? 0}
                  </Text>
                  <Text
                    style={[
                      styles.statLabel,
                      { color: theme.colors.onSurfaceMuted },
                    ]}
                  >
                    Memories
                  </Text>
                </View>

                <View style={styles.statItem}>
                  <Text
                    style={[
                      styles.statNumber,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    Free
                  </Text>
                  <Text
                    style={[
                      styles.statLabel,
                      { color: theme.colors.onSurfaceMuted },
                    ]}
                  >
                    Tier Plan
                  </Text>
                </View>
              </View>

              <Text
                style={[
                  styles.gentlePlanNotice,
                  { color: theme.colors.onSurfaceMuted },
                ]}
              >
                Free plan includes 1 GB of photo storage. Over-limit blocks only
                new photos with a gentle note; existing memories are never touched.
              </Text>
            </View>

            {/* Export Everything Card (T12.3) */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.lg,
                },
              ]}
            >
              <View style={styles.cardHeader}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: theme.colors.surfaceVariant },
                  ]}
                >
                  <Ionicons
                    name="download-outline"
                    size={24}
                    color={theme.colors.primary}
                  />
                </View>
                <View style={styles.cardHeaderText}>
                  <Text
                    style={[
                      styles.cardTitle,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    Export Your Data
                  </Text>
                  <Text
                    style={[
                      styles.cardSubtitle,
                      {
                        color: theme.colors.onSurfaceMuted,
                        fontFamily: 'Inter_400Regular',
                      },
                    ]}
                  >
                    Always free, portable, and complete.
                  </Text>
                </View>
              </View>

              <Text
                style={[
                  styles.exportDescription,
                  { color: theme.colors.onSurface },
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
                      backgroundColor: theme.colors.surfaceVariant,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.md,
                    },
                  ]}
                >
                  <Ionicons
                    name="checkmark-circle"
                    size={18}
                    color={theme.colors.primary}
                    style={styles.messageIcon}
                  />
                  <Text
                    style={[
                      styles.messageText,
                      { color: theme.colors.onSurface },
                    ]}
                  >
                    {exportMessage}
                  </Text>
                </View>
              ) : null}

              <View style={styles.buttonWrapper}>
                <SecondaryButton
                  title={isExporting ? 'Preparing Archive...' : 'Export Everything (JSON / ZIP)'}
                  onPress={handleExport}
                  disabled={isExporting}
                />
              </View>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  backButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  screenTitle: {
    fontSize: 22,
  },
  backPlaceholder: {
    width: 44,
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    borderWidth: 1,
    padding: 20,
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  cardHeaderText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 17,
    marginBottom: 2,
  },
  cardSubtitle: {
    fontSize: 13,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  detailLabel: {
    fontSize: 13,
  },
  detailValue: {
    fontSize: 13,
  },
  buttonWrapper: {
    marginTop: 8,
  },
  progressBarTrack: {
    height: 10,
    width: '100%',
    overflow: 'hidden',
    marginBottom: 16,
  },
  progressBarFill: {
    height: '100%',
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(128, 128, 128, 0.15)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(128, 128, 128, 0.15)',
    marginBottom: 14,
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 18,
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 12,
  },
  gentlePlanNotice: {
    fontSize: 12,
    lineHeight: 17,
  },
  exportDescription: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  messageBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  messageIcon: {
    marginRight: 8,
  },
  messageText: {
    fontSize: 13,
    flex: 1,
  },
});
