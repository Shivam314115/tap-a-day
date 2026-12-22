import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import ShelfScreen from '../(tabs)/settings';
import SettingsScreen from '../settings-detail';
import BackupScreen from '../backup';
import { organizationRepository } from '@/src/features/organization/organizationRepository';
import * as featuresConfig from '@/src/config/features';
import { ThemeProvider, useJournalFontStore } from '@/src/theme';
import { useAuthStore } from '@/src/features/auth';
import { profileRepository } from '@/src/features/profile';
import { useNotificationStore } from '@/src/features/notifications';
import * as backupService from '@/src/features/backup/backupService';
import * as exportService from '@/src/features/backup/exportService';
import * as deleteAccountService from '@/src/features/backup/deleteAccountService';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => {
  const ReactModule = jest.requireActual('react') as typeof import('react');
  return {
    useRouter: () => ({
      push: mockPush,
      replace: mockReplace,
      back: mockBack,
    }),
    useFocusEffect: (cb: () => void | (() => void)) => {
      ReactModule.useEffect(() => cb(), [cb]);
    },
  };
});

describe('Settings, Shelf & Backup Screens (T12.1–T12.4 + Phase 2.4)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(featuresConfig, 'isFeatureEnabled').mockImplementation((key) => {
      if (key === 'cloudAccount') return false;
      return true;
    });
    useAuthStore.setState({
      user: { id: 'user-1', email: 'elena@example.com' } as any,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('ShelfScreen (Phase 2.4)', () => {
    it('renders collections as book volumes, Desk & Studio tiles, and navigates to settings via gear icon', async () => {
      jest.spyOn(organizationRepository, 'listCollections').mockResolvedValue([
        {
          id: 'col-1',
          name: 'Kyoto Trip',
          normalized_name: 'kyoto trip',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          memory_count: 4,
        },
      ]);

      const { getByText, getByLabelText, queryByText } = await render(
        <ThemeProvider>
          <ShelfScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByText('Shelf')).toBeTruthy();
        expect(getByText('Kyoto Trip')).toBeTruthy();
        expect(getByText('4 entries')).toBeTruthy();
        expect(getByText('Desk & Studio')).toBeTruthy();
        expect(getByText('Chapters')).toBeTruthy();
        expect(getByText('Insights & Q&A')).toBeTruthy();
        expect(getByText('Export Studio')).toBeTruthy();
        expect(getByText('Time Capsules')).toBeTruthy();
        expect(queryByText('Backup & Export')).toBeNull();
        expect(getByLabelText('Open settings')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(getByLabelText('Open settings'));
      });
      expect(mockPush).toHaveBeenCalledWith('/settings-detail');
    });
  });

  describe('SettingsScreen (T12.1 AC: all links work)', () => {
    it('renders Settings screen test labels cleanly', async () => {
      jest.spyOn(profileRepository, 'getProfile').mockResolvedValue({
        data: {
          id: 'user-1',
          display_name: 'Elena Rostova',
          interests: ['daily_life'],
          timezone: 'UTC',
          lock_enabled: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        error: null,
      });

      const { getByText, getByLabelText, queryByText } = await render(
        <ThemeProvider>
          <SettingsScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByText('Settings')).toBeTruthy();
        expect(getByText('Elena Rostova')).toBeTruthy();
        expect(getByText('Daily Gentle Reminder')).toBeTruthy();
        expect(getByText('App Lock (PIN)')).toBeTruthy();
        expect(getByText('Backup & Export')).toBeTruthy();
        expect(getByLabelText('Open Backup and Export screen')).toBeTruthy();
        expect(getByLabelText('Personalize Daily Prompts and Interests')).toBeTruthy();
        expect(getByText('Storage Mode: Local-First')).toBeTruthy();
        expect(getByText('On-device storage in private Tap a Day folder')).toBeTruthy();
        expect(getByText('Appearance')).toBeTruthy();
        expect(getByText('About')).toBeTruthy();
        expect(queryByText('Sign Out')).toBeNull();
        expect(getByText('Delete Account & All Data')).toBeTruthy();
      });
    });

    it('navigates to Backup & Export screen when link is tapped (T12.1)', async () => {
      const { getByLabelText } = await render(
        <ThemeProvider>
          <SettingsScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByLabelText('Open Backup and Export screen')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(getByLabelText('Open Backup and Export screen'));
      });

      expect(mockPush).toHaveBeenCalledWith('/backup');
    });

    it('navigates to Set PIN screen when link is tapped (T12.1)', async () => {
      const { getByLabelText } = await render(
        <ThemeProvider>
          <SettingsScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByLabelText('Change security PIN')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(getByLabelText('Change security PIN'));
      });

      expect(mockPush).toHaveBeenCalledWith('/(auth)/set-pin');
    });

    it('allows switching appearance themes between light, dark, and system', async () => {
      const { getByLabelText } = await render(
        <ThemeProvider>
          <SettingsScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByLabelText('Switch theme to Dark')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(getByLabelText('Switch theme to Dark'));
      });

      expect(getByLabelText('Switch theme to Light')).toBeTruthy();
    });

    it('allows selecting default journal handwriting font in settings', async () => {
      const { getByLabelText } = await render(
        <ThemeProvider>
          <SettingsScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByLabelText('Set default journal font to Shadows Into Light')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(getByLabelText('Set default journal font to Shadows Into Light'));
      });

      expect(useJournalFontStore.getState().journalFontId).toBe('shadows_into_light');

      await act(async () => {
        await useJournalFontStore.getState().setJournalFont('lora_editorial');
      });
    });

    it('toggles daily gentle reminder and selects reminder presets (T12.1)', async () => {
      const saveSpy = jest
        .spyOn(useNotificationStore.getState(), 'saveReminderPreference')
        .mockResolvedValue(true);

      const { getByLabelText } = await render(
        <ThemeProvider>
          <SettingsScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByLabelText('Set reminder to Morning at 9:00 AM')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(getByLabelText('Set reminder to Morning at 9:00 AM'));
      });

      expect(saveSpy).toHaveBeenCalledWith(expect.any(String), 9, 0, true);
    });

    it('handles Sign Out button tap when cloudAccount is enabled (T12.1)', async () => {
      jest.spyOn(featuresConfig, 'isFeatureEnabled').mockReturnValue(true);
      const signOutSpy = jest
        .spyOn(useAuthStore.getState(), 'signOut')
        .mockResolvedValue();

      const { getByText } = await render(
        <ThemeProvider>
          <SettingsScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByText('Sign Out')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(getByText('Sign Out'));
      });

      expect(signOutSpy).toHaveBeenCalled();
      expect(mockReplace).toHaveBeenCalledWith('/(auth)/welcome');
    });

    it('opens delete account modal and confirms deletion with DELETE phrase (T12.4)', async () => {
      const deleteSpy = jest
        .spyOn(deleteAccountService, 'deleteAccount')
        .mockResolvedValue({ success: true });

      const { getByText, getByLabelText } = await render(
        <ThemeProvider>
          <SettingsScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByText('Delete Account & All Data')).toBeTruthy();
      });

      // Open Delete Modal
      await act(async () => {
        fireEvent.press(getByText('Delete Account & All Data'));
      });

      await waitFor(() => {
        expect(getByText('Delete Account Permanently')).toBeTruthy();
        expect(getByLabelText('Type DELETE to confirm account deletion')).toBeTruthy();
      });

      // Type confirmation
      await act(async () => {
        fireEvent.changeText(
          getByLabelText('Type DELETE to confirm account deletion'),
          'DELETE',
        );
      });

      // Confirm deletion
      await act(async () => {
        fireEvent.press(getByLabelText('Confirm permanent deletion'));
      });

      expect(deleteSpy).toHaveBeenCalledWith('DELETE');
      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/');
      });
    });
  });

  describe('BackupScreen (T12.2 and T12.3)', () => {
    it('renders on-device media folder breakdown, coming-soon cloud tier, and export button', async () => {
      jest.spyOn(backupService, 'getBackupStatus').mockResolvedValue({
        usedBytes: 15728640, // 15 MB
        limitBytes: 1073741824, // 1 GB
        percentUsed: 1.5,
        photoCount: 5,
        videoCount: 2,
        voiceCount: 1,
        galleryLinkedCount: 3,
        photosBytes: 10485760,
        videosBytes: 4194304,
        voiceBytes: 1048576,
        memoryCount: 12,
        pendingSyncCount: 0,
        lastSyncAt: null,
        isSyncing: false,
        cloudSyncEnabled: false,
        cloudTierStatus: 'coming_soon',
      });

      const { getByText } = await render(
        <ThemeProvider>
          <BackupScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByText('Backup & Export')).toBeTruthy();
        expect(getByText('On-Device Media Folder')).toBeTruthy();
        expect(getByText('15 MB stored privately in app folder')).toBeTruthy();
        expect(getByText('5')).toBeTruthy();
        expect(getByText('Photos')).toBeTruthy();
        expect(getByText('2')).toBeTruthy();
        expect(getByText('Videos')).toBeTruthy();
        expect(getByText('12')).toBeTruthy();
        expect(getByText('Memories')).toBeTruthy();
        expect(getByText('Paid Cloud Backup — Coming Soon')).toBeTruthy();
        expect(getByText('Export Journal Backup (JSON)')).toBeTruthy();
      });
    });

    it('triggers manual cloud sync when Sync Now is pressed while cloudSyncEnabled is true (T12.2)', async () => {
      const mockStatus = {
        usedBytes: 15728640,
        limitBytes: 1073741824,
        percentUsed: 1.5,
        photoCount: 5,
        videoCount: 0,
        voiceCount: 0,
        galleryLinkedCount: 0,
        photosBytes: 15728640,
        videosBytes: 0,
        voiceBytes: 0,
        memoryCount: 12,
        pendingSyncCount: 0,
        lastSyncAt: new Date(),
        isSyncing: false,
        cloudSyncEnabled: true,
        cloudTierStatus: 'active' as const,
      };
      jest.spyOn(backupService, 'getBackupStatus').mockResolvedValue(mockStatus);
      const syncSpy = jest
        .spyOn(backupService, 'triggerManualSync')
        .mockResolvedValue(mockStatus);

      const { getByText } = await render(
        <ThemeProvider>
          <BackupScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByText('Sync Now')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(getByText('Sync Now'));
      });

      expect(syncSpy).toHaveBeenCalledTimes(1);
    });

    it('triggers data export when Export Journal Backup is pressed (T12.3)', async () => {
      const exportSpy = jest
        .spyOn(exportService, 'exportUserData')
        .mockResolvedValue({
          success: true,
          memoryCount: 12,
          exportedAt: new Date().toISOString(),
          tempFileDeleted: true,
        });

      const { getByText } = await render(
        <ThemeProvider>
          <BackupScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByText('Export Journal Backup (JSON)')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(getByText('Export Journal Backup (JSON)'));
      });

      expect(exportSpy).toHaveBeenCalledTimes(1);
      await waitFor(() => {
        expect(getByText(/Export completed! Archived 12 memories\./i)).toBeTruthy();
      });
    });

    it('navigates back when back button is tapped', async () => {
      const { getByLabelText } = await render(
        <ThemeProvider>
          <BackupScreen />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(getByLabelText('Go back to settings')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(getByLabelText('Go back to settings'));
      });

      expect(mockBack).toHaveBeenCalled();
    });
  });
});
