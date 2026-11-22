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
import { useTheme, useThemeController, ThemeMode } from '@/src/theme';
import { SecondaryButton } from '@/src/components';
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
  const router = useRouter();
  const { user, signOut } = useAuthStore();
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

  // Delete account confirmation modal
  const [isDeleteModalVisible, setIsDeleteModalVisible] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  // Load profile and notification preferences
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      if (!user?.id) return;
      const { data } = await profileRepository.getProfile(user.id);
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
      await loadPreferences(user.id);
    }
    void loadData();
    return () => {
      isMounted = false;
    };
  }, [user?.id, loadPreferences, setThemeMode]);

  const handleSelectTheme = async (newMode: ThemeMode) => {
    setThemeMode(newMode);
    if (user?.id) {
      await profileRepository.updateProfile(user.id, { theme_mode: newMode });
    }
  };

  const handlePickAvatar = async () => {
    try {
      const result = await imagePicker.launchImageLibraryAsync();
      if (result?.uri) {
        setAvatarUrl(result.uri);
        if (user?.id) {
          await profileRepository.updateProfile(user.id, { avatar_url: result.uri });
        }
      }
    } catch {
      // Ignored
    }
  };

  const handleSaveName = async () => {
    if (!user?.id || !tempName.trim()) return;
    const trimmed = tempName.trim();
    setDisplayName(trimmed);
    setIsEditingName(false);
    await profileRepository.updateProfile(user.id, { display_name: trimmed });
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
    if (!enabled) {
      setAppLockEnabled(false);
      await useAppLockStore.getState().resetLock();
      if (user?.id) {
        await profileRepository.updateProfile(user.id, { lock_enabled: false });
      }
    } else {
      const pinHash = await secureStore.getItem(SECURE_KEY_PIN_HASH);
      if (!pinHash) {
        router.push('/(onboarding)/lock-setup' as any);
        return;
      }
      await secureStore.setItem(SECURE_KEY_LOCK_CONFIGURED, 'true');
      useAppLockStore.setState({ isConfigured: true, isLocked: false });
      setAppLockEnabled(true);
      if (user?.id) {
        await profileRepository.updateProfile(user.id, { lock_enabled: true });
      }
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
        router.replace('/(auth)/welcome' as any);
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
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Title */}
        <Text
          style={[
            styles.screenTitle,
            { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
          ]}
        >
          Settings
        </Text>

        {/* Profile Card */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.lg,
            },
          ]}
        >
          <View style={styles.profileRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change profile avatar"
              onPress={handlePickAvatar}
              style={[
                styles.avatarCircle,
                { backgroundColor: theme.colors.surfaceVariant, overflow: 'hidden' },
              ]}
            >
              {avatarUrl ? (
                <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
              ) : (
                <Ionicons
                  name="person"
                  size={26}
                  color={theme.colors.primary}
                />
              )}
              <View
                style={[
                  styles.avatarBadge,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Ionicons name="camera" size={10} color={theme.colors.onPrimary} />
              </View>
            </Pressable>
            <View style={styles.profileInfo}>
              <Text
                style={[
                  styles.profileName,
                  {
                    color: theme.colors.onSurface,
                    fontFamily: 'Inter_600SemiBold',
                  },
                ]}
              >
                {displayName}
              </Text>
              <Text
                style={[
                  styles.profileEmail,
                  { color: theme.colors.onSurfaceMuted },
                ]}
              >
                {user?.email || 'Signed in privately'}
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
                  backgroundColor: theme.colors.surfaceVariant,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.full,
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
        </View>

        {/* Section: Appearance (Light / Dark Mode) */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.lg,
            },
          ]}
        >
          <View style={styles.sectionTitleRow}>
            <Ionicons
              name="color-palette-outline"
              size={20}
              color={theme.colors.primary}
              style={styles.sectionIcon}
            />
            <Text
              style={[
                styles.sectionTitle,
                {
                  color: theme.colors.onSurface,
                  fontFamily: 'Inter_600SemiBold',
                },
              ]}
            >
              Appearance
            </Text>
          </View>
          <Text
            style={[
              styles.sectionDescription,
              { color: theme.colors.onSurfaceMuted },
            ]}
          >
            Choose your preferred theme or follow system settings.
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
                        : theme.colors.surfaceVariant,
                      borderColor: isSelected
                        ? theme.colors.primary
                        : theme.colors.outline,
                      borderRadius: theme.radii.full,
                      flexDirection: 'row',
                      gap: 6,
                    },
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={15}
                    color={
                      isSelected
                        ? theme.colors.onPrimary
                        : theme.colors.onSurface
                    }
                  />
                  <Text
                    style={[
                      styles.presetChipText,
                      {
                        color: isSelected
                          ? theme.colors.onPrimary
                          : theme.colors.onSurface,
                        fontFamily: isSelected
                          ? 'Inter_600SemiBold'
                          : 'Inter_400Regular',
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Section: Reminders & Daily Prompt */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.lg,
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleRow}>
              <Ionicons
                name="notifications-outline"
                size={20}
                color={theme.colors.primary}
                style={styles.sectionIcon}
              />
              <Text
                style={[
                  styles.sectionTitle,
                  {
                    color: theme.colors.onSurface,
                    fontFamily: 'Inter_600SemiBold',
                  },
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
              { color: theme.colors.onSurfaceMuted },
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
                          : theme.colors.surfaceVariant,
                        borderColor: isSelected
                          ? theme.colors.primary
                          : theme.colors.outline,
                        borderRadius: theme.radii.full,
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
                          fontFamily: isSelected
                            ? 'Inter_600SemiBold'
                            : 'Inter_400Regular',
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
        </View>

        {/* Section: Privacy and App Lock */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.lg,
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleRow}>
              <Ionicons
                name="lock-closed-outline"
                size={20}
                color={theme.colors.primary}
                style={styles.sectionIcon}
              />
              <Text
                style={[
                  styles.sectionTitle,
                  {
                    color: theme.colors.onSurface,
                    fontFamily: 'Inter_600SemiBold',
                  },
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
              { color: theme.colors.onSurfaceMuted },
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
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.navLinkText,
                { color: theme.colors.onSurface, fontFamily: 'Inter_500Medium' },
              ]}
            >
              Set or Change PIN
            </Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={theme.colors.onSurfaceMuted}
            />
          </Pressable>
        </View>

        {/* Section: Backup and Export (T12.1 Link to Screen 36) */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.lg,
            },
          ]}
        >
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
                size={22}
                color={theme.colors.primary}
                style={styles.sectionIcon}
              />
              <View>
                <Text
                  style={[
                    styles.sectionTitle,
                    {
                      color: theme.colors.onSurface,
                      fontFamily: 'Inter_600SemiBold',
                    },
                  ]}
                >
                  Backup & Export
                </Text>
                <Text
                  style={[
                    styles.sectionSubtitle,
                    { color: theme.colors.onSurfaceMuted },
                  ]}
                >
                  Cloud sync status, storage usage, and ZIP export
                </Text>
              </View>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.colors.onSurfaceMuted}
            />
          </Pressable>
        </View>

        {/* Section: My Plan Summary */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.lg,
            },
          ]}
        >
          <View style={styles.planHeaderRow}>
            <Text
              style={[
                styles.sectionTitle,
                { color: theme.colors.onSurface, fontFamily: 'Inter_600SemiBold' },
              ]}
            >
              My Plan: Free Tier
            </Text>
            <View
              style={[
                styles.planBadge,
                {
                  backgroundColor: theme.colors.surfaceVariant,
                  borderRadius: theme.radii.full,
                },
              ]}
            >
              <Text
                style={[
                  styles.planBadgeText,
                  { color: theme.colors.primary, fontFamily: 'Inter_600SemiBold' },
                ]}
              >
                Active
              </Text>
            </View>
          </View>

          <View style={styles.planItemsList}>
            <View style={styles.planItem}>
              <Ionicons
                name="checkmark-circle"
                size={16}
                color={theme.colors.primary}
                style={styles.planIcon}
              />
              <Text
                style={[styles.planItemText, { color: theme.colors.onSurface }]}
              >
                1 GB photo storage limit
              </Text>
            </View>
            <View style={styles.planItem}>
              <Ionicons
                name="checkmark-circle"
                size={16}
                color={theme.colors.primary}
                style={styles.planIcon}
              />
              <Text
                style={[styles.planItemText, { color: theme.colors.onSurface }]}
              >
                Up to 3 minutes per voice note
              </Text>
            </View>
            <View style={styles.planItem}>
              <Ionicons
                name="checkmark-circle"
                size={16}
                color={theme.colors.primary}
                style={styles.planIcon}
              />
              <Text
                style={[styles.planItemText, { color: theme.colors.onSurface }]}
              >
                Unlimited written entries & memories
              </Text>
            </View>
            <View style={styles.planItem}>
              <Ionicons
                name="checkmark-circle"
                size={16}
                color={theme.colors.primary}
                style={styles.planIcon}
              />
              <Text
                style={[styles.planItemText, { color: theme.colors.onSurface }]}
              >
                Always-free full data export (ZIP / JSON)
              </Text>
            </View>
          </View>
        </View>

        {/* Section: About */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.lg,
            },
          ]}
        >
          <Text
            style={[
              styles.sectionTitle,
              {
                color: theme.colors.onSurface,
                fontFamily: 'Inter_600SemiBold',
                marginBottom: 8,
              },
            ]}
          >
            About
          </Text>

          <Text
            style={[
              styles.aboutText,
              { color: theme.colors.onSurface, fontFamily: 'Inter_500Medium' },
            ]}
          >
            Tap a Day • Version 1.0.0
          </Text>

          <Text
            style={[
              styles.aboutSubText,
              { color: theme.colors.onSurfaceMuted, marginTop: 4, lineHeight: 20 },
            ]}
          >
            A calm, private memory journal. Capture each day in under a minute with words, photos, and voice notes.
          </Text>
        </View>

        {/* Sign Out and Danger Zone */}
        <View style={styles.actionButtonsContainer}>
          <SecondaryButton title="Sign Out" onPress={handleSignOut} />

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
                borderColor: theme.colors.danger,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.deleteButtonText,
                { color: theme.colors.danger, fontFamily: 'Inter_600SemiBold' },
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
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.modalContent,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.lg,
                },
              ]}
            >
              <Text
                style={[
                  styles.modalTitle,
                  {
                    color: theme.colors.onSurface,
                    fontFamily: 'Inter_600SemiBold',
                  },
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
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                    color: theme.colors.onSurface,
                    borderRadius: theme.radii.md,
                  },
                ]}
              />
              <View style={styles.modalButtonsRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancel editing name"
                  onPress={() => setIsEditingName(false)}
                  style={[styles.modalButton, { borderColor: theme.colors.outline }]}
                >
                  <Text style={{ color: theme.colors.onSurfaceMuted }}>Cancel</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Save display name"
                  onPress={handleSaveName}
                  style={[
                    styles.modalButton,
                    { backgroundColor: theme.colors.primary },
                  ]}
                >
                  <Text style={{ color: theme.colors.onPrimary, fontWeight: '600' }}>
                    Save
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>

        {/* Delete Account Double-Confirmation Modal (T12.4) */}
        <Modal
          visible={isDeleteModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => {
            if (!isDeleting) setIsDeleteModalVisible(false);
          }}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.modalContent,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.danger,
                  borderRadius: theme.radii.lg,
                },
              ]}
            >
              <View style={styles.deleteModalHeader}>
                <Ionicons
                  name="warning-outline"
                  size={28}
                  color={theme.colors.danger}
                />
                <Text
                  style={[
                    styles.deleteModalTitle,
                    {
                      color: theme.colors.danger,
                      fontFamily: 'Inter_600SemiBold',
                    },
                  ]}
                >
                  Delete Account Permanently
                </Text>
              </View>

              <Text
                style={[
                  styles.deleteModalBody,
                  { color: theme.colors.onSurface },
                ]}
              >
                This action is irreversible. All your journal memories, photos,
                voice notes, and account data will be permanently destroyed.
              </Text>

              <Text
                style={[
                  styles.deleteModalInstruction,
                  { color: theme.colors.onSurfaceMuted },
                ]}
              >
                To confirm, please type <Text style={{ fontWeight: 'bold' }}>DELETE</Text> below:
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
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.danger,
                    color: theme.colors.onSurface,
                    borderRadius: theme.radii.md,
                    marginBottom: 16,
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
                    { borderColor: theme.colors.outline },
                  ]}
                >
                  <Text style={{ color: theme.colors.onSurfaceMuted }}>Cancel</Text>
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
                      backgroundColor:
                        deleteConfirmationText.trim().toUpperCase() === 'DELETE'
                          ? theme.colors.danger
                          : theme.colors.surfaceVariant,
                    },
                  ]}
                >
                  {isDeleting ? (
                    <ActivityIndicator size="small" color={theme.colors.surface} />
                  ) : (
                    <Text
                      style={{
                        color:
                          deleteConfirmationText.trim().toUpperCase() === 'DELETE'
                            ? theme.colors.surface
                            : theme.colors.onSurfaceMuted,
                        fontWeight: '600',
                      }}
                    >
                      Delete Forever
                    </Text>
                  )}
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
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
  screenTitle: {
    fontSize: 26,
    marginBottom: 20,
  },
  sectionCard: {
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatarImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  avatarBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 17,
    marginBottom: 2,
  },
  profileEmail: {
    fontSize: 13,
  },
  editButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  sectionIcon: {
    marginRight: 10,
  },
  sectionTitle: {
    fontSize: 16,
  },
  sectionSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  sectionDescription: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  presetChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    minHeight: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  presetChipText: {
    fontSize: 12,
  },
  navLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderWidth: 1,
    marginTop: 6,
    minHeight: 48,
  },
  navLinkRowStandalone: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  navLinkText: {
    fontSize: 14,
  },
  planHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  planBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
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
    fontSize: 13,
  },
  aboutText: {
    fontSize: 14,
    lineHeight: 18,
  },
  aboutSubText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
  },
  actionButtonsContainer: {
    marginTop: 8,
    gap: 12,
  },
  deleteButton: {
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  deleteButtonText: {
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    marginBottom: 16,
  },
  textInput: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    minHeight: 44,
    marginBottom: 20,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: 8,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  deleteModalTitle: {
    fontSize: 17,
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
