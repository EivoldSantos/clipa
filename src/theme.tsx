import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import { store } from './storage';

export type ThemePref = 'system' | 'light' | 'dark';

const palettes = {
  light: {
    bg: '#ffffff',
    card: '#f4f4f5',
    text: '#111111',
    muted: '#6b6b6b',
    border: '#cfcfd4',
    placeholder: '#8e8e93',
    button: '#111111',
    buttonText: '#ffffff',
    error: '#b00020',
    ok: '#1b7f3b',
  },
  dark: {
    bg: '#000000',
    card: '#1c1c1e',
    text: '#f2f2f7',
    muted: '#a1a1a6',
    border: '#3a3a3c',
    placeholder: '#8e8e93',
    button: '#f2f2f7',
    buttonText: '#000000',
    error: '#ff6b6b',
    ok: '#4cd07a',
  },
};
export type Palette = (typeof palettes)['light'];

function loadPref(): ThemePref {
  const v = store.getSetting('theme');
  return v === 'light' || v === 'dark' ? v : 'system';
}

function useThemeState() {
  const [pref, setPrefState] = useState<ThemePref>(loadPref);
  const system = useColorScheme();

  // Native override so keyboard, alerts and system dialogs follow the chosen mode too.
  useEffect(() => {
    Appearance.setColorScheme?.(pref === 'system' ? 'auto' : pref);
  }, [pref]);

  const setPref = (p: ThemePref) => {
    setPrefState(p);
    store.setSetting('theme', p);
  };
  // Explicit pref wins even where setColorScheme is a no-op (web).
  const scheme: 'light' | 'dark' = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  return { pref, setPref, scheme, colors: palettes[scheme] };
}

const ThemeContext = createContext<ReturnType<typeof useThemeState> | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  return <ThemeContext.Provider value={useThemeState()}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
