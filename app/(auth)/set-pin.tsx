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
import { PrimaryButton } from '@/src/components';
import { useAppLockStore } from '@/src/features/auth';
import { appLock } from '@/src/platform';
import { Ionicons } from '@expo/vector-icons';

export default function SetPinScreen() {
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
      router.back();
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
        {/* Back navigation */}
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityLabel="Back to Settings"
        >
          <Ionicons name="arrow-back" size={24} color={theme.colors.onSurface} />
        </Pressable>

        {/* Heading */}
        <Text style={[styles.title, { color: theme.colors.onSurface }]}>
          Set or Change PIN
        </Text>
        <Text style={[styles.subtitle, { color: theme.colors.onSurfaceMuted }]}>
          Enter a 4-digit PIN to protect your journal and keep your private thoughts secure.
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
            <Ionicons name="alert-circle" size={20} color={theme.colors.danger} />
            <Text style={[styles.errorText, { color: theme.colors.danger }]}>
              {error}
            </Text>
          </View>
        )}

        {/* PIN input */}
        <View style={styles.inputGroup}>
          <Text style={[styles.inputLabel, { color: theme.colors.onSurface }]}>
            4-Digit PIN
          </Text>
          <TextInput
            style={[
              styles.pinInput,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                color: theme.colors.onSurface,
                borderRadius: theme.radii.md,
              },
            ]}
            keyboardType="number-pad"
            maxLength={4}
            secureTextEntry
            value={pin}
            onChangeText={(val) => {
              setPin(val.replace(/\D/g, ''));
              if (error) setError(null);
            }}
            placeholder="••••"
            placeholderTextColor={theme.colors.onSurfaceMuted}
            accessibilityLabel="4-digit PIN"
          />
        </View>

        {/* Confirm PIN input */}
        <View style={styles.inputGroup}>
          <Text style={[styles.inputLabel, { color: theme.colors.onSurface }]}>
            Confirm 4-Digit PIN
          </Text>
          <TextInput
            style={[
              styles.pinInput,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                color: theme.colors.onSurface,
                borderRadius: theme.radii.md,
              },
            ]}
            keyboardType="number-pad"
            maxLength={4}
            secureTextEntry
            value={confirmPin}
            onChangeText={(val) => {
              setConfirmPin(val.replace(/\D/g, ''));
              if (error) setError(null);
            }}
            placeholder="••••"
            placeholderTextColor={theme.colors.onSurfaceMuted}
            accessibilityLabel="Confirm 4-digit PIN"
          />
        </View>

        {/* Biometrics Toggle if available */}
        {hasBiometrics && (
          <View
            style={[
              styles.biometricsCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
                padding: theme.spacing.md,
              },
            ]}
          >
            <View style={styles.biometricsInfo}>
              <Ionicons
                name="finger-print"
                size={24}
                color={theme.colors.primary}
              />
              <View style={styles.biometricsTextContainer}>
                <Text
                  style={[
                    styles.biometricsTitle,
                    { color: theme.colors.onSurface },
                  ]}
                >
                  Enable Biometric Unlock
                </Text>
                <Text
                  style={[
                    styles.biometricsSubtitle,
                    { color: theme.colors.onSurfaceMuted },
                  ]}
                >
                  Unlock quickly using Fingerprint or Face ID
                </Text>
              </View>
            </View>
            <Switch
              value={enableBiometrics}
              onValueChange={setEnableBiometrics}
              trackColor={{
                false: theme.colors.outline,
                true: theme.colors.primary,
              }}
              thumbColor={theme.colors.surface}
              accessibilityLabel="Toggle biometric unlock"
            />
          </View>
        )}

        {/* Save button */}
        <View style={styles.buttonContainer}>
          <PrimaryButton
            title={submitting ? 'Saving...' : 'Save PIN'}
            onPress={handleSave}
            disabled={submitting || pin.length !== 4 || confirmPin.length !== 4}
            accessibilityLabel="Save PIN"
          />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
  },
  content: {
    flex: 1,
    padding: 24,
    paddingTop: 48,
  },
  backButton: {
    marginBottom: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
  },
  title: {
    fontSize: 24,
    fontFamily: 'Lora_600SemiBold',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    lineHeight: 22,
    marginBottom: 28,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    marginBottom: 8,
  },
  pinInput: {
    height: 52,
    borderWidth: 1,
    fontSize: 24,
    textAlign: 'center',
    letterSpacing: 12,
  },
  biometricsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    marginTop: 8,
    marginBottom: 32,
  },
  biometricsInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  biometricsTextContainer: {
    flex: 1,
  },
  biometricsTitle: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    marginBottom: 2,
  },
  biometricsSubtitle: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
  },
  buttonContainer: {
    marginTop: 16,
    marginBottom: 40,
  },
});
