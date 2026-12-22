import React from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import FirstMemoryScreen from '../(onboarding)/first-memory';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { ThemeProvider } from '@/src/theme';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: jest.fn(),
  }),
}));

describe('FirstMemoryScreen (Value-First Onboarding Step 1)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(localMemoryRepository, 'saveMemory').mockResolvedValue();
    jest.spyOn(localMemoryRepository, 'saveItem').mockResolvedValue();
  });

  afterEach(async () => {
    await cleanup();
    jest.restoreAllMocks();
  });

  it('saves first memory with mood and line, triggers AnimatedSaveStamp, and lets user continue', async () => {
    const { getByLabelText, getByText } = await render(
      <ThemeProvider>
        <FirstMemoryScreen />
      </ThemeProvider>,
    );

    expect(getByText('Step 1 of 3')).toBeTruthy();
    expect(getByText('Write your first page')).toBeTruthy();

    await fireEvent.press(getByLabelText('Grateful mood chip'));
    await fireEvent.changeText(
      getByLabelText('Write your first sentence'),
      'Warm evening tea by the window.',
    );
    await fireEvent.press(getByLabelText('Save first memory page'));

    await waitFor(() => {
      expect(localMemoryRepository.saveMemory).toHaveBeenCalledWith(
        expect.objectContaining({
          mood: 'grateful',
          title: 'First Page',
        }),
      );
      expect(localMemoryRepository.saveItem).toHaveBeenCalledWith(
        expect.objectContaining({
          item_type: 'text',
          text_content: 'Warm evening tea by the window.',
        }),
      );
      expect(getByText('First memory saved!')).toBeTruthy();
      expect(getByLabelText('Continue to reminder setup')).toBeTruthy();
    });

    await fireEvent.press(getByLabelText('Continue to reminder setup'));
    expect(mockPush).toHaveBeenCalledWith('/(onboarding)/reminder-setup');
  });

  it('allows skipping directly to reminder setup', async () => {
    const { getByLabelText } = await render(
      <ThemeProvider>
        <FirstMemoryScreen />
      </ThemeProvider>,
    );

    await fireEvent.press(getByLabelText('Skip for now'));
    expect(mockPush).toHaveBeenCalledWith('/(onboarding)/reminder-setup');
  });
});
