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
} from '@/src/components';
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
    <NotebookBackground variant="plainPaper">
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          <Pressable
            onPress={() => router.back()}
            style={[
              styles.backButton,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
              },
            ]}
            accessibilityLabel="Back to Settings"
          >
            <Ionicons name="arrow-back" size={20} color={theme.colors.onSurface} />
          </Pressable>

          <Text
            style={[
              styles.title,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.handwrittenNeat },
            ]}
          >
            Set or Change PIN
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            Enter a 4-digit PIN to protect your journal and keep your private thoughts secure.
          </Text>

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
              <Ionicons name="alert-circle" size={20} color={theme.colors.danger} />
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

          <View style={styles.inputGroup}>
            <Text
              style={[
                styles.inputLabel,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              4-Digit PIN
            </Text>
            <TextInput
              style={[
                styles.pinInput,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  color: theme.colors.onSurface,
                  borderRadius: theme.radii.sm,
                  fontFamily: theme.fonts.uiBold,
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

          <View style={styles.inputGroup}>
            <Text
              style={[
                styles.inputLabel,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              Confirm 4-Digit PIN
            </Text>
            <TextInput
              style={[
                styles.pinInput,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  color: theme.colors.onSurface,
                  borderRadius: theme.radii.sm,
                  fontFamily: theme.fonts.uiBold,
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

          {hasBiometrics && (
            <PaperSurface
              style={{
                padding: theme.spacing.md,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: 8,
                marginBottom: 28,
              }}
            >
              <View style={styles.biometricsInfo}>
                <Ionicons
                  name="finger-print"
                  size={22}
                  color={theme.colors.notebook.violet}
                />
                <View style={styles.biometricsTextContainer}>
                  <Text
                    style={[
                      styles.biometricsTitle,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                    ]}
                  >
                    Enable Biometric Unlock
                  </Text>
                  <Text
                    style={[
                      styles.biometricsSubtitle,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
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
                  false: theme.colors.surfaceVariant,
                  true: theme.colors.primary,
                }}
                thumbColor={theme.colors.surface}
                accessibilityLabel="Toggle biometric unlock"
              />
            </PaperSurface>
          )}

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
    </NotebookBackground>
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
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 24,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
  },
  inputGroup: {
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 13,
    marginBottom: 8,
  },
  pinInput: {
    height: 52,
    borderWidth: 1,
    fontSize: 24,
    textAlign: 'center',
    letterSpacing: 12,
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
    marginBottom: 2,
  },
  biometricsSubtitle: {
    fontSize: 13,
  },
  buttonContainer: {
    marginTop: 8,
    marginBottom: 40,
  },
});
