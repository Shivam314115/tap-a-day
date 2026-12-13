import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/theme';
import {
  PrimaryButton,
  NotebookBackground,
  PaperSurface,
  PaperDivider,
} from '@/src/components';
import { useAuth } from '@/src/features/auth';
import { useNotificationStore } from '@/src/features/notifications';
import { useProfileStore } from '@/src/features/profile';
import { Ionicons } from '@expo/vector-icons';

interface TimePreset {
  id: string;
  label: string;
  displayTime: string;
  hour: number;
  minute: number;
  iconName: string;
  isDefault?: boolean;
}

const PRESETS: TimePreset[] = [
  {
    id: 'morning',
    label: 'Morning reflection',
    displayTime: '9:00 AM',
    hour: 9,
    minute: 0,
    iconName: 'sunny-outline',
  },
  {
    id: 'afternoon',
    label: 'Afternoon pause',
    displayTime: '2:00 PM',
    hour: 14,
    minute: 0,
    iconName: 'cafe-outline',
  },
  {
    id: 'evening',
    label: 'Evening wrap-up (Recommended)',
    displayTime: '8:00 PM',
    hour: 20,
    minute: 0,
    iconName: 'moon-outline',
    isDefault: true,
  },
  {
    id: 'night',
    label: 'Bedtime thoughts',
    displayTime: '10:00 PM',
    hour: 22,
    minute: 0,
    iconName: 'bed-outline',
  },
];

export default function ReminderSetupScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user } = useAuth();
  const { saveReminderPreference, isLoading } = useNotificationStore();
  const { updateProfile } = useProfileStore();

  const [selectedPresetId, setSelectedPresetId] = useState<string>('evening');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const selectedPreset =
    PRESETS.find((p) => p.id === selectedPresetId) || PRESETS[2];

  const handleFinish = async () => {
    setError(null);
    const userId = user?.id || 'local-user';

    const success = await saveReminderPreference(
      userId,
      selectedPreset.hour,
      selectedPreset.minute,
      notificationsEnabled,
    );

    if (success || !user) {
      await AsyncStorage.setItem('tap_a_day_onboarding_done', 'true').catch(() => {});
      await updateProfile(userId, { lock_enabled: true });
      router.replace('/(tabs)/home' as any);
    } else {
      setError('Failed to save reminder preference. Please try again.');
    }
  };

  return (
    <NotebookBackground variant="subtlePaper">
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.content}>
          <Text
            style={[
              styles.stepIndicator,
              { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Step 2 of 2
          </Text>

          <Text
            style={[
              styles.title,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            When should we nudge you?
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            Capture the rhythm of your day. We’ll send a gentle daily prompt so you never lose a
            cherished memory.
          </Text>
          <PaperDivider />

          {error && (
            <PaperSurface
              style={{
                borderColor: theme.colors.danger,
                padding: theme.spacing.md,
                marginBottom: theme.spacing.lg,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Ionicons name="alert-circle" size={18} color={theme.colors.danger} />
              <Text
                style={[
                  styles.errorText,
                  { color: theme.colors.danger, fontFamily: theme.fonts.ui },
                ]}
              >
                {error}
              </Text>
            </PaperSurface>
          )}

          {/* Enable Notification Switch */}
          <PaperSurface
            style={{
              padding: theme.spacing.lg,
              marginBottom: theme.spacing.xl,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <View style={styles.switchTextContainer}>
              <View style={styles.switchTitleRow}>
                <Ionicons name="notifications" size={20} color={theme.colors.primary} />
                <Text
                  style={[
                    styles.switchTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Daily Reminder
                </Text>
              </View>
              <Text
                style={[
                  styles.switchSubtitle,
                  {
                    color: theme.colors.onSurfaceMuted,
                    marginTop: theme.spacing.xs,
                    fontFamily: theme.fonts.ui,
                  },
                ]}
              >
                Receive a quiet notification at your chosen time.
              </Text>
            </View>
            <Switch
              value={notificationsEnabled}
              onValueChange={setNotificationsEnabled}
              trackColor={{
                false: theme.colors.surfaceVariant,
                true: theme.colors.primary,
              }}
              thumbColor={theme.colors.surface}
              accessibilityLabel="Toggle daily reminder notification"
            />
          </PaperSurface>

          {/* Preset Times Grid */}
          <Text
            style={[
              styles.sectionHeading,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Choose your preferred time
          </Text>

          <View style={styles.presetList}>
            {PRESETS.map((preset) => {
              const isSelected = selectedPresetId === preset.id;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => setSelectedPresetId(preset.id)}
                  disabled={!notificationsEnabled}
                  style={({ pressed }) => [
                    styles.presetCard,
                    isSelected ? theme.shadows.paper : undefined,
                    {
                      backgroundColor: isSelected
                        ? theme.colors.surface
                        : theme.colors.surfaceVariant,
                      borderColor: isSelected
                        ? theme.colors.primary
                        : theme.colors.outline,
                      borderWidth: isSelected ? 1.5 : 1,
                      borderRadius: theme.radii.sm,
                      padding: theme.spacing.lg,
                      opacity: !notificationsEnabled ? 0.4 : pressed ? 0.85 : 1,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`${preset.label} at ${preset.displayTime}`}
                  accessibilityState={{ selected: isSelected }}
                >
                  <View style={styles.presetLeft}>
                    <Ionicons
                      name={preset.iconName as any}
                      size={22}
                      color={
                        isSelected
                          ? theme.colors.primary
                          : theme.colors.notebook.violet
                      }
                    />
                    <View style={styles.presetInfo}>
                      <Text
                        style={[
                          styles.presetLabel,
                          {
                            color: isSelected
                              ? theme.colors.primary
                              : theme.colors.onSurface,
                            fontFamily: theme.fonts.uiSemiBold,
                          },
                        ]}
                      >
                        {preset.label}
                      </Text>
                      <Text
                        style={[
                          styles.presetTime,
                          {
                            color: theme.colors.onSurfaceMuted,
                            marginTop: 2,
                            fontFamily: theme.fonts.ui,
                          },
                        ]}
                      >
                        {preset.displayTime}
                      </Text>
                    </View>
                  </View>

                  <Ionicons
                    name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={22}
                    color={
                      isSelected ? theme.colors.primary : theme.colors.outline
                    }
                  />
                </Pressable>
              );
            })}
          </View>

          <View style={styles.actions}>
            <PrimaryButton
              title="Finish Setup"
              loading={isLoading}
              onPress={handleFinish}
              accessibilityLabel="Finish onboarding and start using Tap a Day"
            />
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
    paddingTop: 52,
    paddingBottom: 40,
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
    fontSize: 30,
    lineHeight: 36,
  },
  subtitle: {
    fontSize: 14,
    marginTop: 6,
    lineHeight: 22,
    marginBottom: 8,
  },
  errorText: {
    fontSize: 13,
    flex: 1,
  },
  switchTextContainer: {
    flex: 1,
    marginRight: 12,
  },
  switchTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switchTitle: {
    fontSize: 16,
  },
  switchSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  sectionHeading: {
    fontSize: 15,
    marginBottom: 12,
  },
  presetList: {
    gap: 12,
    marginBottom: 28,
  },
  presetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  presetLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  presetInfo: {
    flex: 1,
  },
  presetLabel: {
    fontSize: 15,
  },
  presetTime: {
    fontSize: 13,
  },
  actions: {
    width: '100%',
  },
});
