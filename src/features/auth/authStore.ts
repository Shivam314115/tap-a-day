import { create } from 'zustand';
import { Session, User } from '@supabase/supabase-js';
import { isFeatureEnabled } from '@/src/config/features';
import { authRepository } from './authRepository';
import { syncWorker } from '../sync/syncWorker';

export interface AuthState {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;

  // Actions
  initialize: () => Promise<void>;
  setSession: (session: Session | null) => void;
  setError: (error: string | null) => void;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  isLoading: true,
  isInitialized: false,
  error: null,

  initialize: async () => {
    if (!isFeatureEnabled('cloudAccount')) {
      set({
        session: null,
        user: null,
        isLoading: false,
        isInitialized: true,
        error: null,
      });
      return;
    }

    try {
      set({ isLoading: true, error: null });
      const { data: session, error } = await authRepository.getSession();

      if (error) {
        set({ session: null, user: null, isLoading: false, isInitialized: true, error: error.message });
        return;
      }

      set({
        session,
        user: session?.user ?? null,
        isLoading: false,
        isInitialized: true,
        error: null,
      });

      if (session?.user) {
        void syncWorker.triggerSync();
      }

      // Listen to continuous auth state changes (login, token refresh, logout)
      authRepository.onAuthStateChange((newSession, newUser) => {
        set({
          session: newSession,
          user: newUser,
          isLoading: false,
        });
        if (newSession?.user) {
          void syncWorker.triggerSync();
        }
      });
    } catch (err: unknown) {
      set({
        session: null,
        user: null,
        isLoading: false,
        isInitialized: true,
        error: err instanceof Error ? err.message : 'Failed to initialize auth',
      });
    }
  },

  setSession: (session: Session | null) => {
    set({
      session,
      user: session?.user ?? null,
      error: null,
    });
    if (session?.user && isFeatureEnabled('cloudAccount')) {
      void syncWorker.triggerSync();
    }
  },

  setError: (error: string | null) => {
    set({ error });
  },

  signOut: async () => {
    set({ isLoading: true });
    const { error } = await authRepository.signOut();
    if (error) {
      set({ isLoading: false, error: error.message });
      return;
    }
    set({
      session: null,
      user: null,
      isLoading: false,
      error: null,
    });
  },
}));
