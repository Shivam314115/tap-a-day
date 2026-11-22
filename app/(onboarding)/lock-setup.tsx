import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/theme';
import { PrimaryButton } from '@/src/components';
import { useAppLockStore } from '@/src/features/auth';
import { appLock } from '@/src/platform';
import { Ionicons } from '@expo/vector-icons';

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

    if (pin.length < 4 || pin.length > 6 || !/^\d+$/.test(pin)) {
      setError('Please choose a 4-to-6 digit numeric PIN.');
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
      router.push('/(onboarding)/reminder-setup' as any);
    } else {
      setError('Failed to configure App Lock. Please try again.');
    }
  };

  return (
    <ScrollView
      contentContainerStyle={[
        styles.scrollContainer,
        { backgroundColor: theme.colors.background },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.content}>
        {/* Step indicator */}
        <Text style={[styles.stepIndicator, { color: theme.colors.primary }]}>
          Step 2 of 3
        </Text>

        {/* Heading */}
        <Text style={[styles.title, { color: theme.colors.onSurface }]}>
          Protect your journal
        </Text>
        <Text style={[styles.subtitle, { color: theme.colors.onSurfaceMuted }]}>
          Tap a Day is your safe, private sanctuary. Set a mandatory PIN so only you can access
          your thoughts and memories.
        </Text>

        {/* Error Notification */}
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

        {/* PIN Inputs */}
        <View style={styles.formGroup}>
          <Text style={[styles.label, { color: theme.colors.onSurface }]}>
            Create PIN (4–6 digits)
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
              },
            ]}
            value={pin}
            onChangeText={(text) => setPin(text.replace(/[^0-9]/g, '').slice(0, 6))}
            placeholder="Enter 4–6 digit PIN"
            placeholderTextColor={theme.colors.onSurfaceMuted}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            accessibilityLabel="Create 4 to 6 digit PIN"
          />
        </View>

        <View style={styles.formGroup}>
          <Text style={[styles.label, { color: theme.colors.onSurface }]}>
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
              },
            ]}
            value={confirmPin}
            onChangeText={(text) => setConfirmPin(text.replace(/[^0-9]/g, '').slice(0, 6))}
            placeholder="Re-enter your PIN"
            placeholderTextColor={theme.colors.onSurfaceMuted}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            accessibilityLabel="Confirm your PIN"
          />
        </View>

        {/* Biometrics Toggle (Optional convenience if device hardware supports it) */}
        {hasBiometrics && (
          <View
            style={[
              styles.biometricRow,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
                padding: theme.spacing.md,
                marginTop: theme.spacing.md,
              },
            ]}
          >
            <View style={styles.biometricTextContainer}>
              <View style={styles.biometricTitleRow}>
                <Ionicons name="finger-print" size={22} color={theme.colors.primary} />
                <Text style={[styles.biometricTitle, { color: theme.colors.onSurface }]}>
                  Biometric Unlock
                </Text>
              </View>
              <Text
                style={[
                  styles.biometricSubtitle,
                  { color: theme.colors.onSurfaceMuted, marginTop: theme.spacing.xs },
                ]}
              >
                Use fingerprint or face recognition for faster, seamless unlocks.
              </Text>
            </View>
            <Switch
              value={enableBiometrics}
              onValueChange={setEnableBiometrics}
              trackColor={{
                false: theme.colors.outline,
                true: theme.colors.primary,
              }}
              accessibilityLabel="Enable biometric unlock toggle"
            />
          </View>
        )}

        {/* Action Button */}
        <View style={styles.actions}>
          <PrimaryButton
            title="Set PIN & Continue"
            loading={submitting}
            onPress={handleSave}
            accessibilityLabel="Save App Lock PIN and proceed to reminder setup"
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
  formGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 4,
    textAlign: 'center',
  },
  biometricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    marginBottom: 24,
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
    fontFamily: 'Inter_600SemiBold',
  },
  biometricSubtitle: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    lineHeight: 18,
  },
  actions: {
    marginTop: 16,
    width: '100%',
  },
});
