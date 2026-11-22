import { supabase } from '@/src/lib/supabase';
import { Session, User } from '@supabase/supabase-js';

export interface AuthResponse<T> {
  data: T | null;
  error: Error | null;
}

export const authRepository = {
  /**
   * Retrieves the currently active session from Supabase client.
   */
  async getSession(): Promise<AuthResponse<Session>> {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        return { data: null, error: new Error(error.message) };
      }
      return { data: data.session, error: null };
    } catch (err: unknown) {
      return {
        data: null,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },

  /**
   * Signs in or signs up via Email OTP / Magic link.
   */
  async signInWithEmailOtp(email: string): Promise<AuthResponse<void>> {
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: true,
        },
      });
      if (error) {
        return { data: null, error: new Error(error.message) };
      }
      return { data: undefined, error: null };
    } catch (err: unknown) {
      return {
        data: null,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },

  /**
   * Signs in or signs up via Phone OTP (SMS).
   */
  async signInWithPhoneOtp(phone: string): Promise<AuthResponse<void>> {
    try {
      const { error } = await supabase.auth.signInWithOtp({
        phone,
        options: {
          shouldCreateUser: true,
        },
      });
      if (error) {
        return { data: null, error: new Error(error.message) };
      }
      return { data: undefined, error: null };
    } catch (err: unknown) {
      return {
        data: null,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },

  /**
   * Verifies an OTP token received via Email or Phone SMS.
   */
  async verifyOtp(params: {
    email?: string;
    phone?: string;
    token: string;
    type: 'email' | 'sms' | 'signup';
  }): Promise<AuthResponse<Session>> {
    try {
      let result;
      if (params.phone) {
        result = await supabase.auth.verifyOtp({
          phone: params.phone,
          token: params.token,
          type: 'sms',
        });
      } else if (params.email) {
        result = await supabase.auth.verifyOtp({
          email: params.email,
          token: params.token,
          type: params.type === 'signup' ? 'signup' : 'email',
        });
      } else {
        return { data: null, error: new Error('Either email or phone is required to verify OTP') };
      }

      if (result.error) {
        return { data: null, error: new Error(result.error.message) };
      }

      return { data: result.data.session, error: null };
    } catch (err: unknown) {
      return {
        data: null,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },

  /**
   * Signs up with Email and Password.
   */
  async signUpWithPassword(email: string, password: string): Promise<AuthResponse<User>> {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
      });
      if (error) {
        return { data: null, error: new Error(error.message) };
      }
      return { data: data.user, error: null };
    } catch (err: unknown) {
      return {
        data: null,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },

  /**
   * Signs in with Email and Password.
   */
  async signInWithPassword(email: string, password: string): Promise<AuthResponse<Session>> {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        return { data: null, error: new Error(error.message) };
      }
      return { data: data.session, error: null };
    } catch (err: unknown) {
      return {
        data: null,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },

  /**
   * Initiates Google OAuth sign in.
   */
  async signInWithGoogle(): Promise<AuthResponse<{ url: string | null }>> {
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          skipBrowserRedirect: true,
        },
      });
      if (error) {
        return { data: null, error: new Error(error.message) };
      }
      return { data: { url: data.url }, error: null };
    } catch (err: unknown) {
      return {
        data: null,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },

  /**
   * Signs out the currently authenticated user.
   */
  async signOut(): Promise<AuthResponse<void>> {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        return { data: null, error: new Error(error.message) };
      }
      return { data: undefined, error: null };
    } catch (err: unknown) {
      return {
        data: null,
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },

  /**
   * Subscribes to auth state changes.
   */
  onAuthStateChange(callback: (session: Session | null, user: User | null) => void) {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      callback(session, session?.user ?? null);
    });
    return subscription;
  },
};
