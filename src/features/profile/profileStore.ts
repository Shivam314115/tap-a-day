import { create } from 'zustand';
import { profileRepository, UserProfile } from './profileRepository';

export interface ProfileState {
  profile: UserProfile | null;
  interests: string[];
  isLoading: boolean;
  error: string | null;

  // Actions
  fetchProfile: (userId: string) => Promise<void>;
  saveInterests: (userId: string, interests: string[]) => Promise<boolean>;
  updateProfile: (userId: string, updates: Partial<UserProfile>) => Promise<boolean>;
  setInterests: (interests: string[]) => void;
  toggleInterest: (interestId: string) => void;
  reset: () => void;
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  profile: null,
  interests: [],
  isLoading: false,
  error: null,

  fetchProfile: async (userId: string) => {
    try {
      set({ isLoading: true, error: null });
      const { data, error } = await profileRepository.getProfile(userId);
      if (error) {
        set({ isLoading: false, error: error.message });
        return;
      }
      set({
        profile: data,
        interests: data?.interests ?? [],
        isLoading: false,
        error: null,
      });
    } catch (err: unknown) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to fetch profile',
      });
    }
  },

  saveInterests: async (userId: string, interests: string[]) => {
    try {
      set({ isLoading: true, error: null });
      const { data, error } = await profileRepository.updateInterests(userId, interests);
      if (error) {
        set({ isLoading: false, error: error.message });
        return false;
      }
      set({
        profile: data,
        interests: data?.interests ?? interests,
        isLoading: false,
        error: null,
      });
      return true;
    } catch (err: unknown) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to save interests',
      });
      return false;
    }
  },

  updateProfile: async (userId: string, updates: Partial<UserProfile>) => {
    try {
      set({ isLoading: true, error: null });
      const { data, error } = await profileRepository.updateProfile(userId, updates);
      if (error) {
        set({ isLoading: false, error: error.message });
        return false;
      }
      set({
        profile: data,
        isLoading: false,
        error: null,
      });
      return true;
    } catch (err: unknown) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to update profile',
      });
      return false;
    }
  },

  setInterests: (interests: string[]) => {
    set({ interests });
  },

  toggleInterest: (interestId: string) => {
    const current = get().interests;
    if (current.includes(interestId)) {
      set({ interests: current.filter((id) => id !== interestId) });
    } else {
      set({ interests: [...current, interestId] });
    }
  },

  reset: () => {
    set({ profile: null, interests: [], isLoading: false, error: null });
  },
}));
