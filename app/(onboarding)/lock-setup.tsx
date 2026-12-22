import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  Switch,
  Pressable,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/theme';
import {
  PrimaryButton,
  NotebookBackground,
  PaperSurface,
  PaperDivider,
} from '@/src/components';
import { useAppLockStore } from '@/src/features/auth';
import { appLock } from '@/src/platform';
import { Ionicons } from '@expo/vector-icons';
import { logFunnelEvent } from '@/src/features/diagnostics';

export default function LockSetupScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { setupLock } = useAppLockStore();

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [hasBiometrics, setHasBiometrics] = useState(false);
  const [enableBiometrics, setEnableBiometrics] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function checkHardware() {
      try {
        const hardware = await appLock.hasHardwareAsync();
        const enrolled = await appLock.isEnrolledAsync();
        if (isMounted) {
          setHasBiometrics(hardware && enrolled);
        }
      } catch {
        if (isMounted) {
          setHasBiometrics(false);
        }
      }
    }
    void checkHardware();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSave = async () => {
    setError(null);

    if (pin.length !== 4 || !/^\d{4}$/.test(pin)) {
      setError('Please enter a 4-digit numeric PIN.');
      return;
    }

    if (pin !== confirmPin) {
      setError('PINs do not match. Please verify your PIN.');
      return;
    }

    setSubmitting(true);
    const success = await setupLock(pin, hasBiometrics ? enableBiometrics : false);
    setSubmitting(false);

    if (success) {
      await AsyncStorage.setItem('tap_a_day_onboarding_done', 'true').catch(() => {});
      logFunnelEvent('onboarding_completed');
      router.replace('/(tabs)/home' as any);
    } else {
      setError('Failed to configure App Lock. Please try again.');
    }
  };

  const handleSkipLock = async () => {
    await AsyncStorage.setItem('tap_a_day_onboarding_done', 'true').catch(() => {});
    logFunnelEvent('onboarding_completed');
    router.replace('/(tabs)/home' as any);
  };

  return (
    <NotebookBackground variant="subtlePaper">
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          <Text
            style={[
              styles.stepIndicator,
              { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Step 3 of 3
          </Text>

          <Text
            style={[
              styles.title,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Protect your memories
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            Keep the notebook page you just started private. Add an optional 4-digit PIN (plus
            biometrics) so only you can unlock Tap a Day.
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

          <View style={styles.formGroup}>
            <Text
              style={[
                styles.label,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              Create PIN (4 digits)
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                  color: theme.colors.onSurface,
                  padding: theme.spacing.md,
                  fontFamily: theme.fonts.uiBold,
                },
              ]}
              value={pin}
              onChangeText={(text) => setPin(text.replace(/[^0-9]/g, '').slice(0, 4))}
              placeholder="Enter 4-digit PIN"
              placeholderTextColor={theme.colors.onSurfaceMuted}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
              accessibilityLabel="Create 4-digit PIN"
            />
          </View>

          <View style={styles.formGroup}>
            <Text
              style={[
                styles.label,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              Confirm PIN
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                  color: theme.colors.onSurface,
                  padding: theme.spacing.md,
                  fontFamily: theme.fonts.uiBold,
                },
              ]}
              value={confirmPin}
              onChangeText={(text) => setConfirmPin(text.replace(/[^0-9]/g, '').slice(0, 4))}
              placeholder="Re-enter your 4-digit PIN"
              placeholderTextColor={theme.colors.onSurfaceMuted}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
              accessibilityLabel="Confirm your PIN"
            />
          </View>

          {hasBiometrics && (
            <PaperSurface
              style={{
                padding: theme.spacing.md,
                marginTop: theme.spacing.md,
                marginBottom: 24,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <View style={styles.biometricTextContainer}>
                <View style={styles.biometricTitleRow}>
                  <Ionicons
                    name="finger-print"
                    size={22}
                    color={theme.colors.notebook.violet}
                  />
                  <Text
                    style={[
                      styles.biometricTitle,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                    ]}
                  >
                    Biometric Unlock
                  </Text>
                </View>
                <Text
                  style={[
                    styles.biometricSubtitle,
                    {
                      color: theme.colors.onSurfaceMuted,
                      marginTop: theme.spacing.xs,
                      fontFamily: theme.fonts.ui,
                    },
                  ]}
                >
                  Use fingerprint or face recognition for faster, seamless unlocks.
                </Text>
              </View>
              <Switch
                value={enableBiometrics}
                onValueChange={setEnableBiometrics}
                trackColor={{
                  false: theme.colors.surfaceVariant,
                  true: theme.colors.primary,
                }}
                thumbColor={theme.colors.surface}
                accessibilityLabel="Enable biometric unlock toggle"
              />
            </PaperSurface>
          )}

          <View style={styles.actions}>
            <PrimaryButton
              title="Set PIN & Finish"
              loading={submitting}
              onPress={handleSave}
              accessibilityLabel="Save App Lock PIN and open Tap a Day"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip app lock setup"
              onPress={() => void handleSkipLock()}
              style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 10 }}
            >
              <Text
                style={{
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: theme.fonts.uiSemiBold,
                  fontSize: 14,
                }}
              >
                Skip Lock for Now
              </Text>
            </Pressable>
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
  formGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    fontSize: 18,
    letterSpacing: 4,
    textAlign: 'center',
  },
  biometricTextContainer: {
    flex: 1,
    marginRight: 12,
  },
  biometricTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  biometricTitle: {
    fontSize: 15,
  },
  biometricSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  actions: {
    marginTop: 16,
    width: '100%',
  },
});
