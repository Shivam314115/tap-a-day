import React, { useEffect } from 'react';
import { act, render, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import InsightsScreen from '../insights';
import SettingsAdvancedScreen from '../settings-advanced';
import { ThemeProvider } from '@/src/theme';
import { summarizerEngine } from '@/src/features/insights';
import { ocrService } from '@/src/features/ocr/ocrService';
import { localAiManager } from '@/src/platform/localAi';
import { setDeviceCapabilitiesForTesting } from '@/src/platform/deviceCapabilities';
import { useAiSettingsStore } from '@/src/features/aiActions/aiSettingsStore';
import * as featuresConfig from '@/src/config/features';

const mockUseEffect = useEffect;
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: jest.fn(),
    push: mockPush,
  }),
  useFocusEffect: (cb: () => void | (() => void)) => {
    mockUseEffect(cb, [cb]);
  },
}));

describe('InsightsScreen & SettingsAdvancedScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setDeviceCapabilitiesForTesting({ tier: 'low_end', ramMb: 3072 });
    useAiSettingsStore.setState({ smartFeaturesEnabled: true, selectedModelId: null, loaded: true });

    jest.spyOn(localAiManager, 'getDownloadedModels').mockResolvedValue([]);
    jest.spyOn(summarizerEngine, 'generatePeriodSummary').mockResolvedValue({
      period: 'month',
      periodKey: '2026-12',
      periodLabel: 'December 2026',
      summaryText: 'In December 2026, you captured 3 memory pages totaling 180 words.',
      engine: 'extractive',
      status: 'fallback',
      statusMessage: 'Using offline deterministic fallback.',
      modelId: null,
      cached: false,
      topKeywords: ['coffee', 'sunset'],
      highlights: [],
      latencyMs: 5,
      stats: {
        period: 'month',
        periodKey: '2026-12',
        periodLabel: 'December 2026',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        totalMemories: 3,
        totalWords: 180,
        avgWordsPerEntry: 60,
        highlightsCount: 1,
        streak: { current: 3, longest: 5, hasToday: true, isWelcomeBack: false },
        mediaCounts: {
          photos: 2,
          videos: 0,
          voice: 1,
          places: 1,
          ocrIndexedPhotos: 1,
          totalVoiceSec: 30,
        },
        moodBreakdown: [{ mood: 'happy', label: 'Happy', count: 2, percentage: 67 }],
        dominantMood: { mood: 'happy', label: 'Happy', count: 2, percentage: 67 },
        topPlaces: [{ name: 'Jaipur Cafe', count: 2 }],
        mostActiveWeekday: 'Sunday',
        sourceFingerprint: '3:5:1:1:now',
      },
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    setDeviceCapabilitiesForTesting(null);
    cleanup();
  });

  it('renders deterministic stats, period recap, and links to Settings > Advanced', async () => {
    const { getByText, queryByText } = await render(
      <ThemeProvider>
        <InsightsScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(getByText('Insights & AI')).toBeTruthy();
      expect(getByText('December 2026 Recap')).toBeTruthy();
      expect(getByText('180')).toBeTruthy();
      expect(getByText('3d')).toBeTruthy();
      expect(getByText('Jaipur Cafe (2)')).toBeTruthy();
      expect(getByText('Configure AI in Settings > Advanced')).toBeTruthy();
      expect(queryByText('Qwen 2.5 1.5B')).toBeNull();
    });

    fireEvent.press(getByText('Configure AI in Settings > Advanced'));
    expect(mockPush).toHaveBeenCalledWith('/settings-advanced');
  });

  it('hides GGUF download catalog in Settings > Advanced when localSlm is disabled', async () => {
    const { getByText, queryByText } = await render(
      <ThemeProvider>
        <SettingsAdvancedScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(getByText('Smart features')).toBeTruthy();
      expect(queryByText('Optional Open-Source Models')).toBeNull();
    });
  });

  it('renders models with Download buttons in Settings > Advanced when localSlm is enabled', async () => {
    jest.spyOn(featuresConfig, 'isFeatureEnabled').mockReturnValue(true);
    const { getByText, getAllByText, queryByText } = await render(
      <ThemeProvider>
        <SettingsAdvancedScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(getByText('Smart features')).toBeTruthy();
      expect(getByText('Llama 3.2 1B (770 MB)')).toBeTruthy();
      expect(getByText(/Recommended: 5\.7 GB\+ RAM/)).toBeTruthy();
      expect(getAllByText('Download').length).toBeGreaterThanOrEqual(3);
      expect(queryByText('Qwen 2.5 1.5B')).toBeNull();
    });
  });

  it('answers Ask My Diary questions and invokes batch OCR scan', async () => {
    jest.spyOn(summarizerEngine, 'answerDiaryQuestion').mockResolvedValue({
      question: 'coffee',
      answer:
        'Closest match on Dec 6, 2026 (found inside scanned photo text): "Receipt: Filter Coffee"\n\nDraft: check against your entries.',
      engine: 'extractive',
      status: 'fallback',
      statusMessage: 'Using offline deterministic retrieval.',
      modelId: null,
      latencyMs: 3,
      sources: [
        {
          memoryId: 'm1',
          date: '2026-12-06',
          title: 'Morning',
          mood: 'happy',
          placeName: 'Jaipur Cafe',
          excerpt: 'Receipt: Filter Coffee',
          matchType: 'ocr',
          score: 3.1,
        },
      ],
    });

    const scanSpy = jest
      .spyOn(ocrService, 'scanAllUnindexedPhotos')
      .mockResolvedValue({
        totalQueued: 1,
        succeeded: 1,
        unavailable: 0,
        failed: 0,
      });

    const { getByLabelText, getByText } = await render(
      <ThemeProvider>
        <InsightsScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(getByText('December 2026 Recap')).toBeTruthy();
      expect(getByLabelText('Ask a question about your diary')).toBeTruthy();
    });

    await act(async () => {
      fireEvent.changeText(getByLabelText('Ask a question about your diary'), 'coffee');
    });
    await waitFor(() =>
      expect(getByLabelText('Ask Offline Assistant').props.accessibilityState?.disabled).toBe(false),
    );
    fireEvent.press(getByLabelText('Ask Offline Assistant'));

    await waitFor(() => {
      expect(getByText(/Closest match on Dec 6, 2026/)).toBeTruthy();
      expect(getByText(/Draft: check against your entries\./)).toBeTruthy();
      expect(getByText('Receipt: Filter Coffee')).toBeTruthy();
    });

    fireEvent.press(getByText('Scan Unindexed Photos (OCR)'));
    await waitFor(() => {
      expect(scanSpy).toHaveBeenCalled();
      expect(getByText(/Indexed 1 photo into offline search/)).toBeTruthy();
    });
  });
});
