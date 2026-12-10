import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/src/theme';
import { localDb } from '@/src/platform/localDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { seedDevDataset } from '@/src/features/devSeed/seedDataset';
import {
  runSqliteBenchmarks,
  Phase0BenchmarkReport,
} from '@/src/features/devSeed/benchmarkRunner';

export default function DevBenchmarkScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { auto } = useLocalSearchParams<{ auto?: string }>();
  const [status, setStatus] = useState('Idle');
  const [report, setReport] = useState<Phase0BenchmarkReport | null>(null);
  const [uiMetrics, setUiMetrics] = useState<Record<string, number>>({});
  const isRunningRef = useRef(false);

  const handleRunSqlBenchmarks = useCallback(async () => {
    if (isRunningRef.current) return;
    isRunningRef.current = true;
    try {
      const result = await runSqliteBenchmarks(localDb, (stage) => {
        setStatus(stage);
      });
      setReport(result);
      setStatus('SQL benchmarks complete');
      console.log('[BENCH_SQL]', JSON.stringify(result));
    } catch (err: any) {
      setStatus(`Error: ${err?.message || 'unknown'}`);
    } finally {
      isRunningRef.current = false;
    }
  }, []);

  const handleRunEditorCycles = useCallback(async () => {
    if (isRunningRef.current) return;
    isRunningRef.current = true;
    const t0 = Date.now();
    try {
      for (let i = 1; i <= 20; i++) {
        setStatus(`Editor cycle ${i}/20`);
        router.push('/write?date=2026-12-07' as never);
        await new Promise((r) => setTimeout(r, 120));
        router.back();
        await new Promise((r) => setTimeout(r, 80));
      }
      const elapsed = Date.now() - t0;
      setUiMetrics((prev) => ({ ...prev, editor20CyclesMs: elapsed }));
      setStatus(`Completed 20 editor cycles in ${elapsed}ms`);
      console.log('[BENCH_CYCLES]', JSON.stringify({ cycles: 20, elapsedMs: elapsed }));
    } finally {
      isRunningRef.current = false;
    }
  }, [router]);

  useEffect(() => {
    if (auto === 'sql') {
      const t = setTimeout(() => {
        void handleRunSqlBenchmarks();
      }, 50);
      return () => clearTimeout(t);
    }
    if (auto === 'cycles') {
      const t = setTimeout(() => {
        void handleRunEditorCycles();
      }, 50);
      return () => clearTimeout(t);
    }
  }, [auto, handleRunSqlBenchmarks, handleRunEditorCycles]);

  const handleSeed2kOnly = async () => {
    setStatus('Seeding 2,000 entries...');
    await runLocalMigrations(localDb);
    const summary = await seedDevDataset(localDb, {
      entryCount: 2000,
      clearExisting: true,
      includeTenMediaDay: true,
    });
    setStatus(`Seeded ${summary.memoriesCreated} memories in ${summary.elapsedMs}ms`);
    console.log('[BENCH_SEED_2K]', JSON.stringify(summary));
  };

  const handleMeasureNavigation = (label: string, route: string) => {
    const start = Date.now();
    router.push(route as never);
    requestAnimationFrame(() => {
      setTimeout(() => {
        const elapsed = Date.now() - start;
        setUiMetrics((prev) => ({ ...prev, [label]: elapsed }));
        console.log(`[BENCH_NAV] ${label}=${elapsed}ms`);
      }, 0);
    });
  };

  const handleMeasureDragFps = () => {
    setStatus('Measuring 90-frame RAF loop...');
    const frameTimes: number[] = [];
    let last = performance.now();
    let count = 0;

    const tick = (now: number) => {
      frameTimes.push(now - last);
      last = now;
      count++;
      if (count < 90) {
        requestAnimationFrame(tick);
      } else {
        const avgMs =
          frameTimes.reduce((a, b) => a + b, 0) / Math.max(1, frameTimes.length);
        const fps = Math.round((1000 / Math.max(1, avgMs)) * 10) / 10;
        const maxFrameMs = Math.round(Math.max(...frameTimes) * 10) / 10;
        setUiMetrics((prev) => ({ ...prev, dragLoopFps: fps, worstFrameMs: maxFrameMs }));
        setStatus(`RAF FPS: ${fps} (worst ${maxFrameMs}ms)`);
        console.log('[BENCH_FPS]', JSON.stringify({ fps, maxFrameMs }));
      }
    };
    requestAnimationFrame(tick);
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: theme.colors.onSurface }]}>
          Dev Performance & Seed Harness
        </Text>
        <Text style={[styles.status, { color: theme.colors.onSurfaceMuted }]}>
          Status: {status}
        </Text>

        <View style={styles.buttons}>
          <Pressable
            testID="bench-run-sql"
            onPress={handleRunSqlBenchmarks}
            style={[styles.btn, { backgroundColor: theme.colors.primary }]}
          >
            <Text style={[styles.btnText, { color: theme.colors.onPrimary }]}>
              Run 1k / 5k / 2k SQL Benchmarks
            </Text>
          </Pressable>

          <Pressable
            testID="bench-seed-2k"
            onPress={handleSeed2kOnly}
            style={[
              styles.btn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderWidth: 1,
              },
            ]}
          >
            <Text style={[styles.btnText, { color: theme.colors.onSurface }]}>
              Seed 2,000 Entries Only
            </Text>
          </Pressable>

          <Pressable
            testID="bench-nav-today"
            onPress={() => handleMeasureNavigation('todayMs', '/(tabs)/home')}
            style={[
              styles.btn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderWidth: 1,
              },
            ]}
          >
            <Text style={[styles.btnText, { color: theme.colors.onSurface }]}>
              Open Today Screen
            </Text>
          </Pressable>

          <Pressable
            testID="bench-nav-day10"
            onPress={() => handleMeasureNavigation('day10Ms', '/day/2026-12-07')}
            style={[
              styles.btn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderWidth: 1,
              },
            ]}
          >
            <Text style={[styles.btnText, { color: theme.colors.onSurface }]}>
              Open 10-Media Day (2026-12-07)
            </Text>
          </Pressable>

          <Pressable
            testID="bench-nav-write"
            onPress={() => handleMeasureNavigation('writeMs', '/write?date=2026-12-07')}
            style={[
              styles.btn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderWidth: 1,
              },
            ]}
          >
            <Text style={[styles.btnText, { color: theme.colors.onSurface }]}>
              Open Write Canvas (2026-12-07)
            </Text>
          </Pressable>

          <Pressable
            testID="bench-fps"
            onPress={handleMeasureDragFps}
            style={[
              styles.btn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderWidth: 1,
              },
            ]}
          >
            <Text style={[styles.btnText, { color: theme.colors.onSurface }]}>
              Sample JS Frame Rate
            </Text>
          </Pressable>

          <Pressable
            testID="bench-editor-cycles"
            onPress={handleRunEditorCycles}
            style={[
              styles.btn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderWidth: 1,
              },
            ]}
          >
            <Text style={[styles.btnText, { color: theme.colors.onSurface }]}>
              Run 20 Editor Open/Close Cycles
            </Text>
          </Pressable>
        </View>

        {report && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
              },
            ]}
          >
            <Text style={[styles.cardTitle, { color: theme.colors.onSurface }]}>
              SQL Report
            </Text>
            <Text style={[styles.mono, { color: theme.colors.onSurface }]}>
              {JSON.stringify(report, null, 2)}
            </Text>
          </View>
        )}

        {Object.keys(uiMetrics).length > 0 && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
              },
            ]}
          >
            <Text style={[styles.cardTitle, { color: theme.colors.onSurface }]}>
              UI Metrics
            </Text>
            <Text style={[styles.mono, { color: theme.colors.onSurface }]}>
              {JSON.stringify(uiMetrics, null, 2)}
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 20, gap: 12 },
  title: { fontSize: 20, fontWeight: '700' },
  status: { fontSize: 14 },
  buttons: { gap: 10 },
  btn: {
    minHeight: 46,
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnText: { fontSize: 14, fontWeight: '600' },
  card: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', marginBottom: 6 },
  mono: { fontSize: 12, fontFamily: 'monospace' },
});
