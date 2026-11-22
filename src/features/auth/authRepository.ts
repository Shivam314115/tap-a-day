import { supabase } from '@/src/lib/supabase';
import { Session, User } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import { useAuthStore } from './authStore';

try {
  WebBrowser.maybeCompleteAuthSession();
} catch {
  // Ignored in test/node environments
}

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
      if (data?.user) {
        // When email enumeration protection is on, existing users return with empty identities array
        if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return {
            data: null,
            error: new Error('An account with this email already exists. Please log in instead.'),
          };
        }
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
   * Parses an auth redirect URL containing access_token or PKCE code and establishes a Supabase session.
   */
  async handleAuthCallbackUrl(url: string): Promise<Session | null> {
    try {
      if (!url) return null;

      let session: Session | null = null;

      // Check hash fragment (#access_token=...&refresh_token=...)
      const hashIndex = url.indexOf('#');
      if (hashIndex !== -1) {
        const hash = url.substring(hashIndex + 1);
        const params = new URLSearchParams(hash);
        const access_token = params.get('access_token');
        const refresh_token = params.get('refresh_token');
        if (access_token && refresh_token) {
          const res = await supabase.auth.setSession({ access_token, refresh_token });
          session = res.data.session;
        }
      }

      // Check query params (?code=...)
      const queryIndex = url.indexOf('?');
      if (!session && queryIndex !== -1) {
        const query = url.substring(queryIndex + 1);
        const params = new URLSearchParams(query);
        const code = params.get('code');
        if (code) {
          const res = await supabase.auth.exchangeCodeForSession(code);
          session = res.data.session;
        }
      }

      if (!session) {
        const { data: sessionData } = await supabase.auth.getSession();
        session = sessionData.session;
      }

      if (session) {
        useAuthStore.getState().setSession(session);
      }

      return session;
    } catch {
      return null;
    }
  },

  /**
   * Initiates Google OAuth sign in and completes auth session via in-app browser.
   */
  async signInWithGoogle(): Promise<AuthResponse<{ url: string | null; session?: Session | null }>> {
    try {
      // makeRedirectUri generates the correct URI across environments:
      // - Expo Go: exp://<ip>:8081/--/auth/callback
      // - Standalone APK: tapaday://auth/callback
      // - Web: http://localhost:8081/auth/callback
      const redirectUrl = makeRedirectUri({
        scheme: 'tapaday',
        path: 'auth/callback',
      });

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          skipBrowserRedirect: true,
        },
      });
      if (error) {
        return { data: null, error: new Error(error.message) };
      }

      let session: Session | null = null;
      if (data?.url) {
        try {
          const authResult = await WebBrowser.openAuthSessionAsync(data.url, redirectUrl, {
            createTask: false,
          });
          if (authResult.type === 'success' && authResult.url) {
            session = await this.handleAuthCallbackUrl(authResult.url);
          }
        } catch {
          // Native browser or mock environment fallback
        }

        // On mobile (especially Android), WebBrowser may close or dismiss before
        // the promise resolves with type 'success'. Check if a session was established:
        if (!session) {
          const { data: sessionData } = await supabase.auth.getSession();
          if (sessionData?.session) {
            session = sessionData.session;
            useAuthStore.getState().setSession(session);
          }
        }
      }

      return { data: { url: data?.url ?? null, session }, error: null };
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
