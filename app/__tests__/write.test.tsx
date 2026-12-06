import React from 'react';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import WriteScreen from '../write';
import { draftRepository } from '@/src/features/drafts/draftRepository';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { colors, useJournalFontStore } from '@/src/theme';

const mockBack = jest.fn();
const mockParams: Record<string, string> = { date: '2026-11-22' };

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    push: jest.fn(),
    replace: jest.fn(),
  }),
  useLocalSearchParams: () => mockParams,
}));

describe('WriteScreen (T4.5)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams.date = '2026-11-22';
    delete mockParams.prompt;

    jest.spyOn(draftRepository, 'getDraftByDate').mockResolvedValue(null);
    jest.spyOn(draftRepository, 'saveDraft').mockResolvedValue();
    jest.spyOn(draftRepository, 'deleteDraft').mockResolvedValue();

    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(null);
    jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([]);
    jest.spyOn(localMemoryRepository, 'saveMemory').mockResolvedValue();
    jest.spyOn(localMemoryRepository, 'saveItem').mockResolvedValue();

    jest.spyOn(syncQueueRepository, 'enqueue').mockResolvedValue(1);
    jest.spyOn(syncWorker, 'triggerSync').mockResolvedValue();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders all key elements of write screen', async () => {
    const { getByPlaceholderText, getByText, getByLabelText, queryByLabelText, queryByText } =
      await render(<WriteScreen />);

    await waitFor(() => {
      expect(getByPlaceholderText('Title (optional)')).toBeTruthy();
      expect(getByPlaceholderText(/What happened today\?/i)).toBeTruthy();
      const moodPrompt = getByText('How do you feel today?');
      expect(moodPrompt).toBeTruthy();
      const flatMoodStyle = Array.isArray(moodPrompt.props.style)
        ? Object.assign({}, ...moodPrompt.props.style)
        : moodPrompt.props.style;
      expect(flatMoodStyle.fontFamily).toBe('ShadowsIntoLight_400Regular');
      expect(getByText('Save')).toBeTruthy();
      expect(getByLabelText('Mark as highlight')).toBeTruthy();
      expect(getByLabelText('Toggle pen selection tool')).toBeTruthy();
      expect(queryByLabelText('Format bold')).toBeNull();
      expect(queryByLabelText('Format italic')).toBeNull();
      expect(queryByLabelText('Format heading')).toBeNull();
      expect(queryByText('Prompt')).toBeNull();
    });
  });

  it('allows picking a mood chip', async () => {
    const { getByLabelText } = await render(<WriteScreen />);

    await waitFor(() => {
      expect(getByLabelText('Calm mood chip')).toBeTruthy();
    });

    const calmChip = getByLabelText('Calm mood chip');
    fireEvent.press(calmChip);

    await waitFor(() => {
      expect(getByLabelText('Calm mood chip, selected')).toBeTruthy();
    });
  });

  it('toggles highlight state', async () => {
    const { getByLabelText } = await render(<WriteScreen />);

    await waitFor(() => {
      expect(getByLabelText('Mark as highlight')).toBeTruthy();
    });

    const highlightBtn = getByLabelText('Mark as highlight');
    fireEvent.press(highlightBtn);

    await waitFor(() => {
      expect(getByLabelText('Memory highlighted')).toBeTruthy();
    });
  });

  it('applies list formatting via toolbar button', async () => {
    const { getByPlaceholderText, getByLabelText } = await render(
      <WriteScreen />,
    );

    const bodyInput = getByPlaceholderText(/What happened today\?/i);
    fireEvent.changeText(bodyInput, 'Morning coffee');
    await waitFor(() => {
      expect(bodyInput.props.value).toBe('Morning coffee');
    });

    // Tap Bullet List formatting button
    const bulletButton = getByLabelText('Format bullet list');
    fireEvent.press(bulletButton);

    await waitFor(() => {
      expect(bodyInput.props.value).toContain('- ');
    });
  });

  it('restores draft on mount if draft exists', async () => {
    jest.spyOn(draftRepository, 'getDraftByDate').mockResolvedValueOnce({
      id: 'draft_2026-11-22',
      date: '2026-11-22',
      title: 'Restored Draft Title',
      mood: 'grateful',
      text_content: 'Restored body content',
      is_highlight: true,
      updated_at: new Date().toISOString(),
    });

    const { getByPlaceholderText, getByText, getByLabelText } = await render(
      <WriteScreen />,
    );

    await waitFor(() => {
      expect(getByPlaceholderText('Title (optional)').props.value).toBe(
        'Restored Draft Title',
      );
      expect(
        getByPlaceholderText(/What happened today\?/i).props.value,
      ).toBe('Restored body content');
      expect(getByLabelText('Grateful mood chip, selected')).toBeTruthy();
      expect(getByText(/Draft (restored|autosaved)/)).toBeTruthy();
    });
  });

  it('saves memory, saves item, enqueues sync, deletes draft, and navigates back', async () => {
    const { getByPlaceholderText, getByText, getByLabelText } =
      await render(<WriteScreen />);

    await waitFor(() => {
      expect(getByLabelText('Happy mood chip')).toBeTruthy();
    });

    // Pick mood
    fireEvent.press(getByLabelText('Happy mood chip'));
    await waitFor(() => {
      expect(getByLabelText('Happy mood chip, selected')).toBeTruthy();
    });

    // Type title
    const titleInput = getByPlaceholderText('Title (optional)');
    fireEvent.changeText(titleInput, 'Sunset at the pier');
    await waitFor(() => {
      expect(titleInput.props.value).toBe('Sunset at the pier');
    });

    // Type body
    const bodyInput = getByPlaceholderText(/What happened today\?/i);
    fireEvent.changeText(
      bodyInput,
      'The colors of the sky were breathtaking.',
    );
    await waitFor(() => {
      expect(bodyInput.props.value).toBe(
        'The colors of the sky were breathtaking.',
      );
    });

    // Tap Save
    fireEvent.press(getByText('Save'));

    await waitFor(() => {
      expect(localMemoryRepository.saveMemory).toHaveBeenCalledWith(
        expect.objectContaining({
          date: '2026-11-22',
          title: 'Sunset at the pier',
          mood: 'happy',
        }),
      );

      expect(localMemoryRepository.saveItem).toHaveBeenCalledWith(
        expect.objectContaining({
          item_type: 'text',
          text_content: 'The colors of the sky were breathtaking.',
        }),
      );

      expect(syncQueueRepository.enqueue).toHaveBeenCalledTimes(2); // memory + item
      expect(draftRepository.deleteDraft).toHaveBeenCalledWith('2026-11-22');
      expect(syncWorker.triggerSync).toHaveBeenCalled();
      expect(mockBack).toHaveBeenCalled();
    });
  });

  it('renders prompt banner when prompt param is supplied', async () => {
    mockParams.prompt = 'What surprised you today?';

    const { getByText } = await render(<WriteScreen />);

    await waitFor(() => {
      expect(getByText(/What surprised you today\?/i)).toBeTruthy();
    });
  });

  it('allows selecting pen tip and ink color and applies them to the journal editor', async () => {
    const { getByLabelText, getByPlaceholderText, queryByLabelText } = await render(
      <WriteScreen />,
    );

    await waitFor(() => {
      expect(getByLabelText('Select Fine pen')).toBeTruthy();
      expect(getByLabelText('Select ink color Rose Pink')).toBeTruthy();
    });

    // Can collapse and reopen pen tray via toggle pill
    fireEvent.press(getByLabelText('Toggle pen selection tool'));
    await waitFor(() => {
      expect(queryByLabelText('Select Fine pen')).toBeNull();
    });
    fireEvent.press(getByLabelText('Toggle pen selection tool'));
    await waitFor(() => {
      expect(getByLabelText('Select Fine pen')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Select Fine pen'));
    fireEvent.press(getByLabelText('Select ink color Rose Pink'));

    await waitFor(() => {
      const bodyInput = getByPlaceholderText(/What happened today\?/i);
      const flatStyle = Array.isArray(bodyInput.props.style)
        ? Object.assign({}, ...bodyInput.props.style)
        : bodyInput.props.style;
      // Default font is Indie Flower (18) + Fine pen delta (-1) = 17
      expect(flatStyle.fontSize).toBe(17);
      // Light mode Rose Pink ink hex from theme
      expect(flatStyle.color).toBe(colors.light.notebook.inkColors.pink);
    });

    await useJournalFontStore.getState().setPenTip('gel');
    await useJournalFontStore.getState().setInkColor('black');
  });
});
