import { supabase } from '@/src/lib/supabase';

export interface UserProfile {
  id: string;
  display_name: string | null;
  avatar_url?: string | null;
  interests: string[];
  timezone: string;
  lock_enabled: boolean;
  theme_mode?: 'system' | 'light' | 'dark' | null;
  dob?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfileResponse<T> {
  data: T | null;
  error: Error | null;
}

export const profileRepository = {
  /**
   * Fetches the user profile from Supabase by user ID.
   */
  async getProfile(userId: string): Promise<ProfileResponse<UserProfile>> {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        return { data: null, error: new Error(error.message) };
      }

      return { data: data as UserProfile, error: null };
    } catch (err: unknown) {
      return {
        data: null,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },

  /**
   * Persists selected interests to the user's profile.
   */
  async updateInterests(userId: string, interests: string[]): Promise<ProfileResponse<UserProfile>> {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({ interests, updated_at: new Date().toISOString() })
        .eq('id', userId)
        .select()
        .single();

      if (error) {
        return { data: null, error: new Error(error.message) };
      }

      return { data: data as UserProfile, error: null };
    } catch (err: unknown) {
      return {
        data: null,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },

  /**
   * Updates general profile fields.
   */
  async updateProfile(
    userId: string,
    updates: Partial<Pick<UserProfile, 'display_name' | 'timezone' | 'lock_enabled' | 'avatar_url' | 'theme_mode' | 'dob'>>,
  ): Promise<ProfileResponse<UserProfile>> {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', userId)
        .select()
        .single();

      if (error) {
        return { data: null, error: new Error(error.message) };
      }

      return { data: data as UserProfile, error: null };
    } catch (err: unknown) {
      return {
        data: null,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },
};
