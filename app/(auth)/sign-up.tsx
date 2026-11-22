import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  ScrollView,
  Pressable,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/src/theme';
import { PrimaryButton, SecondaryButton } from '@/src/components';
import { useAuth } from '@/src/features/auth';
import { Ionicons } from '@expo/vector-icons';

type AuthMethod = 'email_otp' | 'phone_otp' | 'password';

export default function SignUpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [isSignUp, setIsSignUp] = useState<boolean>(params.mode !== 'login');
  const [method, setMethod] = useState<AuthMethod>('email_otp');

  // Input states
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const theme = useTheme();
  const {
    signInWithEmailOtp,
    signInWithPhoneOtp,
    verifyOtp,
    signUpWithPassword,
    signInWithPassword,
    signInWithGoogle,
  } = useAuth();

  const handleSendOtp = async () => {
    setLocalError(null);
    setSubmitting(true);

    if (method === 'email_otp') {
      if (!email.trim() || !email.includes('@')) {
        setLocalError('Please enter a valid email address.');
        setSubmitting(false);
        return;
      }
      const { error } = await signInWithEmailOtp(email.trim());
      setSubmitting(false);
      if (error) {
        setLocalError(error.message);
      } else {
        setOtpSent(true);
      }
    } else if (method === 'phone_otp') {
      if (!phone.trim() || phone.trim().length < 8) {
        setLocalError('Please enter a valid phone number with country code (e.g. +91...).');
        setSubmitting(false);
        return;
      }
      const { error } = await signInWithPhoneOtp(phone.trim());
      setSubmitting(false);
      if (error) {
        setLocalError(error.message);
      } else {
        setOtpSent(true);
      }
    }
  };

  const handleVerifyOtp = async () => {
    setLocalError(null);
    setSubmitting(true);

    if (!otpToken.trim() || otpToken.trim().length < 6) {
      setLocalError('Please enter the 6-digit verification code.');
      setSubmitting(false);
      return;
    }

    const { data: session, error } = await verifyOtp({
      email: method === 'email_otp' ? email.trim() : undefined,
      phone: method === 'phone_otp' ? phone.trim() : undefined,
      token: otpToken.trim(),
      type: method === 'phone_otp' ? 'sms' : isSignUp ? 'signup' : 'email',
    });

    setSubmitting(false);
    if (error) {
      setLocalError(error.message);
    } else if (session) {
      router.replace('/(onboarding)/interests' as any);
    }
  };

  const handlePasswordAuth = async () => {
    setLocalError(null);
    setSubmitting(true);

    if (!email.trim() || !password.trim()) {
      setLocalError('Please fill in both email and password.');
      setSubmitting(false);
      return;
    }

    if (isSignUp) {
      const { error } = await signUpWithPassword(email.trim(), password);
      setSubmitting(false);
      if (error) {
        setLocalError(error.message);
      } else {
        router.replace('/(onboarding)/interests' as any);
      }
    } else {
      const { data: session, error } = await signInWithPassword(email.trim(), password);
      setSubmitting(false);
      if (error) {
        setLocalError(error.message);
      } else if (session) {
        router.replace('/(onboarding)/interests' as any);
      }
    }
  };

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    const { error } = await signInWithGoogle();
    if (error) {
      setLocalError(error.message);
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
        {/* Header navigation back */}
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityLabel="Back to welcome screen"
          accessibilityRole="button"
        >
          <Ionicons name="arrow-back" size={24} color={theme.colors.onSurface} />
        </Pressable>

        {/* Heading */}
        <Text style={[styles.title, { color: theme.colors.onSurface }]}>
          {isSignUp ? 'Create your diary' : 'Welcome back'}
        </Text>
        <Text style={[styles.subtitle, { color: theme.colors.onSurfaceMuted }]}>
          {isSignUp
            ? 'Sign up to keep your memories safe and private forever.'
            : 'Log in to relive your moments.'}
        </Text>

        {/* Mode Toggle (Sign Up / Log In) */}
        <View
          style={[
            styles.modeToggle,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderRadius: theme.radii.sm,
              marginVertical: theme.spacing.lg,
            },
          ]}
        >
          <Pressable
            onPress={() => {
              setIsSignUp(true);
              setOtpSent(false);
              setLocalError(null);
            }}
            style={[
              styles.modeTab,
              isSignUp && {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.sm,
              },
            ]}
          >
            <Text
              style={[
                styles.modeTabText,
                { color: isSignUp ? theme.colors.primary : theme.colors.onSurfaceMuted },
              ]}
            >
              Sign Up
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setIsSignUp(false);
              setOtpSent(false);
              setLocalError(null);
            }}
            style={[
              styles.modeTab,
              !isSignUp && {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.sm,
              },
            ]}
          >
            <Text
              style={[
                styles.modeTabText,
                { color: !isSignUp ? theme.colors.primary : theme.colors.onSurfaceMuted },
              ]}
            >
              Log In
            </Text>
          </Pressable>
        </View>

        {/* Method Selector Tabs */}
        {!otpSent && (
          <View style={styles.methodSelector}>
            <Pressable
              onPress={() => {
                setMethod('email_otp');
                setLocalError(null);
              }}
              style={[
                styles.methodChip,
                {
                  borderColor:
                    method === 'email_otp' ? theme.colors.primary : theme.colors.outline,
                  backgroundColor:
                    method === 'email_otp'
                      ? theme.colors.surfaceVariant
                      : theme.colors.surface,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Text
                style={[
                  styles.methodText,
                  {
                    color:
                      method === 'email_otp' ? theme.colors.primary : theme.colors.onSurface,
                  },
                ]}
              >
                Email OTP
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setMethod('phone_otp');
                setLocalError(null);
              }}
              style={[
                styles.methodChip,
                {
                  borderColor:
                    method === 'phone_otp' ? theme.colors.primary : theme.colors.outline,
                  backgroundColor:
                    method === 'phone_otp'
                      ? theme.colors.surfaceVariant
                      : theme.colors.surface,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Text
                style={[
                  styles.methodText,
                  {
                    color:
                      method === 'phone_otp' ? theme.colors.primary : theme.colors.onSurface,
                  },
                ]}
              >
                Phone OTP
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setMethod('password');
                setLocalError(null);
              }}
              style={[
                styles.methodChip,
                {
                  borderColor:
                    method === 'password' ? theme.colors.primary : theme.colors.outline,
                  backgroundColor:
                    method === 'password'
                      ? theme.colors.surfaceVariant
                      : theme.colors.surface,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Text
                style={[
                  styles.methodText,
                  {
                    color:
                      method === 'password' ? theme.colors.primary : theme.colors.onSurface,
                  },
                ]}
              >
                Password
              </Text>
            </Pressable>
          </View>
        )}

        {/* Error Notification Alert */}
        {localError && (
          <View
            style={[
              styles.errorBox,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.danger,
                borderRadius: theme.radii.sm,
                padding: theme.spacing.md,
                marginVertical: theme.spacing.md,
              },
            ]}
          >
            <Ionicons name="alert-circle" size={18} color={theme.colors.danger} />
            <Text style={[styles.errorText, { color: theme.colors.danger }]}>{localError}</Text>
          </View>
        )}

        {/* Dynamic Form Content */}
        {otpSent ? (
          // OTP Verification Step
          <View style={styles.formContainer}>
            <Text
              style={[
                styles.label,
                { color: theme.colors.onSurface, marginBottom: theme.spacing.xs },
              ]}
            >
              Enter 6-digit code sent to {method === 'email_otp' ? email : phone}
            </Text>
            <TextInput
              value={otpToken}
              onChangeText={setOtpToken}
              placeholder="123456"
              placeholderTextColor={theme.colors.onSurfaceMuted}
              keyboardType="number-pad"
              maxLength={6}
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  color: theme.colors.onSurface,
                  borderRadius: theme.radii.sm,
                },
              ]}
            />
            <View style={{ height: theme.spacing.lg }} />
            <PrimaryButton
              title="Verify & Continue"
              loading={submitting}
              onPress={handleVerifyOtp}
            />
            <View style={{ height: theme.spacing.sm }} />
            <SecondaryButton
              title="Resend or change details"
              onPress={() => {
                setOtpSent(false);
                setOtpToken('');
              }}
            />
          </View>
        ) : (
          // Initial Credentials Input
          <View style={styles.formContainer}>
            {method === 'phone_otp' ? (
              <View>
                <Text
                  style={[
                    styles.label,
                    { color: theme.colors.onSurface, marginBottom: theme.spacing.xs },
                  ]}
                >
                  Phone Number (with country code)
                </Text>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="+91 98765 43210"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  keyboardType="phone-pad"
                  autoCapitalize="none"
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.outline,
                      color: theme.colors.onSurface,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                />
                <View style={{ height: theme.spacing.lg }} />
                <PrimaryButton
                  title="Send OTP"
                  loading={submitting}
                  onPress={handleSendOtp}
                />
              </View>
            ) : method === 'email_otp' ? (
              <View>
                <Text
                  style={[
                    styles.label,
                    { color: theme.colors.onSurface, marginBottom: theme.spacing.xs },
                  ]}
                >
                  Email Address
                </Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.outline,
                      color: theme.colors.onSurface,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                />
                <View style={{ height: theme.spacing.lg }} />
                <PrimaryButton
                  title="Send Magic Link / OTP"
                  loading={submitting}
                  onPress={handleSendOtp}
                />
              </View>
            ) : (
              <View>
                <Text
                  style={[
                    styles.label,
                    { color: theme.colors.onSurface, marginBottom: theme.spacing.xs },
                  ]}
                >
                  Email Address
                </Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.outline,
                      color: theme.colors.onSurface,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                />

                <Text
                  style={[
                    styles.label,
                    {
                      color: theme.colors.onSurface,
                      marginTop: theme.spacing.md,
                      marginBottom: theme.spacing.xs,
                    },
                  ]}
                >
                  Password
                </Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  secureTextEntry
                  autoCapitalize="none"
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.outline,
                      color: theme.colors.onSurface,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                />
                <View style={{ height: theme.spacing.lg }} />
                <PrimaryButton
                  title={isSignUp ? 'Sign Up' : 'Log In'}
                  loading={submitting}
                  onPress={handlePasswordAuth}
                />
              </View>
            )}

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: theme.colors.outline }]} />
              <Text style={[styles.dividerText, { color: theme.colors.onSurfaceMuted }]}>or</Text>
              <View style={[styles.dividerLine, { backgroundColor: theme.colors.outline }]} />
            </View>

            {/* Google OAuth Option */}
            <Pressable
              onPress={handleGoogleSignIn}
              style={[
                styles.googleButton,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                },
              ]}
              accessibilityLabel="Continue with Google"
              accessibilityRole="button"
            >
              <Ionicons name="logo-google" size={20} color={theme.colors.onSurface} />
              <Text style={[styles.googleButtonText, { color: theme.colors.onSurface }]}>
                Continue with Google
              </Text>
            </Pressable>
          </View>
        )}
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
    maxWidth: 420,
    alignSelf: 'center',
  },
  backButton: {
    marginBottom: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
  },
  title: {
    fontSize: 28,
    fontFamily: 'Lora_700Bold',
  },
  subtitle: {
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    marginTop: 6,
    lineHeight: 22,
  },
  modeToggle: {
    flexDirection: 'row',
    padding: 4,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  modeTabText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
  },
  methodSelector: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  methodChip: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderWidth: 1,
    alignItems: 'center',
  },
  methodText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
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
  formContainer: {
    width: '100%',
    marginTop: 8,
  },
  label: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
  },
  input: {
    height: 48,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    marginHorizontal: 12,
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderWidth: 1,
    gap: 12,
  },
  googleButtonText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
  },
});
