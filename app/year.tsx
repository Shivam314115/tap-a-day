import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { YearHeatmap, NotebookBackground } from '@/src/components';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';

export default function YearScreen() {
  const theme = useTheme();
  const router = useRouter();

  const [currentYear, setCurrentYear] = useState<number>(new Date().getFullYear());
  const [yearCounts, setYearCounts] = useState<Record<string, number>>({});
  const [, setIsLoading] = useState<boolean>(true);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      async function loadYearData() {
        try {
          const counts = await localMemoryRepository.getItemCountsByDateForYear(currentYear);
          if (isMounted) {
            setYearCounts(counts);
            setIsLoading(false);
          }
        } catch {
          if (isMounted) {
            setIsLoading(false);
          }
        }
      }
      void loadYearData();
      return () => {
        isMounted = false;
      };
    }, [currentYear]),
  );

  const handleSelectDate = (dateStr: string) => {
    router.push({
      pathname: '/day/[date]',
      params: { date: dateStr },
    });
  };

  const handleSelectMonth = (_monthIndex: number) => {
    router.push('/(tabs)/calendar' as any);
  };

  return (
    <NotebookBackground variant="subtlePaper">
      <SafeAreaView style={styles.safeArea}>
        <View
          style={[
            styles.header,
            {
              backgroundColor: theme.colors.surface,
              borderBottomColor: theme.colors.outline,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.backButton,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons name="arrow-back" size={20} color={theme.colors.onSurface} />
          </Pressable>

          <Text
            style={[
              styles.headerTitle,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Year in Review
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open Insights and Summary"
            onPress={() => router.push('/insights' as any)}
            style={({ pressed }) => [
              styles.backButton,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.primary,
                borderRadius: theme.radii.full,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons name="analytics-outline" size={19} color={theme.colors.primary} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <YearHeatmap
            year={currentYear}
            itemCountsByDate={yearCounts}
            onSelectDate={handleSelectDate}
            onSelectMonth={handleSelectMonth}
            onChangeYear={(year) => setCurrentYear(year)}
          />
        </ScrollView>
      </SafeAreaView>
    </NotebookBackground>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPlaceholder: {
    width: 40,
  },
  headerTitle: {
    fontSize: 22,
    lineHeight: 28,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 40,
  },
});
