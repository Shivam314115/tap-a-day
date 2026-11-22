import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { YearHeatmap } from '@/src/components/YearHeatmap';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';

export default function YearScreen() {
  const theme = useTheme();
  const router = useRouter();

  const [currentYear, setCurrentYear] = useState<number>(new Date().getFullYear());
  const [yearCounts, setYearCounts] = useState<Record<string, number>>({});
  const [, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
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
  }, [currentYear]);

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
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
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
          style={styles.backButton}
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color={theme.colors.onSurface}
          />
        </Pressable>

        <Text
          style={[
            styles.headerTitle,
            { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
          ]}
        >
          Year in Review
        </Text>

        <View style={styles.backButton} />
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
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
});
