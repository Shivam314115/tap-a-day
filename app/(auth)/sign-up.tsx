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
import { PrimaryButton } from '@/src/components';
import { useAuth, useAuthStore } from '@/src/features/auth';
import { Ionicons } from '@expo/vector-icons';

export default function SignUpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [isSignUp, setIsSignUp] = useState<boolean>(params.mode !== 'login');

  // Input states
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
      const { data: session, error } = await signInWithPassword(email.trim(), password);
      setSubmitting(false);
      if (error) {
        setLocalError(error.message);
      } else if (session) {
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
              setLocalError(null);
            }}
            style={[
              styles.modeTab,
              isSignUp && {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.sm,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Switch to sign up"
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
              setLocalError(null);
            }}
            style={[
              styles.modeTab,
              !isSignUp && {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radii.sm,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Switch to log in"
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
                marginBottom: theme.spacing.md,
              },
            ]}
          >
            <Ionicons name="alert-circle" size={18} color={theme.colors.danger} />
            <Text style={[styles.errorText, { color: theme.colors.danger }]}>{localError}</Text>
          </View>
        )}

        {/* Password Form Content */}
        <View style={styles.formContainer}>
          <Text
            style={[
              styles.label,
              { color: theme.colors.onSurface, marginBottom: theme.spacing.xs },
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

          {/* Divider */}
          <View style={styles.dividerRow}>
            <View style={[styles.dividerLine, { backgroundColor: theme.colors.outline }]} />
            <Text style={[styles.dividerText, { color: theme.colors.onSurfaceMuted }]}>or</Text>
            <View style={[styles.dividerLine, { backgroundColor: theme.colors.outline }]} />
          </View>

          {/* Google Sign In Option */}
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
