import { authRepository } from '../authRepository';
import { useAuthStore } from '../authStore';
import { supabase } from '@/src/lib/supabase';
import * as features from '@/src/config/features';
import { Session, User } from '@supabase/supabase-js';

const mockUser: User = {
  id: 'user-123',
  app_metadata: {},
  user_metadata: { full_name: 'Test User' },
  aud: 'authenticated',
  created_at: new Date().toISOString(),
  email: 'test@example.com',
};

const mockSession: Session = {
  access_token: 'mock-access-token',
  refresh_token: 'mock-refresh-token',
  expires_in: 3600,
  token_type: 'bearer',
  user: mockUser,
};

describe('Auth Repository & Store (T3.1)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState({
      session: null,
      user: null,
      isLoading: false,
      isInitialized: false,
      error: null,
    });
  });

  describe('authRepository methods', () => {
    it('signInWithEmailOtp requests magic link / OTP with shouldCreateUser', async () => {
      const spy = jest
        .spyOn(supabase.auth, 'signInWithOtp')
        .mockResolvedValue({ data: { user: null, session: null }, error: null });

      const result = await authRepository.signInWithEmailOtp('hello@example.com');

      expect(spy).toHaveBeenCalledWith({
        email: 'hello@example.com',
        options: { shouldCreateUser: true },
      });
      expect(result.error).toBeNull();
    });

    it('signInWithPhoneOtp requests SMS OTP with shouldCreateUser', async () => {
      const spy = jest
        .spyOn(supabase.auth, 'signInWithOtp')
        .mockResolvedValue({ data: { user: null, session: null }, error: null });

      const result = await authRepository.signInWithPhoneOtp('+919876543210');

      expect(spy).toHaveBeenCalledWith({
        phone: '+919876543210',
        options: { shouldCreateUser: true },
      });
      expect(result.error).toBeNull();
    });

    it('verifyOtp handles phone SMS verification', async () => {
      const spy = jest.spyOn(supabase.auth, 'verifyOtp').mockResolvedValue({
        data: { user: mockUser, session: mockSession },
        error: null,
      });

      const result = await authRepository.verifyOtp({
        phone: '+919876543210',
        token: '123456',
        type: 'sms',
      });

      expect(spy).toHaveBeenCalledWith({
        phone: '+919876543210',
        token: '123456',
        type: 'sms',
      });
      expect(result.data).toEqual(mockSession);
      expect(result.error).toBeNull();
    });

    it('verifyOtp handles email token verification', async () => {
      const spy = jest.spyOn(supabase.auth, 'verifyOtp').mockResolvedValue({
        data: { user: mockUser, session: mockSession },
        error: null,
      });

      const result = await authRepository.verifyOtp({
        email: 'test@example.com',
        token: '654321',
        type: 'email',
      });

      expect(spy).toHaveBeenCalledWith({
        email: 'test@example.com',
        token: '654321',
        type: 'email',
      });
      expect(result.data).toEqual(mockSession);
    });

    it('signUpWithPassword delegates to supabase auth.signUp', async () => {
      const spy = jest.spyOn(supabase.auth, 'signUp').mockResolvedValue({
        data: { user: mockUser, session: null },
        error: null,
      });

      const result = await authRepository.signUpWithPassword('test@example.com', 'secret123');

      expect(spy).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'secret123',
      });
      expect(result.data).toEqual(mockUser);
    });

    it('signUpWithPassword returns error if user already exists (identities is empty array)', async () => {
      jest.spyOn(supabase.auth, 'signUp').mockResolvedValue({
        data: { user: { ...mockUser, identities: [] }, session: null },
        error: null,
      });

      const result = await authRepository.signUpWithPassword('test@example.com', 'secret123');

      expect(result.data).toBeNull();
      expect(result.error?.message).toContain('An account with this email already exists');
    });

    it('signInWithPassword delegates to supabase auth.signInWithPassword', async () => {
      const spy = jest.spyOn(supabase.auth, 'signInWithPassword').mockResolvedValue({
        data: { user: mockUser, session: mockSession },
        error: null,
      });

      const result = await authRepository.signInWithPassword('test@example.com', 'secret123');

      expect(spy).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'secret123',
      });
      expect(result.data).toEqual(mockSession);
    });

    it('signInWithGoogle initiates OAuth with provider google', async () => {
      const spy = jest.spyOn(supabase.auth, 'signInWithOAuth').mockResolvedValue({
        data: { provider: 'google', url: 'https://accounts.google.com/o/oauth2' },
        error: null,
      });

      const result = await authRepository.signInWithGoogle();

      expect(spy).toHaveBeenCalledWith({
        provider: 'google',
        options: {
          redirectTo: expect.any(String),
          skipBrowserRedirect: true,
        },
      });
      expect(result.data?.url).toBe('https://accounts.google.com/o/oauth2');
    });

    it('signOut calls supabase auth.signOut', async () => {
      const spy = jest.spyOn(supabase.auth, 'signOut').mockResolvedValue({ error: null });

      const result = await authRepository.signOut();

      expect(spy).toHaveBeenCalled();
      expect(result.error).toBeNull();
    });
  });

  describe('useAuthStore', () => {
    it('initialize stays offline and skips getSession when cloudAccount is disabled', async () => {
      jest.spyOn(features, 'isFeatureEnabled').mockReturnValue(false);
      const getSessionSpy = jest.spyOn(authRepository, 'getSession');

      await useAuthStore.getState().initialize();

      expect(getSessionSpy).not.toHaveBeenCalled();
      expect(useAuthStore.getState().session).toBeNull();
      expect(useAuthStore.getState().user).toBeNull();
      expect(useAuthStore.getState().isInitialized).toBe(true);
      expect(useAuthStore.getState().isLoading).toBe(false);
    });

    it('initialize fetches current session and registers listener when cloudAccount is enabled', async () => {
      jest.spyOn(features, 'isFeatureEnabled').mockReturnValue(true);
      jest.spyOn(authRepository, 'getSession').mockResolvedValue({
        data: mockSession,
        error: null,
      });

      let registeredCallback: ((session: Session | null, user: User | null) => void) | null = null;
      jest.spyOn(authRepository, 'onAuthStateChange').mockImplementation((cb) => {
        registeredCallback = cb;
        return { unsubscribe: jest.fn() } as any;
      });

      await useAuthStore.getState().initialize();

      expect(useAuthStore.getState().session).toEqual(mockSession);
      expect(useAuthStore.getState().user).toEqual(mockUser);
      expect(useAuthStore.getState().isInitialized).toBe(true);
      expect(useAuthStore.getState().isLoading).toBe(false);

      // Verify reactive auth change callback updates store
      if (registeredCallback) {
        (registeredCallback as any)(null, null);
        expect(useAuthStore.getState().session).toBeNull();
        expect(useAuthStore.getState().user).toBeNull();
      }
    });

    it('signOut clears session, user, and reset errors', async () => {
      useAuthStore.setState({
        session: mockSession,
        user: mockUser,
        isLoading: false,
        error: 'prior error',
      });

      jest.spyOn(authRepository, 'signOut').mockResolvedValue({
        data: undefined,
        error: null,
      });

      await useAuthStore.getState().signOut();

      expect(useAuthStore.getState().session).toBeNull();
      expect(useAuthStore.getState().user).toBeNull();
      expect(useAuthStore.getState().error).toBeNull();
      expect(useAuthStore.getState().isLoading).toBe(false);
    });
  });
});
