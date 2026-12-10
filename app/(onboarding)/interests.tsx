import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@/src/theme';
import {
  PrimaryButton,
  SecondaryButton,
  NotebookBackground,
  PaperSurface,
} from '@/src/components';
import { useAuth } from '@/src/features/auth';
import { useProfileStore } from '@/src/features/profile';
import { CANONICAL_INTERESTS, InterestItem } from '@/src/config/interests';
import { Ionicons } from '@expo/vector-icons';

export default function InterestsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ from?: string }>();
  const isFromSettings = params.from === 'settings';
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
      if (isFromSettings) {
        router.back();
      } else {
        router.replace('/(tabs)/home' as any);
      }
    } else {
      setLocalError(storeError || 'Failed to save interests. Please try again.');
    }
  };

  return (
    <NotebookBackground variant="subtlePaper">
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.content}>
          <Text
            style={[
              styles.stepIndicator,
              { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Optional Personalization
          </Text>

          <Text
            style={[
              styles.title,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            What would you like to remember?
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            Choose the moments that matter most to you. We will tailor your daily prompts to inspire
            your journal entries.
          </Text>

          {(localError || storeError) && (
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
                {localError || storeError}
              </Text>
            </PaperSurface>
          )}

          <View style={styles.grid}>
            {CANONICAL_INTERESTS.map((interest: InterestItem) => {
              const isSelected = selected.includes(interest.id);
              return (
                <Pressable
                  key={interest.id}
                  onPress={() => toggleInterest(interest.id)}
                  style={({ pressed }) => [
                    styles.interestCard,
                    isSelected ? theme.shadows.paper : undefined,
                    {
                      backgroundColor: isSelected
                        ? theme.colors.surface
                        : theme.colors.surfaceVariant,
                      borderColor: isSelected
                        ? theme.colors.primary
                        : theme.colors.outline,
                      borderWidth: isSelected ? 1.5 : 1,
                      borderRadius: theme.radii.sm,
                      padding: theme.spacing.lg,
                      opacity: pressed ? 0.85 : 1,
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
                        color={
                          isSelected
                            ? theme.colors.primary
                            : theme.colors.notebook.violet
                        }
                      />
                      <Text
                        style={[
                          styles.interestLabel,
                          {
                            color: theme.colors.onSurface,
                            fontFamily: theme.fonts.uiSemiBold,
                          },
                        ]}
                      >
                        {interest.label}
                      </Text>
                    </View>
                    <Ionicons
                      name={isSelected ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={
                        isSelected
                          ? theme.colors.primary
                          : theme.colors.onSurfaceMuted
                      }
                    />
                  </View>
                  <Text
                    style={[
                      styles.interestDesc,
                      {
                        color: theme.colors.onSurfaceMuted,
                        marginTop: theme.spacing.xs,
                        fontFamily: theme.fonts.ui,
                      },
                    ]}
                  >
                    {interest.description}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.actions}>
            <PrimaryButton
              title={isFromSettings ? 'Save Interests' : 'Continue to Journal'}
              loading={isLoading}
              onPress={handleContinue}
              accessibilityLabel="Save interests and continue"
            />
            {isFromSettings && (
              <>
                <View style={{ height: theme.spacing.sm }} />
                <SecondaryButton
                  title="Cancel"
                  onPress={() => router.back()}
                  accessibilityLabel="Cancel changing interests"
                />
              </>
            )}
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
    fontSize: 15,
    marginTop: 6,
    lineHeight: 22,
    marginBottom: 22,
  },
  errorText: {
    fontSize: 13,
    flex: 1,
  },
  grid: {
    gap: 12,
    marginBottom: 28,
  },
  interestCard: {},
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
  },
  interestDesc: {
    fontSize: 13,
    lineHeight: 18,
    marginLeft: 30,
  },
  actions: {
    width: '100%',
  },
});
