import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Switch,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  useTheme,
  useThemeController,
  useJournalFont,
  ThemeMode,
} from '@/src/theme';
import {
  SecondaryButton,
  NotebookBackground,
  PaperSurface,
  PaperDivider,
} from '@/src/components';
import { AnimatedNotebookEntrance } from '@/src/animation';
import { haptics } from '@/src/platform/haptics';
import {
  useAuthStore,
  useAppLockStore,
  SECURE_KEY_PIN_HASH,
  SECURE_KEY_LOCK_CONFIGURED,
} from '@/src/features/auth';
import { profileRepository } from '@/src/features/profile';
import { useNotificationStore } from '@/src/features/notifications';
import { deleteAccount } from '@/src/features/backup';
import { imagePicker, secureStore } from '@/src/platform';
import { useAiSettingsStore } from '@/src/features/aiActions/aiSettingsStore';
import { isFeatureEnabled } from '@/src/config/features';
import { isPaperSoundMuted, setPaperSoundMuted } from '@/src/features/capture';
import { useTelemetryStore } from '@/src/features/diagnostics';
import {
  deleteAllFaceMatchData,
  listFaceContacts,
} from '@/src/features/faceMatch/faceMatchService';

interface ReminderPreset {
  id: string;
  label: string;
  timeStr: string;
  hour: number;
  minute: number;
}

const REMINDER_PRESETS: ReminderPreset[] = [
  { id: 'morning', label: 'Morning', timeStr: '9:00 AM', hour: 9, minute: 0 },
  { id: 'afternoon', label: 'Afternoon', timeStr: '2:00 PM', hour: 14, minute: 0 },
  { id: 'evening', label: 'Evening', timeStr: '8:00 PM', hour: 20, minute: 0 },
  { id: 'night', label: 'Night', timeStr: '10:00 PM', hour: 22, minute: 0 },
];

export default function SettingsScreen() {
  const theme = useTheme();
  const { mode: themeMode, setMode: setThemeMode } = useThemeController();
  const journalFont = useJournalFont();
  const router = useRouter();
  const { user, signOut } = useAuthStore();
  const { smartFeaturesEnabled, setSmartFeaturesEnabled, loadSettings } = useAiSettingsStore();
  const {
    preferredTime,
    dailyPromptEnabled,
    loadPreferences,
    saveReminderPreference,
  } = useNotificationStore();

  const [displayName, setDisplayName] = useState<string>('Journal Keeper');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState('');
  const [appLockEnabled, setAppLockEnabled] = useState(false);

  const [isDeleteModalVisible, setIsDeleteModalVisible] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [paperMuted, setPaperMuted] = useState(false);
  const [decoyPinInput, setDecoyPinInput] = useState('');
  const { hasDecoyPin, activeVault, setupDecoyPin, removeDecoyPin } = useAppLockStore();
  const { telemetryEnabled, setTelemetryEnabled } = useTelemetryStore();
  const cloudAccountEnabled = isFeatureEnabled('cloudAccount');
  const faceMatchEnabled = isFeatureEnabled('onDeviceFaceMatch');
  const [faceContactsCount, setFaceContactsCount] = useState(0);

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      const effectiveUserId = user?.id || 'local-user';
      const { data } = await profileRepository.getProfile(effectiveUserId);
      const configured = await secureStore.getItem(SECURE_KEY_LOCK_CONFIGURED);
      const isConfigured = configured === 'true' || useAppLockStore.getState().isConfigured;
      if (isMounted) {
        if (data?.display_name) setDisplayName(data.display_name);
        if (data?.avatar_url) setAvatarUrl(data.avatar_url);
        if (data?.theme_mode) {
          setThemeMode(data.theme_mode as any);
        }
        setAppLockEnabled(isConfigured || Boolean(data?.lock_enabled));
      }
      await loadPreferences(effectiveUserId);
      await loadSettings();
      const muted = await isPaperSoundMuted().catch(() => false);
      const faceList = await listFaceContacts().catch(() => []);
      if (isMounted) {
        setPaperMuted(muted);
        setFaceContactsCount(faceList.length);
      }
    }
    void loadData();
    return () => {
      isMounted = false;
    };
  }, [user?.id, loadPreferences, loadSettings, setThemeMode]);

  const handleSelectTheme = async (newMode: ThemeMode) => {
    setThemeMode(newMode);
    await profileRepository.updateProfile(user?.id || 'local-user', {
      theme_mode: newMode,
    });
  };

  const handlePickAvatar = async () => {
    try {
      const result = await imagePicker.launchImageLibraryAsync();
      if (result?.uri) {
        setAvatarUrl(result.uri);
        await profileRepository.updateProfile(user?.id || 'local-user', {
          avatar_url: result.uri,
        });
      }
    } catch {
      // Ignored
    }
  };

  const handleSaveName = async () => {
    const trimmed = tempName.trim();
    if (!trimmed) {
      setIsEditingName(false);
      return;
    }
    setDisplayName(trimmed);
    setIsEditingName(false);
    await profileRepository.updateProfile(user?.id || 'local-user', {
      display_name: trimmed,
    });
  };

  const handleToggleReminder = async (enabled: boolean) => {
    const userId = user?.id || 'local-user';
    const parts = preferredTime.split(':');
    const hour = parseInt(parts[0] || '20', 10);
    const minute = parseInt(parts[1] || '0', 10);
    await saveReminderPreference(userId, hour, minute, enabled);
  };

  const handleSelectReminderPreset = async (preset: ReminderPreset) => {
    const userId = user?.id || 'local-user';
    await saveReminderPreference(userId, preset.hour, preset.minute, true);
  };

  const handleToggleLock = async (enabled: boolean) => {
    const effectiveUserId = user?.id || 'local-user';
    if (!enabled) {
      setAppLockEnabled(false);
      await useAppLockStore.getState().resetLock();
      await profileRepository.updateProfile(effectiveUserId, { lock_enabled: false });
    } else {
      const pinHash = await secureStore.getItem(SECURE_KEY_PIN_HASH);
      if (!pinHash) {
        router.push('/(onboarding)/lock-setup' as any);
        return;
      }
      await secureStore.setItem(SECURE_KEY_LOCK_CONFIGURED, 'true');
      useAppLockStore.setState({ isConfigured: true, isLocked: false });
      setAppLockEnabled(true);
      await profileRepository.updateProfile(effectiveUserId, { lock_enabled: true });
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace('/(auth)/welcome' as any);
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmationText.trim().toUpperCase() !== 'DELETE') {
      Alert.alert('Notice', 'Please type DELETE exactly to confirm deletion.');
      return;
    }

    setIsDeleting(true);
    try {
      const result = await deleteAccount('DELETE');
      if (result.success) {
        setIsDeleteModalVisible(false);
        router.replace((cloudAccountEnabled ? '/(auth)/welcome' : '/') as any);
      } else {
        Alert.alert('Notice', result.error || 'Failed to delete account.');
      }
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Failed to delete account.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <NotebookBackground variant="plainPaper">
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Screen Header */}
          <View style={styles.topHeaderBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              style={styles.backBtn}
            >
              <Ionicons name="arrow-back" size={22} color={theme.colors.onSurface} />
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
              Settings
            </Text>
          </View>
          <PaperDivider />

          {/* Paper-framed Profile Card */}
          <PaperSurface style={styles.sectionCard}>
            <View style={styles.profileRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Change profile avatar"
                onPress={handlePickAvatar}
                style={[
                  styles.avatarFrame,
                  theme.shadows.paper,
                  {
                    backgroundColor: theme.colors.notebook.polaroidFrame,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                  },
                ]}
              >
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
                ) : (
                  <Ionicons
                    name="person-outline"
                    size={26}
                    color={theme.colors.notebook.violet}
                  />
                )}
                <View
                  style={[
                    styles.avatarBadge,
                    {
                      backgroundColor: theme.colors.primary,
                      borderColor: theme.colors.surface,
                      borderRadius: theme.radii.full,
                    },
                  ]}
                >
                  <Ionicons name="camera" size={10} color={theme.colors.onPrimary} />
                </View>
              </Pressable>

              <View style={styles.profileInfo}>
                <Text
                  style={[
                    styles.profileName,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  {displayName}
                </Text>
                <Text
                  style={[
                    styles.profileEmail,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  {cloudAccountEnabled ? (user?.email || 'Signed in privately') : 'Stored locally on this device'}
                </Text>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit display name"
                onPress={() => {
                  setTempName(displayName);
                  setIsEditingName(true);
                }}
                style={({ pressed }) => [
                  styles.editButton,
                  {
                    backgroundColor: theme.colors.background,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="pencil-outline"
                  size={16}
                  color={theme.colors.primary}
                />
              </Pressable>
            </View>
          </PaperSurface>

          {/* Section: Appearance (Theme + Handwriting Font) */}
          <PaperSurface style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <Ionicons
                name="color-palette-outline"
                size={18}
                color={theme.colors.primary}
                style={styles.sectionIcon}
              />
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                ]}
              >
                Appearance
              </Text>
            </View>
            <Text
              style={[
                styles.sectionDescription,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Choose light paper, night notebook, or follow system settings.
            </Text>

            <View style={styles.presetsRow}>
              {(
                [
                  { id: 'light', label: 'Light', icon: 'sunny-outline' },
                  { id: 'dark', label: 'Dark', icon: 'moon-outline' },
                  { id: 'system', label: 'System', icon: 'phone-portrait-outline' },
                ] as const
              ).map((item) => {
                const isSelected = themeMode === item.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Switch theme to ${item.label}`}
                    onPress={() => void handleSelectTheme(item.id)}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: isSelected
                          ? theme.colors.primary
                          : theme.colors.background,
                        borderColor: isSelected
                          ? theme.colors.inkOutline
                          : theme.colors.outline,
                        borderRadius: theme.radii.sm,
                        flexDirection: 'row',
                        gap: 6,
                      },
                    ]}
                  >
                    <Ionicons
                      name={item.icon}
                      size={15}
                      color={
                        isSelected ? theme.colors.onPrimary : theme.colors.onSurface
                      }
                    />
                    <Text
                      style={[
                        styles.presetChipText,
                        {
                          color: isSelected
                            ? theme.colors.onPrimary
                            : theme.colors.onSurface,
                          fontFamily: theme.fonts.uiSemiBold,
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Default Journal Font Picker */}
            <PaperDivider />
            <Text
              style={[
                styles.subLabel,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
              ]}
            >
              Default Journal Handwriting
            </Text>
            <View style={styles.presetsRow}>
              {journalFont.options.map((opt) => {
                const isSelected = journalFont.id === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Set default journal font to ${opt.label}`}
                    onPress={() => {
                      haptics.selection();
                      void journalFont.setJournalFont(opt.id);
                    }}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: isSelected
                          ? theme.colors.notebook.violet
                          : theme.colors.background,
                        borderColor: isSelected
                          ? theme.colors.inkOutline
                          : theme.colors.outline,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.fontPreviewChipText,
                        {
                          color: isSelected
                            ? theme.colors.onPrimary
                            : theme.colors.onSurface,
                          fontFamily: opt.fontFamily,
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <AnimatedNotebookEntrance triggerKey={journalFont.id} translateY={4}>
              <Text
                style={{
                  marginTop: 10,
                  fontSize: 15,
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: journalFont.fontFamily,
                }}
              >
                Sample journal line: Today held something worth remembering.
              </Text>
            </AnimatedNotebookEntrance>

            <PaperDivider />
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.subLabel, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium, marginBottom: 0 }]}>
                Mute Page-Turn Paper Sound
              </Text>
              <Switch
                accessibilityLabel="Mute paper page-turn sound"
                value={paperMuted}
                onValueChange={(v) => {
                  haptics.selection();
                  setPaperMuted(v);
                  void setPaperSoundMuted(v);
                }}
                trackColor={{ false: theme.colors.surfaceVariant, true: theme.colors.primary }}
                thumbColor={theme.colors.surface}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Aesthetic Packs and Studio"
              onPress={() => router.push('/capture-hub' as any)}
              style={({ pressed }) => [
                styles.navLinkRow,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[styles.navLinkText, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold }]}>
                Aesthetic Packs &amp; Ambient Studio
              </Text>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.primary} />
            </Pressable>

            {isFeatureEnabled('shareSheetInbox') && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Share and Screenshot Inbox"
                onPress={() => router.push('/inbox' as any)}
                style={({ pressed }) => [
                  styles.navLinkRow,
                  {
                    backgroundColor: theme.colors.background,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                    marginTop: 8,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Text style={[styles.navLinkText, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold }]}>
                  Share &amp; Screenshot Inbox
                </Text>
                <Ionicons name="chevron-forward" size={18} color={theme.colors.primary} />
              </Pressable>
            )}
          </PaperSurface>

          {/* Section: Reminders */}
          <PaperSurface style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionTitleRow}>
                <Ionicons
                  name="notifications-outline"
                  size={18}
                  color={theme.colors.primary}
                  style={styles.sectionIcon}
                />
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Daily Gentle Reminder
                </Text>
              </View>
              <Switch
                accessibilityLabel="Toggle daily gentle reminder"
                value={dailyPromptEnabled}
                onValueChange={handleToggleReminder}
                trackColor={{
                  false: theme.colors.surfaceVariant,
                  true: theme.colors.primary,
                }}
                thumbColor={theme.colors.surface}
              />
            </View>

            <Text
              style={[
                styles.sectionDescription,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              At most one gentle nudge a day. Reminders encourage, they never guilt
              or pressure.
            </Text>

            {dailyPromptEnabled ? (
              <View style={styles.presetsRow}>
                {REMINDER_PRESETS.map((preset) => {
                  const hourStr = preset.hour.toString().padStart(2, '0');
                  const isSelected = preferredTime.startsWith(hourStr);
                  return (
                    <Pressable
                      key={preset.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Set reminder to ${preset.label} at ${preset.timeStr}`}
                      onPress={() => handleSelectReminderPreset(preset)}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: isSelected
                            ? theme.colors.primary
                            : theme.colors.background,
                          borderColor: isSelected
                            ? theme.colors.inkOutline
                            : theme.colors.outline,
                          borderRadius: theme.radii.sm,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          {
                            color: isSelected
                              ? theme.colors.onPrimary
                              : theme.colors.onSurface,
                            fontFamily: theme.fonts.uiSemiBold,
                          },
                        ]}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </PaperSurface>

          {/* Section: Privacy and App Lock */}
          <PaperSurface style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionTitleRow}>
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={theme.colors.notebook.violet}
                  style={styles.sectionIcon}
                />
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  App Lock (PIN)
                </Text>
              </View>
              <Switch
                accessibilityLabel="Toggle app lock"
                value={appLockEnabled}
                onValueChange={handleToggleLock}
                trackColor={{
                  false: theme.colors.surfaceVariant,
                  true: theme.colors.primary,
                }}
                thumbColor={theme.colors.surface}
              />
            </View>

            <Text
              style={[
                styles.sectionDescription,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Require PIN or biometrics whenever Tap a Day opens or returns from
              the background.
            </Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change security PIN"
              onPress={() => {
                router.push('/(auth)/set-pin' as any);
              }}
              style={({ pressed }) => [
                styles.navLinkRow,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.navLinkText,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                Set or Change PIN
              </Text>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.primary} />
            </Pressable>

            {isFeatureEnabled('hiddenVaultDecoy') && (
              <>
                <PaperDivider />
                <Text style={[styles.subLabel, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold }]}>
                  Hidden Vault · Decoy PIN ({activeVault === 'decoy' ? 'Decoy Vault Active' : hasDecoyPin ? 'Configured' : 'Not set'})
                </Text>
                <Text style={[styles.sectionDescription, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                  Entering the decoy PIN opens a separate empty journal namespace without loading real entries. Protects against casual or coerced unlock; does not encrypt local SQLite files against root/forensic extraction.
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <TextInput
                    accessibilityLabel="4-digit decoy PIN"
                    value={decoyPinInput}
                    onChangeText={(t) => setDecoyPinInput(t.replace(/[^0-9]/g, '').slice(0, 4))}
                    placeholder="4-digit Decoy PIN"
                    placeholderTextColor={theme.colors.onSurfaceMuted}
                    keyboardType="number-pad"
                    secureTextEntry
                    maxLength={4}
                    style={[
                      styles.textInput,
                      {
                        flex: 1,
                        marginBottom: 0,
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.outline,
                        color: theme.colors.onSurface,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Save decoy PIN"
                    onPress={() =>
                      void setupDecoyPin(decoyPinInput).then((res) => {
                        if (!res.success) {
                          Alert.alert('Decoy Vault', res.error || 'Could not configure decoy PIN.');
                        } else {
                          setDecoyPinInput('');
                          Alert.alert('Decoy Vault', 'Decoy PIN saved with salted hash.');
                        }
                      })
                    }
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 14,
                      borderRadius: theme.radii.sm,
                      backgroundColor: theme.colors.primary,
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>
                      Save
                    </Text>
                  </Pressable>
                  {hasDecoyPin && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Remove decoy PIN"
                      onPress={() => void removeDecoyPin()}
                      style={{
                        minHeight: 44,
                        paddingHorizontal: 12,
                        borderRadius: theme.radii.sm,
                        borderWidth: 1,
                        borderColor: theme.colors.danger,
                        justifyContent: 'center',
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ color: theme.colors.danger, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>
                        Clear
                      </Text>
                    </Pressable>
                  )}
                </View>
              </>
            )}
          </PaperSurface>

          {/* Section: Privacy-Safe Diagnostics */}
          <PaperSurface style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionTitleRow}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={18}
                  color={theme.colors.primary}
                  style={styles.sectionIcon}
                />
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Privacy-Safe Diagnostics
                </Text>
              </View>
              <Switch
                accessibilityLabel="Toggle anonymous crash and milestone diagnostics"
                value={telemetryEnabled}
                onValueChange={(next) => {
                  haptics.selection();
                  void setTelemetryEnabled(next);
                }}
                trackColor={{
                  false: theme.colors.surfaceVariant,
                  true: theme.colors.primary,
                }}
                thumbColor={theme.colors.surface}
              />
            </View>
            <Text
              style={[
                styles.sectionDescription,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Optional stripped crash reports &amp; 3 anonymous milestones (never logs entry text, dates, file paths, or locations).
            </Text>
          </PaperSurface>

          {/* Section: Backup and Export */}
          <PaperSurface style={styles.sectionCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Backup and Export screen"
              onPress={() => router.push('/backup' as any)}
              style={({ pressed }) => [
                styles.navLinkRowStandalone,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <View style={styles.sectionTitleRow}>
                <Ionicons
                  name="cloud-outline"
                  size={20}
                  color={theme.colors.primary}
                  style={styles.sectionIcon}
                />
                <View>
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    Backup & Export
                  </Text>
                  <Text
                    style={[
                      styles.sectionSubtitle,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    On-device media folder, future cloud sync, and JSON export
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={20} color={theme.colors.primary} />
            </Pressable>
          </PaperSurface>

          {/* Section: On-Device AI & Photo OCR */}
          <PaperSurface style={styles.sectionCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Insights, OCR and Local AI settings"
              onPress={() => router.push('/insights' as any)}
              style={({ pressed }) => [
                styles.navLinkRowStandalone,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <View style={styles.sectionTitleRow}>
                <Ionicons
                  name="analytics-outline"
                  size={20}
                  color={theme.colors.notebook.violet}
                  style={styles.sectionIcon}
                />
                <View>
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    Insights & Photo OCR
                  </Text>
                  <Text
                    style={[
                      styles.sectionSubtitle,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    Offline summaries, Ask My Diary, and receipt photo OCR
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={20} color={theme.colors.primary} />
            </Pressable>
          </PaperSurface>

          {/* Section: Smart Features & Advanced AI Models */}
          <PaperSurface style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionTitleRow}>
                <Ionicons
                  name="sparkles-outline"
                  size={18}
                  color={theme.colors.notebook.violet}
                  style={styles.sectionIcon}
                />
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Smart features
                </Text>
              </View>
              <Switch
                accessibilityLabel="Toggle Smart features"
                value={smartFeaturesEnabled}
                onValueChange={(v) => {
                  haptics.selection();
                  void setSmartFeaturesEnabled(v);
                }}
                trackColor={{
                  false: theme.colors.surfaceVariant,
                  true: theme.colors.primary,
                }}
                thumbColor={theme.colors.surface}
              />
            </View>
            <Text
              style={[
                styles.sectionDescription,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Controls on-device drafts, summaries, and Ask My Diary. Everything runs locally on your phone.
            </Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Advanced AI and Model Manager"
              onPress={() => router.push('/settings-advanced' as any)}
              style={({ pressed }) => [
                styles.navLinkRow,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.navLinkText,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                Advanced · On-Device Models
              </Text>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.primary} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Personalize Daily Prompts and Interests"
              onPress={() =>
                router.push({
                  pathname: '/(onboarding)/interests' as any,
                  params: { from: 'settings' },
                })
              }
              style={({ pressed }) => [
                styles.navLinkRow,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.navLinkText,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                Personalize Daily Prompts (Interests)
              </Text>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.primary} />
            </Pressable>
          </PaperSurface>

          {/* Section: My Plan Summary */}
          <PaperSurface style={styles.sectionCard}>
            <View style={styles.planHeaderRow}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                ]}
              >
                Storage Mode: Local-First
              </Text>
              <View
                style={[
                  styles.planBadge,
                  {
                    backgroundColor: theme.colors.notebook.softGreen,
                    borderColor: theme.colors.inkOutline,
                    borderRadius: theme.radii.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.planBadgeText,
                    { color: theme.colors.notebook.ink, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Active
                </Text>
              </View>
            </View>

            <View style={styles.planItemsList}>
              {[
                'On-device storage in private Tap a Day folder',
                'Photos, videos & voice notes stored locally',
                'Gallery links reference originals with zero duplication',
                'Paid Cloud Sync Tier coming soon',
                'Always-free full JSON archive export',
              ].map((line) => (
                <View key={line} style={styles.planItem}>
                  <Ionicons
                    name="checkmark-circle"
                    size={16}
                    color={theme.colors.primary}
                    style={styles.planIcon}
                  />
                  <Text
                    style={[
                      styles.planItemText,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    {line}
                  </Text>
                </View>
              ))}
            </View>
          </PaperSurface>

          {/* Section: About */}
          <PaperSurface style={styles.sectionCard}>
            <Text
              style={[
                styles.sectionTitle,
                {
                  color: theme.colors.onSurface,
                  fontFamily: theme.fonts.uiBold,
                  marginBottom: 6,
                },
              ]}
            >
              About
            </Text>

            <Text
              style={[
                styles.aboutText,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              Tap a Day • Version 1.0.0
            </Text>

            <Text
              style={[
                styles.aboutSubText,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              A calm, private memory journal. Capture each day in under a minute with words, photos, and voice notes.
            </Text>
          </PaperSurface>

          {/* Sign Out and Danger Zone */}
          <View style={styles.actionButtonsContainer}>
            {(faceMatchEnabled || faceContactsCount > 0) && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete All Face-Match Data"
                onPress={() => {
                  void deleteAllFaceMatchData().then(({ deletedContacts }) => {
                    setFaceContactsCount(0);
                    Alert.alert(
                      'Face-Match Data Deleted',
                      `Removed ${deletedContacts} saved local face contact(s) and scan results.`,
                    );
                  });
                }}
                style={({ pressed }) => [
                  styles.deleteButton,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.danger,
                    borderRadius: theme.radii.sm,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.deleteButtonText,
                    { color: theme.colors.danger, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Delete All Face-Match Data
                </Text>
              </Pressable>
            )}

            {cloudAccountEnabled && (
              <SecondaryButton title="Sign Out" onPress={handleSignOut} />
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete Account"
              onPress={() => {
                setDeleteConfirmationText('');
                setIsDeleteModalVisible(true);
              }}
              style={({ pressed }) => [
                styles.deleteButton,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.danger,
                  borderRadius: theme.radii.sm,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.deleteButtonText,
                  { color: theme.colors.danger, fontFamily: theme.fonts.uiBold },
                ]}
              >
                Delete Account & All Data
              </Text>
            </Pressable>
          </View>

          {/* Edit Display Name Modal */}
          <Modal
            visible={isEditingName}
            transparent
            animationType="fade"
            onRequestClose={() => setIsEditingName(false)}
          >
            <View style={[styles.modalOverlay, { backgroundColor: theme.colors.backdrop }]}>
              <View
                style={[
                  styles.modalContent,
                  theme.shadows.sheet,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.md,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.modalTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Change Display Name
                </Text>
                <TextInput
                  accessibilityLabel="Enter display name"
                  value={tempName}
                  onChangeText={setTempName}
                  placeholder="Your name"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  style={[
                    styles.textInput,
                    {
                      backgroundColor: theme.colors.background,
                      borderColor: theme.colors.outline,
                      color: theme.colors.onSurface,
                      borderRadius: theme.radii.sm,
                      fontFamily: theme.fonts.ui,
                    },
                  ]}
                />
                <View style={styles.modalButtonsRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Cancel editing name"
                    onPress={() => setIsEditingName(false)}
                    style={[
                      styles.modalButton,
                      {
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                        backgroundColor: theme.colors.background,
                      },
                    ]}
                  >
                    <Text
                      style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold }}
                    >
                      Cancel
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Save display name"
                    onPress={handleSaveName}
                    style={[
                      styles.modalButton,
                      {
                        backgroundColor: theme.colors.primary,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Text
                      style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold }}
                    >
                      Save
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </Modal>

          {/* Delete Account Double-Confirmation Modal */}
          <Modal
            visible={isDeleteModalVisible}
            transparent
            animationType="fade"
            onRequestClose={() => {
              if (!isDeleting) setIsDeleteModalVisible(false);
            }}
          >
            <View style={[styles.modalOverlay, { backgroundColor: theme.colors.backdrop }]}>
              <View
                style={[
                  styles.modalContent,
                  theme.shadows.sheet,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.danger,
                    borderRadius: theme.radii.md,
                  },
                ]}
              >
                <View style={styles.deleteModalHeader}>
                  <Ionicons name="warning-outline" size={24} color={theme.colors.danger} />
                  <Text
                    style={[
                      styles.deleteModalTitle,
                      { color: theme.colors.danger, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    Delete Account Permanently
                  </Text>
                </View>

                <Text
                  style={[
                    styles.deleteModalBody,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.ui },
                  ]}
                >
                  This action is irreversible. All your journal memories, photos,
                  voice notes, and account data will be permanently destroyed.
                </Text>

                <Text
                  style={[
                    styles.deleteModalInstruction,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  To confirm, please type <Text style={{ fontFamily: theme.fonts.uiBold }}>DELETE</Text> below:
                </Text>

                <TextInput
                  accessibilityLabel="Type DELETE to confirm account deletion"
                  value={deleteConfirmationText}
                  onChangeText={setDeleteConfirmationText}
                  autoCapitalize="characters"
                  placeholder="DELETE"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  style={[
                    styles.textInput,
                    {
                      backgroundColor: theme.colors.background,
                      borderColor: theme.colors.danger,
                      color: theme.colors.onSurface,
                      borderRadius: theme.radii.sm,
                      marginBottom: 16,
                      fontFamily: theme.fonts.uiBold,
                    },
                  ]}
                />

                <View style={styles.modalButtonsRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Cancel delete account"
                    disabled={isDeleting}
                    onPress={() => setIsDeleteModalVisible(false)}
                    style={[
                      styles.modalButton,
                      {
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                        backgroundColor: theme.colors.background,
                      },
                    ]}
                  >
                    <Text
                      style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold }}
                    >
                      Cancel
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Confirm permanent deletion"
                    disabled={
                      isDeleting ||
                      deleteConfirmationText.trim().toUpperCase() !== 'DELETE'
                    }
                    onPress={handleDeleteAccount}
                    style={[
                      styles.modalButton,
                      {
                        backgroundColor: theme.colors.danger,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
                        opacity:
                          isDeleting ||
                          deleteConfirmationText.trim().toUpperCase() !== 'DELETE'
                            ? 0.45
                            : 1,
                      },
                    ]}
                  >
                    {isDeleting ? (
                      <ActivityIndicator size="small" color={theme.colors.onPrimary} />
                    ) : (
                      <Text
                        style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold }}
                      >
                        Delete Everything
                      </Text>
                    )}
                  </Pressable>
                </View>
              </View>
            </View>
          </Modal>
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
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 48,
  },
  screenTitle: {
    fontSize: 32,
    lineHeight: 38,
    marginBottom: 4,
  },
  topHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCard: {
    padding: 16,
    marginBottom: 14,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarFrame: {
    width: 60,
    height: 60,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    padding: 3,
    position: 'relative',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    width: 22,
    height: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 18,
  },
  profileEmail: {
    fontSize: 13,
    marginTop: 2,
  },
  editButton: {
    width: 38,
    height: 38,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionIcon: {
    marginRight: 8,
  },
  sectionTitle: {
    fontSize: 16,
  },
  sectionSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  sectionDescription: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  subLabel: {
    fontSize: 13,
    marginBottom: 8,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    alignItems: 'center',
    minHeight: 38,
    justifyContent: 'center',
  },
  presetChipText: {
    fontSize: 13,
  },
  fontPreviewChipText: {
    fontSize: 16,
    lineHeight: 20,
  },
  navLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderWidth: 1,
    minHeight: 46,
  },
  navLinkRowStandalone: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navLinkText: {
    fontSize: 14,
  },
  planHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  planBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderWidth: 1,
  },
  planBadgeText: {
    fontSize: 12,
  },
  planItemsList: {
    gap: 8,
  },
  planItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  planIcon: {
    marginRight: 8,
  },
  planItemText: {
    fontSize: 14,
  },
  aboutText: {
    fontSize: 15,
  },
  aboutSubText: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 20,
  },
  actionButtonsContainer: {
    gap: 12,
    marginTop: 8,
  },
  deleteButton: {
    minHeight: 48,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  deleteButtonText: {
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    width: '100%',
    maxWidth: 360,
    padding: 22,
    borderWidth: 1.5,
  },
  modalTitle: {
    fontSize: 22,
    lineHeight: 28,
    marginBottom: 14,
  },
  textInput: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: 14,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalButton: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  deleteModalTitle: {
    fontSize: 17,
    flex: 1,
  },
  deleteModalBody: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  deleteModalInstruction: {
    fontSize: 13,
    marginBottom: 8,
  },
});
