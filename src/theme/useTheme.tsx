import React, { createContext, useContext, useMemo, useEffect, useState, useCallback } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Theme, lightTheme, darkTheme } from './theme';
import { useJournalFontStore } from './journalFontStore';

export type ThemeMode = 'system' | 'light' | 'dark';
const THEME_STORAGE_KEY = 'tap_a_day_theme_mode';

interface ThemeContextValue {
  theme: Theme;
  mode: ThemeMode;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  children: React.ReactNode;
  initialMode?: ThemeMode;
}

export function ThemeProvider({ children, initialMode = 'system' }: ThemeProviderProps) {
  const [mode, setModeState] = useState<ThemeMode>(initialMode);
  const systemColorScheme = useColorScheme();

  useEffect(() => {
    let isMounted = true;
    void useJournalFontStore.getState().initializeJournalFont();
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((saved) => {
        if (
          isMounted &&
          saved &&
          (saved === 'light' || saved === 'dark' || saved === 'system')
        ) {
          setModeState(saved as ThemeMode);
        }
      })
      .catch(() => {
        // Fallback to default
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const setMode = useCallback((newMode: ThemeMode) => {
    setModeState(newMode);
    AsyncStorage.setItem(THEME_STORAGE_KEY, newMode).catch(() => {
      // Ignore storage errors
    });
  }, []);

  const isDark = useMemo(() => {
    if (mode === 'dark') return true;
    if (mode === 'light') return false;
    return systemColorScheme === 'dark';
  }, [mode, systemColorScheme]);

  const theme = useMemo(() => (isDark ? darkTheme : lightTheme), [isDark]);

  const value = useMemo(
    () => ({
      theme,
      mode,
      isDark,
      setMode,
    }),
    [theme, mode, isDark, setMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const context = useContext(ThemeContext);
  const systemColorScheme = useColorScheme();

  if (!context) {
    // Fallback when outside ThemeProvider
    return systemColorScheme === 'dark' ? darkTheme : lightTheme;
  }

  return context.theme;
}

export function useThemeController(): ThemeContextValue {
  const context = useContext(ThemeContext);
  const systemColorScheme = useColorScheme();

  if (!context) {
    const isDark = systemColorScheme === 'dark';
    return {
      theme: isDark ? darkTheme : lightTheme,
      mode: 'system',
      isDark,
      setMode: () => {
        // No-op outside provider
      },
    };
  }

  return context;
}
