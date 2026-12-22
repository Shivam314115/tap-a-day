import React, { useState, useEffect } from 'react';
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
import {
  PrimaryButton,
  NotebookBackground,
  PaperSurface,
} from '@/src/components';
import { useAuth, useAuthStore } from '@/src/features/auth';
import { Ionicons } from '@expo/vector-icons';
import { isFeatureEnabled } from '@/src/config/features';

export default function SignUpScreen() {
  const router = useRouter();
  const cloudAccountEnabled = isFeatureEnabled('cloudAccount');
  const params = useLocalSearchParams<{ mode?: string }>();
  const [isSignUp, setIsSignUp] = useState<boolean>(params.mode !== 'login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const theme = useTheme();
  const { signUpWithPassword, signInWithPassword, signInWithGoogle } = useAuth();
  const { user, session } = useAuthStore();

  useEffect(() => {
    if (user || session) {
      router.replace('/(tabs)/home' as any);
    }
  }, [user, session, router]);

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
        if (
          error.message.toLowerCase().includes('already exists') ||
          error.message.toLowerCase().includes('already registered')
        ) {
          setIsSignUp(false);
        }
      } else {
        router.replace('/(onboarding)/interests' as any);
      }
    } else {
      const { data: authSession, error } = await signInWithPassword(email.trim(), password);
      setSubmitting(false);
      if (error) {
        setLocalError(error.message);
      } else if (authSession) {
        router.replace('/(tabs)/home' as any);
      }
    }
  };

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    setSubmitting(true);
    const { data, error } = await signInWithGoogle();
    setSubmitting(false);
    if (error) {
      setLocalError(error.message);
    } else {
      const activeSession = data?.session || useAuthStore.getState().session;
      if (activeSession) {
        router.replace('/(tabs)/home' as any);
      }
    }
  };

  if (!cloudAccountEnabled) {
    return (
      <NotebookBackground variant="subtlePaper">
        <ScrollView contentContainerStyle={styles.scrollContainer}>
          <View style={styles.content}>
            <Text
              style={[
                styles.title,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
              ]}
            >
              Local-First Journal
            </Text>
            <Text
              style={[
                styles.subtitle,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Cloud accounts are turned off in this private local-first build. Your diary stays on this device.
            </Text>
            <PrimaryButton
              title="Continue to Private Journal"
              onPress={() => router.replace('/(onboarding)/first-memory' as any)}
              accessibilityLabel="Continue to Private Journal"
            />
          </View>
        </ScrollView>
      </NotebookBackground>
    );
  }

  return (
    <NotebookBackground variant="subtlePaper">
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
            accessibilityLabel="Back to welcome screen"
            accessibilityRole="button"
          >
            <Ionicons name="arrow-back" size={20} color={theme.colors.onSurface} />
          </Pressable>

          <Text
            style={[
              styles.title,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            {isSignUp ? 'Create your diary' : 'Welcome back'}
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            {isSignUp
              ? 'Sign up to keep your memories safe and private forever.'
              : 'Log in to relive your moments.'}
          </Text>

          {/* Mode Toggle */}
          <View
            style={[
              styles.modeToggle,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.sm,
                marginVertical: theme.spacing.lg,
              },
            ]}
          >
            <Pressable
              onPress={() => {
                setIsSignUp(true);
                setLocalError(null);
              }}
              style={[
                styles.modeTab,
                isSignUp && {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.sm,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Switch to sign up"
            >
              <Text
                style={[
                  styles.modeTabText,
                  {
                    color: isSignUp
                      ? theme.colors.onPrimary
                      : theme.colors.onSurfaceMuted,
                    fontFamily: theme.fonts.uiSemiBold,
                  },
                ]}
              >
                Sign Up
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setIsSignUp(false);
                setLocalError(null);
              }}
              style={[
                styles.modeTab,
                !isSignUp && {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.sm,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Switch to log in"
            >
              <Text
                style={[
                  styles.modeTabText,
                  {
                    color: !isSignUp
                      ? theme.colors.onPrimary
                      : theme.colors.onSurfaceMuted,
                    fontFamily: theme.fonts.uiSemiBold,
                  },
                ]}
              >
                Log In
              </Text>
            </Pressable>
          </View>

          {localError && (
            <PaperSurface
              style={{
                borderColor: theme.colors.danger,
                padding: theme.spacing.md,
                marginBottom: theme.spacing.md,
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
                {localError}
              </Text>
            </PaperSurface>
          )}

          <View style={styles.formContainer}>
            <Text
              style={[
                styles.label,
                {
                  color: theme.colors.onSurface,
                  marginBottom: theme.spacing.xs,
                  fontFamily: theme.fonts.uiSemiBold,
                },
              ]}
            >
              Email
            </Text>
            <TextInput
              accessibilityLabel="Enter email address"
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
                  fontFamily: theme.fonts.ui,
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
                  fontFamily: theme.fonts.uiSemiBold,
                },
              ]}
            >
              Password
            </Text>
            <TextInput
              accessibilityLabel="Enter password"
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
                  fontFamily: theme.fonts.ui,
                },
              ]}
            />

            <View style={{ height: theme.spacing.lg }} />
            <PrimaryButton
              title={isSignUp ? 'Sign Up' : 'Log In'}
              loading={submitting}
              onPress={handlePasswordAuth}
              accessibilityLabel={isSignUp ? 'Sign Up' : 'Log In'}
            />

            <View style={styles.dividerRow}>
              <View
                style={[
                  styles.dividerLine,
                  { backgroundColor: theme.colors.notebook.notebookBlue },
                ]}
              />
              <Text
                style={[
                  styles.dividerText,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                OR
              </Text>
              <View
                style={[
                  styles.dividerLine,
                  { backgroundColor: theme.colors.notebook.notebookBlue },
                ]}
              />
            </View>

            <Pressable
              onPress={handleGoogleSignIn}
              style={({ pressed }) => [
                styles.googleButton,
                theme.shadows.paper,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.inkOutline,
                  borderRadius: theme.radii.sm,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
              accessibilityLabel="Continue with Google"
              accessibilityRole="button"
            >
              <Ionicons name="logo-google" size={18} color={theme.colors.primary} />
              <Text
                style={[
                  styles.googleButtonText,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                Continue with Google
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
    maxWidth: 420,
    alignSelf: 'center',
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
    fontSize: 32,
    lineHeight: 38,
  },
  subtitle: {
    fontSize: 15,
    marginTop: 4,
    lineHeight: 22,
  },
  modeToggle: {
    flexDirection: 'row',
    padding: 4,
    borderWidth: 1,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  modeTabText: {
    fontSize: 14,
  },
  errorText: {
    fontSize: 13,
    flex: 1,
  },
  formContainer: {
    width: '100%',
    marginTop: 6,
  },
  label: {
    fontSize: 13,
  },
  input: {
    height: 48,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 22,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    marginHorizontal: 12,
    fontSize: 12,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderWidth: 1,
    gap: 10,
  },
  googleButtonText: {
    fontSize: 15,
  },
});
