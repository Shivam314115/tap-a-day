import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/src/lib/supabase';
import { isFeatureEnabled } from '@/src/config/features';

const LOCAL_PROFILE_PREFIX = 'tap_a_day_local_profile:';

function buildDefaultLocalProfile(userId: string): UserProfile {
  const now = new Date().toISOString();
  return {
    id: userId || 'local-user',
    display_name: 'Journal Keeper',
    avatar_url: null,
    interests: [],
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    lock_enabled: false,
    theme_mode: 'system',
    dob: null,
    created_at: now,
    updated_at: now,
  };
}

async function readLocalProfile(userId: string): Promise<UserProfile> {
  const key = `${LOCAL_PROFILE_PREFIX}${userId || 'local-user'}`;
  const raw = await AsyncStorage.getItem(key);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<UserProfile>;
      return {
        ...buildDefaultLocalProfile(userId),
        ...parsed,
        id: userId || 'local-user',
        interests: Array.isArray(parsed.interests) ? parsed.interests : [],
      };
    } catch {
      // Fall through to default
    }
  }
  return buildDefaultLocalProfile(userId);
}

async function writeLocalProfile(profile: UserProfile): Promise<UserProfile> {
  const key = `${LOCAL_PROFILE_PREFIX}${profile.id || 'local-user'}`;
  await AsyncStorage.setItem(key, JSON.stringify(profile));
  return profile;
}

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
      if (!userId || userId === 'local-user' || !isFeatureEnabled('cloudAccount')) {
        const localProfile = await readLocalProfile(userId || 'local-user');
        return { data: localProfile, error: null };
      }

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
      if (!userId || userId === 'local-user' || !isFeatureEnabled('cloudAccount')) {
        const existing = await readLocalProfile(userId || 'local-user');
        const updated = await writeLocalProfile({
          ...existing,
          interests,
          updated_at: new Date().toISOString(),
        });
        return { data: updated, error: null };
      }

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
      if (!userId || userId === 'local-user' || !isFeatureEnabled('cloudAccount')) {
        const existing = await readLocalProfile(userId || 'local-user');
        const updated = await writeLocalProfile({
          ...existing,
          ...updates,
          updated_at: new Date().toISOString(),
        });
        return { data: updated, error: null };
      }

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
