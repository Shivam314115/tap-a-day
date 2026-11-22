import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/theme';
import { PrimaryButton } from '@/src/components';
import { useAuth } from '@/src/features/auth';
import { useProfileStore } from '@/src/features/profile';
import { CANONICAL_INTERESTS, InterestItem } from '@/src/config/interests';
import { Ionicons } from '@expo/vector-icons';

export default function InterestsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user } = useAuth();
  const { saveInterests, isLoading, error: storeError } = useProfileStore();

  const [selected, setSelected] = useState<string[]>(['daily_life']);
  const [localError, setLocalError] = useState<string | null>(null);

  const toggleInterest = (id: string) => {
    if (selected.includes(id)) {
      setSelected(selected.filter((item) => item !== id));
    } else {
      setSelected([...selected, id]);
    }
  };

  const handleContinue = async () => {
    setLocalError(null);
    if (selected.length === 0) {
      setLocalError('Please choose at least one interest to personalize your daily memories.');
      return;
    }

    const userId = user?.id || 'mock-user-id';
    const success = await saveInterests(userId, selected);

    if (success || !user) {
      // In dev or successful save, advance to App Lock setup
      router.push('/(onboarding)/lock-setup' as any);
    } else {
      setLocalError(storeError || 'Failed to save interests. Please try again.');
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
          Step 1 of 3
        </Text>

        {/* Heading */}
        <Text style={[styles.title, { color: theme.colors.onSurface }]}>
          What would you like to remember?
        </Text>
        <Text style={[styles.subtitle, { color: theme.colors.onSurfaceMuted }]}>
          Choose the moments that matter most to you. We will tailor your daily prompts to inspire
          your journal entries.
        </Text>

        {/* Error notification */}
        {(localError || storeError) && (
          <View
            style={[
              styles.errorBox,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.danger,
                borderRadius: theme.radii.sm,
                padding: theme.spacing.md,
                marginTop: theme.spacing.md,
              },
            ]}
          >
            <Ionicons name="alert-circle" size={18} color={theme.colors.danger} />
            <Text style={[styles.errorText, { color: theme.colors.danger }]}>
              {localError || storeError}
            </Text>
          </View>
        )}

        {/* Interests Grid / List */}
        <View style={styles.grid}>
          {CANONICAL_INTERESTS.map((interest: InterestItem) => {
            const isSelected = selected.includes(interest.id);
            return (
              <Pressable
                key={interest.id}
                onPress={() => toggleInterest(interest.id)}
                style={[
                  styles.interestCard,
                  {
                    backgroundColor: isSelected
                      ? theme.colors.surfaceVariant
                      : theme.colors.surface,
                    borderColor: isSelected
                      ? theme.colors.primary
                      : theme.colors.outline,
                    borderRadius: theme.radii.md,
                    padding: theme.spacing.lg,
                  },
                ]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={`${interest.label}: ${interest.description}`}
              >
                <View style={styles.interestHeader}>
                  <View style={styles.labelRow}>
                    <Ionicons
                      name={interest.iconName as any}
                      size={20}
                      color={isSelected ? theme.colors.primary : theme.colors.onSurfaceMuted}
                    />
                    <Text
                      style={[
                        styles.interestLabel,
                        {
                          color: isSelected
                            ? theme.colors.primary
                            : theme.colors.onSurface,
                        },
                      ]}
                    >
                      {interest.label}
                    </Text>
                  </View>
                  <Ionicons
                    name={isSelected ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={isSelected ? theme.colors.primary : theme.colors.outline}
                  />
                </View>
                <Text
                  style={[
                    styles.interestDesc,
                    {
                      color: isSelected
                        ? theme.colors.onSurface
                        : theme.colors.onSurfaceMuted,
                      marginTop: theme.spacing.xs,
                    },
                  ]}
                >
                  {interest.description}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Action Button */}
        <View style={styles.actions}>
          <PrimaryButton
            title="Continue to App Lock"
            loading={isLoading}
            onPress={handleContinue}
            accessibilityLabel="Save interests and continue to app lock setup"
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
    marginBottom: 16,
  },
  errorText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    flex: 1,
  },
  grid: {
    gap: 12,
    marginBottom: 32,
  },
  interestCard: {
    borderWidth: 1.5,
  },
  interestHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  interestLabel: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
  },
  interestDesc: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    lineHeight: 18,
    marginLeft: 30,
  },
  actions: {
    width: '100%',
  },
});
