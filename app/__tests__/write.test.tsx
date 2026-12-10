import React, { useEffect } from 'react';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import WriteScreen, { SHEET_BASE_HEIGHT, SHEET_BASE_WIDTH } from '../write';
import { draftRepository } from '@/src/features/drafts/draftRepository';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { taskRepository } from '@/src/features/tasks/taskRepository';
import { colors, useJournalFontStore } from '@/src/theme';

const mockUseEffect = useEffect;
const mockBack = jest.fn();
const mockPush = jest.fn();
const mockParams: Record<string, string> = { date: '2026-11-22' };

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    push: mockPush,
    replace: jest.fn(),
  }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void | (() => void)) => {
    mockUseEffect(cb, [cb]);
  },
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
    jest.spyOn(taskRepository, 'getTasksByDate').mockResolvedValue([]);
    jest.spyOn(taskRepository, 'createTask').mockImplementation(async (input) => ({
      id: 'task-mock-1',
      memory_date: input.date,
      title: input.title,
      is_completed: false,
      habit_key: input.habitKey || null,
      order_index: input.orderIndex ?? 0,
      completed_at: null,
      created_at: '2026-11-22T10:00:00Z',
      updated_at: '2026-11-22T10:00:00Z',
    }));
  });

  it('places a writable note at a tapped canvas position', async () => {
    const { getByLabelText, getByTestId, getByPlaceholderText } = await render(
      <WriteScreen />,
    );

    fireEvent.press(getByLabelText('Add floating note anywhere'));
    await waitFor(() => {
      expect(getByLabelText('Cancel note placement')).toBeTruthy();
    });
    fireEvent(getByTestId('journal-page-content'), 'responderRelease', {
      nativeEvent: { locationX: 720, locationY: 900 },
    });

    await waitFor(() => {
      expect(getByPlaceholderText('Write anywhere...')).toBeTruthy();
    });
  });

  afterEach(() => {
    cleanup();
    useJournalFontStore.setState({ penTipId: 'gel', inkColorId: 'black' });
  });

  it('renders expansive pinch canvas without mood bar or +/- zoom buttons', async () => {
    const {
      getByPlaceholderText,
      getByText,
      getByLabelText,
      getByTestId,
      queryByLabelText,
      queryByText,
    } = await render(<WriteScreen />);

    await waitFor(() => {
      expect(getByPlaceholderText('Title (optional)')).toBeTruthy();
      expect(getByPlaceholderText(/What happened today\?/i)).toBeTruthy();
      expect(getByText('Save')).toBeTruthy();
      expect(getByLabelText('Mark as highlight')).toBeTruthy();
      expect(getByLabelText('Toggle pen selection tool')).toBeTruthy();
      expect(getByLabelText('Add Polaroid photo to sheet')).toBeTruthy();
      expect(getByLabelText('Add video clip to sheet')).toBeTruthy();
      expect(getByLabelText('Add voice memo to sheet')).toBeTruthy();

      const canvas = getByTestId('journal-pinch-canvas');
      const flatCanvasStyle = Array.isArray(canvas.props.style)
        ? Object.assign({}, ...canvas.props.style)
        : canvas.props.style;
      expect(flatCanvasStyle.width).toBe(SHEET_BASE_WIDTH);
      expect(flatCanvasStyle.height).toBe(SHEET_BASE_HEIGHT);

      // Mood selection moved to Today tab; +/- zoom buttons removed
      expect(queryByText('How do you feel today?')).toBeNull();
      expect(queryByLabelText('Calm mood chip')).toBeNull();
      expect(queryByLabelText('Zoom in sheet')).toBeNull();
      expect(queryByLabelText('Zoom out sheet')).toBeNull();
      expect(queryByLabelText('Reset sheet zoom')).toBeNull();
      expect(queryByLabelText('Format bold')).toBeNull();
      expect(queryByLabelText('Format italic')).toBeNull();
      expect(queryByLabelText('Format heading')).toBeNull();
      expect(queryByText('Prompt')).toBeNull();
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

    const { getByPlaceholderText, getByText } = await render(<WriteScreen />);

    await waitFor(() => {
      expect(getByPlaceholderText('Title (optional)').props.value).toBe(
        'Restored Draft Title',
      );
      expect(
        getByPlaceholderText(/What happened today\?/i).props.value,
      ).toBe('Restored body content');
      expect(getByText(/Draft (restored|autosaved)/)).toBeTruthy();
    });
  });

  it('saves memory, saves item, enqueues sync, deletes draft, and navigates back', async () => {
    const { getByPlaceholderText, getByText } = await render(<WriteScreen />);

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

  it('renders draggable media items on canvas and toggles notebook checklist', async () => {
    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValueOnce({
      id: 'mem-canvas-1',
      owner_id: 'local_user',
      date: '2026-11-22',
      title: 'Scrapbook Day',
      mood: 'calm',
      is_highlight: false,
      sync_status: 'synced',
      created_at: '2026-11-22T09:00:00Z',
      updated_at: '2026-11-22T09:00:00Z',
    });
    jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([
      {
        id: 'vid-1',
        memory_id: 'mem-canvas-1',
        item_type: 'video',
        text_content: 'Waves clip',
        media_path: 'file:///vid.mp4',
        duration_sec: 14,
        latitude: null,
        longitude: null,
        place_name: null,
        pos_x: 450,
        pos_y: 200,
        order_index: 0,
        sync_status: 'synced',
        created_at: '2026-11-22T09:00:00Z',
        updated_at: '2026-11-22T09:00:00Z',
      },
      {
        id: 'voice-1',
        memory_id: 'mem-canvas-1',
        item_type: 'voice',
        text_content: 'Morning thought',
        media_path: 'file:///voice.m4a',
        duration_sec: 22,
        latitude: null,
        longitude: null,
        place_name: null,
        pos_x: 450,
        pos_y: 420,
        order_index: 1,
        sync_status: 'synced',
        created_at: '2026-11-22T09:00:00Z',
        updated_at: '2026-11-22T09:00:00Z',
      },
    ]);

    const { getByLabelText, getByText } = await render(<WriteScreen />);

    await waitFor(() => {
      expect(getByLabelText('Movable video clip: Waves clip')).toBeTruthy();
      expect(getByLabelText('Movable voice note: Morning thought')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Toggle notebook checklist'));
    await waitFor(() => {
      expect(getByText('Notebook Checklist & Habits')).toBeTruthy();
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
  });
});
