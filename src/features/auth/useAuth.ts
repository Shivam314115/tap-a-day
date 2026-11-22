import { useAuthStore } from './authStore';
import { authRepository } from './authRepository';

export function useAuth() {
  const session = useAuthStore((state) => state.session);
  const user = useAuthStore((state) => state.user);
  const isLoading = useAuthStore((state) => state.isLoading);
  const isInitialized = useAuthStore((state) => state.isInitialized);
  const error = useAuthStore((state) => state.error);
  const initialize = useAuthStore((state) => state.initialize);
  const signOut = useAuthStore((state) => state.signOut);
  const setError = useAuthStore((state) => state.setError);

  return {
    session,
    user,
    isAuthenticated: Boolean(session && user),
    isLoading,
    isInitialized,
    error,
    initialize,
    signOut,
    setError,
    // Direct repository operations
    signInWithEmailOtp: authRepository.signInWithEmailOtp,
    signInWithPhoneOtp: authRepository.signInWithPhoneOtp,
    verifyOtp: authRepository.verifyOtp,
    signUpWithPassword: authRepository.signUpWithPassword,
    signInWithPassword: authRepository.signInWithPassword,
    signInWithGoogle: authRepository.signInWithGoogle,
  };
}
