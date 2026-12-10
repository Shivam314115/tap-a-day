import React, { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useTheme } from '@/src/theme';
import {
  NotebookBackground,
  PaperDivider,
  PaperSurface,
  PaywallGate,
} from '@/src/components';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { chaptersRepository } from '@/src/features/retention/chaptersAndTemplates';
import {
  CAPSULE_HONESTY_DISCLOSURE,
  capsulesRepository,
  LocalCapsule,
} from '@/src/features/retention/capsulesRepository';
import {
  composePastYouLetter,
  PastYouLetter,
} from '@/src/features/retention/echoesAndLetters';
import {
  collectibleSealsRepository,
  cringeProudRepository,
  CringeProudVerdict,
  pickCringeOrProudCandidate,
  pickRouletteMemory,
  summarizeCringeProudTally,
  UnlockedSeal,
} from '@/src/features/retention/rouletteCringeSeals';
import {
  assembleDayDraftFromSignals,
  computeTopJournalRegions,
  configureTimeMapPings,
  DayDraftAssembly,
  DayDraftSettings,
  formatHourMinuteLabel,
  getOptionalTodayStepsIfPermitted,
  getPlatformGeofenceLimit,
  getTimeMapOptIn,
  isTimeMapGeofenceSupported,
  loadDayDraftSettings,
  saveDayDraftAsEntry,
  saveDayDraftSettings,
  scanTodayMediaForDraft,
} from '@/src/features/retention/dayDraftAndGeofence';
import { haptics } from '@/src/platform/haptics';

export default function RetentionHubScreen() {
  const theme = useTheme();
  const router = useRouter();

  const [draftSettings, setDraftSettings] = useState<DayDraftSettings>({
    enabled: false,
    hour: 21,
    minute: 0,
    includeSteps: false,
    cachedWeatherLabel: null,
  });
  const [assembledDraft, setAssembledDraft] = useState<DayDraftAssembly | null>(null);
  const [rouletteResult, setRouletteResult] = useState<LocalMemory | null>(null);
  const [capsules, setCapsules] = useState<LocalCapsule[]>([]);
  const [pastLetter, setPastLetter] = useState<PastYouLetter | null>(null);
  const [cringeCandidate, setCringeCandidate] = useState<{
    memory: LocalMemory;
    isAtLeastTwoYearsOld: boolean;
  } | null>(null);
  const [cringeTally, setCringeTally] = useState({ proudCount: 0, cringeCount: 0, total: 0 });
  const [seals, setSeals] = useState<UnlockedSeal[]>([]);
  const [timeMapEnabled, setTimeMapEnabled] = useState(false);
  const [timeMapStatus, setTimeMapStatus] = useState('');
  const [topPlaceCount, setTopPlaceCount] = useState(0);

  const loadAll = useCallback(async () => {
    const [
      allMemories,
      allItems,
      sealedIds,
      capList,
      votes,
      chapters,
      draftPref,
      mapOptIn,
    ] = await Promise.all([
      localMemoryRepository.getAllMemories(),
      localMemoryRepository.getAllItems(),
      capsulesRepository.getSealedMemoryIds(),
      capsulesRepository.listCapsules(),
      cringeProudRepository.listVotes(),
      chaptersRepository.listChapters(),
      loadDayDraftSettings(),
      getTimeMapOptIn(),
    ]);

    const itemMap = new Map<string, LocalMemoryItem[]>();
    for (const it of allItems) {
      const list = itemMap.get(it.memory_id);
      if (list) list.push(it);
      else itemMap.set(it.memory_id, [it]);
    }

    const { openedAfterOneYearCount } = await capsulesRepository.unlockDueCapsules();
    const reviewedIds = new Set(votes.map((v) => v.memory_id));
    const unlockedSeals = await collectibleSealsRepository.evaluateAndUnlockSeals({
      memories: allMemories,
      hasVoiceMemo: allItems.some((i) => i.item_type === 'voice'),
      openedAfterOneYearCount,
      chaptersCount: chapters.length,
      cringeProudCount: votes.length,
    });

    setDraftSettings(draftPref);
    setCapsules(capList);
    setPastLetter(composePastYouLetter(allMemories, itemMap, sealedIds, new Date()));
    setCringeCandidate(
      pickCringeOrProudCandidate({
        memories: allMemories,
        reviewedMemoryIds: reviewedIds,
        sealedMemoryIds: sealedIds,
      }),
    );
    const tally = summarizeCringeProudTally(votes);
    setCringeTally({ proudCount: tally.proudCount, cringeCount: tally.cringeCount, total: tally.total });
    setSeals(unlockedSeals);
    setTimeMapEnabled(mapOptIn);
    const regions = computeTopJournalRegions(allMemories, itemMap);
    setTopPlaceCount(regions.length);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll]),
  );

  const handleToggleDayDraft = async (enabled: boolean) => {
    haptics.selection();
    const next = { ...draftSettings, enabled };
    setDraftSettings(next);
    await saveDayDraftSettings(next);
  };

  const handleAssembleDraftNow = async () => {
    haptics.selection();
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const [{ photos }, stepsCount] = await Promise.all([
      scanTodayMediaForDraft(new Date()),
      draftSettings.includeSteps ? getOptionalTodayStepsIfPermitted() : Promise.resolve(null),
    ]);
    const draft = assembleDayDraftFromSignals({
      date: todayStr,
      photos,
      cachedWeather: draftSettings.cachedWeatherLabel,
      stepsCount,
    });
    setAssembledDraft(draft);
  };

  const handleKeepDraft = async () => {
    if (!assembledDraft) return;
    await saveDayDraftAsEntry(assembledDraft);
    const d = assembledDraft.date;
    setAssembledDraft(null);
    router.push({ pathname: '/day/[date]' as any, params: { date: d } });
  };

  const handleSpinRoulette = async (mode: 'any' | 'weighted_photo_mood') => {
    haptics.selection();
    const [mems, items, sealedIds] = await Promise.all([
      localMemoryRepository.getAllMemories(),
      localMemoryRepository.getAllItems(),
      capsulesRepository.getSealedMemoryIds(),
    ]);
    const itemMap = new Map<string, LocalMemoryItem[]>();
    for (const it of items) {
      const list = itemMap.get(it.memory_id);
      if (list) list.push(it);
      else itemMap.set(it.memory_id, [it]);
    }
    const picked = pickRouletteMemory({
      memories: mems,
      itemsByMemoryId: itemMap,
      sealedMemoryIds: sealedIds,
      mode,
    });
    if (!picked) {
      Alert.alert('Memory Roulette', 'Add at least one past entry first.');
      return;
    }
    setRouletteResult(picked);
  };

  const handleCringeVote = async (verdict: CringeProudVerdict) => {
    if (!cringeCandidate) return;
    haptics.selection();
    await cringeProudRepository.saveVote(cringeCandidate.memory.id, verdict);
    await loadAll();
  };

  const handleToggleTimeMap = async (enabled: boolean) => {
    haptics.selection();
    const [mems, items] = await Promise.all([
      localMemoryRepository.getAllMemories(),
      localMemoryRepository.getAllItems(),
    ]);
    const itemMap = new Map<string, LocalMemoryItem[]>();
    for (const it of items) {
      const list = itemMap.get(it.memory_id);
      if (list) list.push(it);
      else itemMap.set(it.memory_id, [it]);
    }
    const regions = computeTopJournalRegions(mems, itemMap);
    const res = await configureTimeMapPings({ enabled, regions });
    setTimeMapEnabled(enabled && res.ok);
    setTimeMapStatus(res.message);
  };

  return (
    <NotebookBackground variant="plainPaper">
      <SafeAreaView style={styles.safeArea}>
        <View
          style={[
            styles.header,
            { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.outline },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.onSurface} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
            Rituals & Vault
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* 3.1 Day Draft */}
          <PaywallGate feature="dayDraft">
            <PaperSurface style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                    Evening Day Draft
                  </Text>
                  <Text style={[styles.subline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                    Daily reminder at {formatHourMinuteLabel(draftSettings.hour, draftSettings.minute)} from today&apos;s photos & EXIF places.
                  </Text>
                </View>
                <Switch
                  accessibilityLabel="Toggle Evening Day Draft"
                  value={draftSettings.enabled}
                  onValueChange={(v) => void handleToggleDayDraft(v)}
                  trackColor={{ false: theme.colors.surfaceVariant, true: theme.colors.primary }}
                  thumbColor={theme.colors.surface}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Assemble Day Draft now"
                onPress={() => void handleAssembleDraftNow()}
                style={[styles.outlineBtn, { borderColor: theme.colors.primary, borderRadius: theme.radii.sm }]}
              >
                <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>
                  Assemble Tonight&apos;s Draft Now
                </Text>
              </Pressable>
              {assembledDraft && (
                <View style={[styles.subCard, { borderColor: theme.colors.outline, backgroundColor: theme.colors.background, borderRadius: theme.radii.sm }]}>
                  <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold, fontSize: 14 }}>
                    {assembledDraft.title} ({assembledDraft.photos.length} photos)
                  </Text>
                  <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 13 }}>
                    {assembledDraft.bodyText}
                  </Text>
                  <View style={styles.btnRow}>
                    <Pressable onPress={() => void handleKeepDraft()} style={[styles.smallBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                      <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>Keep</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setAssembledDraft(null);
                        router.push({ pathname: '/write' as any, params: { date: assembledDraft.date, prompt: assembledDraft.bodyText } });
                      }}
                      style={[styles.smallBtn, { borderColor: theme.colors.outline, borderWidth: 1, borderRadius: theme.radii.sm }]}
                    >
                      <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold, fontSize: 12 }}>Edit</Text>
                    </Pressable>
                    <Pressable onPress={() => setAssembledDraft(null)} style={[styles.smallBtn, { borderColor: theme.colors.danger, borderWidth: 1, borderRadius: theme.radii.sm }]}>
                      <Text style={{ color: theme.colors.danger, fontFamily: theme.fonts.uiSemiBold, fontSize: 12 }}>Discard</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </PaperSurface>
          </PaywallGate>

          {/* 3.3 Memory Roulette */}
          <PaywallGate feature="memoryRoulette">
            <PaperSurface style={styles.card}>
              <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                Memory Roulette
              </Text>
              <View style={styles.btnRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Pick any random past day"
                  onPress={() => void handleSpinRoulette('any')}
                  style={[styles.smallBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>Random Day</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Pick random day weighted toward photos and high mood"
                  onPress={() => void handleSpinRoulette('weighted_photo_mood')}
                  style={[styles.smallBtn, { borderColor: theme.colors.notebook.violet, borderWidth: 1, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>Photos & Bright Moods</Text>
                </Pressable>
              </View>
              {rouletteResult && (
                <Pressable
                  onPress={() => router.push({ pathname: '/day/[date]' as any, params: { date: rouletteResult.date } })}
                  style={[styles.subCard, { borderColor: theme.colors.outline, backgroundColor: theme.colors.background, borderRadius: theme.radii.sm }]}
                >
                  <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>
                    {rouletteResult.date} {rouletteResult.mood ? `· ${rouletteResult.mood}` : ''}
                  </Text>
                  <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.ui, fontSize: 14 }}>
                    {rouletteResult.title || 'Open this remembered page'}
                  </Text>
                </Pressable>
              )}
            </PaperSurface>
          </PaywallGate>

          {/* 3.8 Past-You Letters */}
          <PaywallGate feature="pastYouLetters">
            <PaperSurface style={styles.card}>
              <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                Past-You Letter
              </Text>
              {pastLetter ? (
                <View style={{ gap: 6 }}>
                  <Text style={[styles.subline, { color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold }]}>
                    From {pastLetter.monthLabel} ({pastLetter.priorYear}):
                  </Text>
                  {pastLetter.quotes.map((q, idx) => (
                    <Text key={`quote-${idx}`} style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.ui, fontSize: 13, lineHeight: 19 }}>
                      &ldquo;{q.sentence}&rdquo; — {q.date}
                    </Text>
                  ))}
                </View>
              ) : (
                <Text style={[styles.subline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                  Monthly letters quote sentences written one year earlier, verbatim with dates. None from {new Date().getFullYear() - 1} yet.
                </Text>
              )}
            </PaperSurface>
          </PaywallGate>

          {/* 3.9 Cringe or Proud */}
          <PaywallGate feature="cringeOrProud">
            <PaperSurface style={styles.card}>
              <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                Cringe or Proud ({cringeTally.proudCount} proud · {cringeTally.cringeCount} cringe)
              </Text>
              {cringeCandidate ? (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.subline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                    {cringeCandidate.isAtLeastTwoYearsOld
                      ? `From 2+ years ago (${cringeCandidate.memory.date})`
                      : `Oldest available memory (${cringeCandidate.memory.date})`}
                  </Text>
                  <Pressable onPress={() => router.push({ pathname: '/day/[date]' as any, params: { date: cringeCandidate.memory.date } })}>
                    <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiBold, fontSize: 15 }}>
                      {cringeCandidate.memory.title || cringeCandidate.memory.date}
                    </Text>
                  </Pressable>
                  <View style={styles.btnRow}>
                    <Pressable onPress={() => void handleCringeVote('proud')} style={[styles.smallBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                      <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>Proud</Text>
                    </Pressable>
                    <Pressable onPress={() => void handleCringeVote('cringe')} style={[styles.smallBtn, { borderColor: theme.colors.outline, borderWidth: 1, borderRadius: theme.radii.sm }]}>
                      <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>Cringe</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Text style={[styles.subline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                  Record entries over time to revisit older reflections here.
                </Text>
              )}
            </PaperSurface>
          </PaywallGate>

          {/* 3.4 Time Capsules Summary */}
          <PaywallGate feature="timeCapsules">
            <PaperSurface style={styles.card}>
              <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                Time Capsules ({capsules.length})
              </Text>
              <Text style={[styles.subline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                {CAPSULE_HONESTY_DISCLOSURE}
              </Text>
              {capsules.map((cap) => (
                <View key={cap.id} style={[styles.subCard, { borderColor: theme.colors.outline, backgroundColor: theme.colors.background, borderRadius: theme.radii.sm }]}>
                  <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>
                    {cap.unlocked_at ? `Unlocked on ${cap.unlocked_at.slice(0, 10)}` : `Sealed until ${cap.unlock_date}`}
                  </Text>
                  {cap.hint ? (
                    <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 12 }}>
                      Hint: {cap.hint}
                    </Text>
                  ) : null}
                </View>
              ))}
            </PaperSurface>
          </PaywallGate>

          {/* 3.10 Collectible Seals */}
          <PaywallGate feature="collectibleSeals">
            <PaperSurface style={styles.card}>
              <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                Collectible Seals ({seals.filter((s) => s.unlocked).length}/{seals.length})
              </Text>
              <PaperDivider />
              {seals.map((seal) => (
                <View key={seal.key} style={styles.sealRow}>
                  <Ionicons
                    name={seal.icon as any}
                    size={20}
                    color={seal.unlocked ? theme.colors.primary : theme.colors.onSurfaceMuted}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: seal.unlocked ? theme.colors.onSurface : theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>
                      {seal.title} {seal.unlocked ? '· Unlocked' : ''}
                    </Text>
                    <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 12 }}>
                      {seal.description}
                    </Text>
                  </View>
                </View>
              ))}
            </PaperSurface>
          </PaywallGate>

          {/* 3.11 Time Map Pings */}
          <PaywallGate feature="timeMapPings">
            <PaperSurface style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.sectionTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                    Time Map Pings
                  </Text>
                  <Text style={[styles.subline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                    Opt-in local geofences around your top {Math.min(topPlaceCount, getPlatformGeofenceLimit())} journal places (limit {getPlatformGeofenceLimit()}). Needs a dev/release build.
                  </Text>
                </View>
                <Switch
                  accessibilityLabel="Toggle Time Map Pings geofences"
                  value={timeMapEnabled}
                  disabled={!isTimeMapGeofenceSupported()}
                  onValueChange={(v) => void handleToggleTimeMap(v)}
                  trackColor={{ false: theme.colors.surfaceVariant, true: theme.colors.primary }}
                  thumbColor={theme.colors.surface}
                />
              </View>
              {timeMapStatus ? (
                <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>
                  {timeMapStatus}
                </Text>
              ) : null}
            </PaperSurface>
          </PaywallGate>
        </ScrollView>
      </SafeAreaView>
    </NotebookBackground>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18 },
  headerSpacer: { width: 44 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 48 },
  card: { padding: 14, gap: 10 },
  sectionTitle: { fontSize: 16 },
  subline: { fontSize: 13, lineHeight: 18 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  outlineBtn: { minHeight: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  subCard: { borderWidth: 1, padding: 10, gap: 6 },
  btnRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  smallBtn: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  sealRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
});
