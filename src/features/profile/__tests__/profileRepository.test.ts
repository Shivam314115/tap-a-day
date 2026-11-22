import { profileRepository, UserProfile } from '../profileRepository';
import { useProfileStore } from '../profileStore';
import { supabase } from '@/src/lib/supabase';

const mockProfile: UserProfile = {
  id: 'user-abc',
  display_name: 'Priya Verma',
  interests: ['trips', 'family'],
  timezone: 'Asia/Kolkata',
  lock_enabled: false,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('Profile Repository & Store (T3.2)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useProfileStore.getState().reset();
  });

  describe('profileRepository', () => {
    it('getProfile selects profile from profiles table', async () => {
      const mockSingle = jest.fn().mockResolvedValue({
        data: mockProfile,
        error: null,
      });
      const mockEq = jest.fn().mockReturnValue({ single: mockSingle });
      const mockSelect = jest.fn().mockReturnValue({ eq: mockEq });

      jest.spyOn(supabase, 'from').mockReturnValue({
        select: mockSelect,
      } as any);

      const result = await profileRepository.getProfile('user-abc');

      expect(supabase.from).toHaveBeenCalledWith('profiles');
      expect(mockSelect).toHaveBeenCalledWith('*');
      expect(mockEq).toHaveBeenCalledWith('id', 'user-abc');
      expect(result.data).toEqual(mockProfile);
      expect(result.error).toBeNull();
    });

    it('updateInterests updates interests column in profiles table', async () => {
      const updatedProfile = { ...mockProfile, interests: ['trips', 'goals', 'milestones'] };
      const mockSingle = jest.fn().mockResolvedValue({
        data: updatedProfile,
        error: null,
      });
      const mockSelect = jest.fn().mockReturnValue({ single: mockSingle });
      const mockEq = jest.fn().mockReturnValue({ select: mockSelect });
      const mockUpdate = jest.fn().mockReturnValue({ eq: mockEq });

      jest.spyOn(supabase, 'from').mockReturnValue({
        update: mockUpdate,
      } as any);

      const result = await profileRepository.updateInterests('user-abc', [
        'trips',
        'goals',
        'milestones',
      ]);

      expect(supabase.from).toHaveBeenCalledWith('profiles');
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          interests: ['trips', 'goals', 'milestones'],
        }),
      );
      expect(mockEq).toHaveBeenCalledWith('id', 'user-abc');
      expect(result.data?.interests).toEqual(['trips', 'goals', 'milestones']);
    });
  });

  describe('useProfileStore', () => {
    it('toggleInterest adds and removes interest IDs', () => {
      useProfileStore.setState({ interests: ['family'] });

      useProfileStore.getState().toggleInterest('trips');
      expect(useProfileStore.getState().interests).toEqual(['family', 'trips']);

      useProfileStore.getState().toggleInterest('family');
      expect(useProfileStore.getState().interests).toEqual(['trips']);
    });

    it('saveInterests calls profileRepository and updates store state', async () => {
      jest.spyOn(profileRepository, 'updateInterests').mockResolvedValue({
        data: { ...mockProfile, interests: ['daily_life'] },
        error: null,
      });

      const success = await useProfileStore.getState().saveInterests('user-abc', ['daily_life']);

      expect(success).toBe(true);
      expect(useProfileStore.getState().interests).toEqual(['daily_life']);
      expect(useProfileStore.getState().isLoading).toBe(false);
    });
  });
});
