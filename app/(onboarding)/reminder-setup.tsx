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
import { PrimaryButton } from '@/src/components';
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
    const userId = user?.id || 'mock-user-id';

    const success = await saveReminderPreference(
      userId,
      selectedPreset.hour,
      selectedPreset.minute,
      notificationsEnabled,
    );

    if (success || !user) {
      if (user) {
        await updateProfile(userId, { lock_enabled: true });
      }
      // Onboarding complete -> Navigate to Home!
      router.replace('/' as any);
    } else {
      setError('Failed to save reminder preference. Please try again.');
    }
  };

  return (
    <ScrollView
      contentContainerStyle={[
        styles.scrollContainer,
        { backgroundColor: theme.colors.background },
      ]}
    >
      <View style={styles.content}>
        {/* Step indicator */}
        <Text style={[styles.stepIndicator, { color: theme.colors.primary }]}>
          Step 3 of 3
        </Text>

        {/* Heading */}
        <Text style={[styles.title, { color: theme.colors.onSurface }]}>
          When should we nudge you?
        </Text>
        <Text style={[styles.subtitle, { color: theme.colors.onSurfaceMuted }]}>
          Capture the rhythm of your day. We’ll send a gentle daily prompt so you never lose a
          cherished memory.
        </Text>

        {/* Error notification */}
        {error && (
          <View
            style={[
              styles.errorBox,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.danger,
                borderRadius: theme.radii.sm,
                padding: theme.spacing.md,
                marginBottom: theme.spacing.lg,
              },
            ]}
          >
            <Ionicons name="alert-circle" size={18} color={theme.colors.danger} />
            <Text style={[styles.errorText, { color: theme.colors.danger }]}>
              {error}
            </Text>
          </View>
        )}

        {/* Enable Notification Switch */}
        <View
          style={[
            styles.switchCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.md,
              padding: theme.spacing.lg,
              marginBottom: theme.spacing.xl,
            },
          ]}
        >
          <View style={styles.switchTextContainer}>
            <View style={styles.switchTitleRow}>
              <Ionicons name="notifications" size={20} color={theme.colors.primary} />
              <Text style={[styles.switchTitle, { color: theme.colors.onSurface }]}>
                Daily Reminder
              </Text>
            </View>
            <Text
              style={[
                styles.switchSubtitle,
                { color: theme.colors.onSurfaceMuted, marginTop: theme.spacing.xs },
              ]}
            >
              Receive a quiet notification at your chosen time.
            </Text>
          </View>
          <Switch
            value={notificationsEnabled}
            onValueChange={setNotificationsEnabled}
            trackColor={{
              false: theme.colors.outline,
              true: theme.colors.primary,
            }}
            accessibilityLabel="Toggle daily reminder notification"
          />
        </View>

        {/* Preset Times Grid */}
        <Text style={[styles.sectionHeading, { color: theme.colors.onSurface }]}>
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
                style={[
                  styles.presetCard,
                  {
                    backgroundColor: isSelected
                      ? theme.colors.surfaceVariant
                      : theme.colors.surface,
                    borderColor: isSelected
                      ? theme.colors.primary
                      : theme.colors.outline,
                    borderRadius: theme.radii.md,
                    padding: theme.spacing.lg,
                    opacity: notificationsEnabled ? 1 : 0.4,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`${preset.label} at ${preset.displayTime}`}
                accessibilityState={{ selected: isSelected }}
              >
                <View style={styles.presetLeft}>
                  <Ionicons
                    name={preset.iconName as any}
                    size={24}
                    color={isSelected ? theme.colors.primary : theme.colors.onSurfaceMuted}
                  />
                  <View style={styles.presetInfo}>
                    <Text
                      style={[
                        styles.presetLabel,
                        {
                          color: isSelected
                            ? theme.colors.primary
                            : theme.colors.onSurface,
                        },
                      ]}
                    >
                      {preset.label}
                    </Text>
                    <Text
                      style={[
                        styles.presetTime,
                        { color: theme.colors.onSurfaceMuted, marginTop: 2 },
                      ]}
                    >
                      {preset.displayTime}
                    </Text>
                  </View>
                </View>

                <Ionicons
                  name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={24}
                  color={isSelected ? theme.colors.primary : theme.colors.outline}
                />
              </Pressable>
            );
          })}
        </View>

        {/* Action Button */}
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
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 56,
    paddingBottom: 40,
  },
  content: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  stepIndicator: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  title: {
    fontSize: 26,
    fontFamily: 'Lora_700Bold',
  },
  subtitle: {
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    marginTop: 8,
    lineHeight: 22,
    marginBottom: 24,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
  },
  errorText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    flex: 1,
  },
  switchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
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
    fontFamily: 'Inter_600SemiBold',
  },
  switchSubtitle: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    lineHeight: 18,
  },
  sectionHeading: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    marginBottom: 12,
  },
  presetList: {
    gap: 12,
    marginBottom: 32,
  },
  presetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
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
    fontFamily: 'Inter_600SemiBold',
  },
  presetTime: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
  },
  actions: {
    width: '100%',
  },
});
