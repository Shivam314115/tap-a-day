import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/theme';
import { NotebookBackground } from '@/src/components';
import { useAppLockStore } from './appLockStore';
import { useAuth } from './useAuth';
import { Ionicons } from '@expo/vector-icons';

export default function LockScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { signOut } = useAuth();
  const {
    unlockWithPin,
    unlockWithBiometrics,
    biometricEnabled,
    lockoutUntil,
    resetLock,
  } = useAppLockStore();

  const [enteredPin, setEnteredPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState(() =>
    lockoutUntil ? Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000)) : 0,
  );

  const isLockedOut = secondsRemaining > 0;

  useEffect(() => {
    if (!lockoutUntil || Date.now() >= lockoutUntil) {
      return;
    }
    const updateCountdown = () => {
      const now = Date.now();
      const diff = Math.max(0, Math.ceil((lockoutUntil - now) / 1000));
      setSecondsRemaining(diff);
      if (diff === 0) {
        setErrorMsg(null);
      }
    };

    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [lockoutUntil]);

  useEffect(() => {
    if (biometricEnabled && !isLockedOut) {
      void unlockWithBiometrics();
    }
  }, [biometricEnabled, isLockedOut, unlockWithBiometrics]);

  const handlePinSubmit = useCallback(
    async (pinToVerify: string) => {
      setErrorMsg(null);
      const result = await unlockWithPin(pinToVerify);

      if (!result.success) {
        setErrorMsg(result.error || 'Incorrect PIN');
        setEnteredPin('');
      }
    },
    [unlockWithPin],
  );

  const handleKeyPress = (num: string) => {
    if (isLockedOut) return;

    setEnteredPin((prev) => {
      if (prev.length >= 4) return prev;
      const nextPin = prev + num;
      if (nextPin.length === 4) {
        void handlePinSubmit(nextPin);
      }
      return nextPin;
    });
  };

  const handleDelete = () => {
    if (isLockedOut) return;
    setEnteredPin((prev) => prev.slice(0, -1));
  };

  const handleBiometricPress = async () => {
    if (isLockedOut) return;
    setErrorMsg(null);
    const result = await unlockWithBiometrics();
    if (!result.success) {
      setErrorMsg(result.error || 'Biometric unlock failed');
    }
  };

  const handleForgotPin = () => {
    Alert.alert(
      'Forgot PIN?',
      'To reset your PIN, you must sign in again with your account credentials.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign In Again',
          style: 'destructive',
          onPress: async () => {
            await resetLock();
            await signOut();
            router.replace('/(auth)/sign-up?mode=login' as any);
          },
        },
      ],
    );
  };

  const keypadNumbers = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
  ];

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <NotebookBackground variant="subtlePaper">
        <View style={styles.container}>
          {/* Header Padlock & Brand */}
          <View style={styles.header}>
            <View
              style={[
                styles.iconWrapper,
                theme.shadows.paper,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.primary,
                  borderRadius: theme.radii.full,
                },
              ]}
            >
              <Ionicons name="lock-closed" size={26} color={theme.colors.primary} />
            </View>
            <Text
              style={[
                styles.title,
                {
                  color: theme.colors.onSurface,
                  fontFamily: theme.fonts.handwrittenCursive,
                },
              ]}
            >
              Tap a Day
            </Text>
            <Text
              style={[
                styles.subtitle,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              {isLockedOut
                ? `Too many failed attempts. Try again in ${secondsRemaining}s.`
                : 'Enter your PIN to unlock'}
            </Text>
          </View>

          {/* PIN Dots */}
          <View style={styles.dotsContainer}>
            {[0, 1, 2, 3].map((index) => {
              const isFilled = enteredPin.length > index;
              return (
                <View
                  key={index}
                  style={[
                    styles.dot,
                    {
                      backgroundColor: isFilled
                        ? theme.colors.primary
                        : theme.colors.surface,
                      borderColor: isFilled
                        ? theme.colors.inkOutline
                        : theme.colors.outline,
                      borderRadius: theme.radii.full,
                    },
                  ]}
                />
              );
            })}
          </View>

          {/* Error / Lockout Message */}
          {errorMsg && (
            <View style={styles.errorContainer}>
              <Text
                style={[
                  styles.errorText,
                  { color: theme.colors.danger, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                {errorMsg}
              </Text>
            </View>
          )}

          {/* Numeric Keypad */}
          <View style={styles.keypad}>
            {keypadNumbers.map((row, rowIndex) => (
              <View key={rowIndex} style={styles.keypadRow}>
                {row.map((num) => (
                  <Pressable
                    key={num}
                    onPress={() => handleKeyPress(num)}
                    disabled={isLockedOut}
                    style={({ pressed }) => [
                      styles.keypadButton,
                      theme.shadows.paper,
                      {
                        backgroundColor: pressed
                          ? theme.colors.surfaceVariant
                          : theme.colors.surface,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.full,
                        opacity: isLockedOut ? 0.4 : 1,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Number ${num}`}
                  >
                    <Text
                      style={[
                        styles.keypadButtonText,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      {num}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ))}

            <View style={styles.keypadRow}>
              {biometricEnabled ? (
                <Pressable
                  onPress={handleBiometricPress}
                  disabled={isLockedOut}
                  style={[
                    styles.keypadButtonAction,
                    { opacity: isLockedOut ? 0.4 : 1 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Unlock with biometrics"
                >
                  <Ionicons name="finger-print" size={28} color={theme.colors.primary} />
                </Pressable>
              ) : (
                <View style={styles.keypadButtonAction} />
              )}

              <Pressable
                onPress={() => handleKeyPress('0')}
                disabled={isLockedOut}
                style={({ pressed }) => [
                  styles.keypadButton,
                  theme.shadows.paper,
                  {
                    backgroundColor: pressed
                      ? theme.colors.surfaceVariant
                      : theme.colors.surface,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.full,
                    opacity: isLockedOut ? 0.4 : 1,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Number 0"
              >
                <Text
                  style={[
                    styles.keypadButtonText,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  0
                </Text>
              </Pressable>

              <Pressable
                onPress={handleDelete}
                disabled={isLockedOut || enteredPin.length === 0}
                style={[
                  styles.keypadButtonAction,
                  { opacity: isLockedOut || enteredPin.length === 0 ? 0.3 : 1 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Delete last digit"
              >
                <Ionicons name="backspace-outline" size={26} color={theme.colors.onSurface} />
              </Pressable>
            </View>
          </View>

          {/* Forgot PIN Link */}
          <View style={styles.footer}>
            <Pressable
              onPress={handleForgotPin}
              accessibilityRole="button"
              accessibilityLabel="Forgot PIN? Re-authenticate"
            >
              <Text
                style={[
                  styles.forgotPinText,
                  { color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                Forgot PIN? (Re-authenticate)
              </Text>
            </Pressable>
          </View>
        </View>
      </NotebookBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    zIndex: 99999,
  },
  container: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 58,
    paddingHorizontal: 24,
  },
  header: {
    alignItems: 'center',
  },
  iconWrapper: {
    width: 60,
    height: 60,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 36,
    lineHeight: 44,
  },
  subtitle: {
    fontSize: 14,
    marginTop: 6,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  dotsContainer: {
    flexDirection: 'row',
    gap: 18,
    marginVertical: 20,
  },
  dot: {
    width: 16,
    height: 16,
    borderWidth: 1.5,
  },
  errorContainer: {
    paddingHorizontal: 24,
    marginBottom: 10,
  },
  errorText: {
    fontSize: 13,
    textAlign: 'center',
  },
  keypad: {
    width: '100%',
    maxWidth: 280,
    gap: 14,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  keypadButton: {
    width: 72,
    height: 72,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  keypadButtonText: {
    fontSize: 26,
  },
  keypadButtonAction: {
    width: 72,
    height: 72,
    justifyContent: 'center',
    alignItems: 'center',
  },
  footer: {
    marginTop: 20,
    alignItems: 'center',
  },
  forgotPinText: {
    fontSize: 13,
    textDecorationLine: 'underline',
  },
});
