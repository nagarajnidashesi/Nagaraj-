import React, { createContext, useContext, useEffect, useState } from 'react';

export type Theme = 'dark' | 'light';
export type AccentColor = 'indigo' | 'emerald' | 'violet';
export type AppLanguage = 'en' | 'kn' | 'hi';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  accentColor: AccentColor;
  setAccentColor: (color: AccentColor) => void;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  dashboardCompact: boolean;
  setDashboardCompact: (compact: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  toggleTheme: () => {},
  setTheme: () => {},
  sidebarCollapsed: false,
  setSidebarCollapsed: () => {},
  accentColor: 'indigo',
  setAccentColor: () => {},
  language: 'en',
  setLanguage: () => {},
  dashboardCompact: false,
  setDashboardCompact: () => {},
});

function readStorage(key: string, fallback: string): string {
  try {
    const val = window.localStorage.getItem(key);
    if (val) return val;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    const saved = readStorage('rmsa_theme', 'dark');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [sidebarCollapsed, setSidebarCollapsedState] = useState<boolean>(
    () => readStorage('rmsa_sidebar_collapsed', 'false') === 'true'
  );

  const [accentColor, setAccentColorState] = useState<AccentColor>(() => {
    const saved = readStorage('rmsa_accent', 'indigo');
    return saved === 'emerald' || saved === 'violet' ? saved : 'indigo';
  });

  const [language, setLanguageState] = useState<AppLanguage>(() => {
    const saved = readStorage('rmsa_lang', 'en');
    return saved === 'kn' || saved === 'hi' ? saved : 'en';
  });

  const [dashboardCompact, setDashboardCompactState] = useState<boolean>(
    () => readStorage('rmsa_compact', 'false') === 'true'
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('rmsa_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const setSidebarCollapsed = (collapsed: boolean) => {
    setSidebarCollapsedState(collapsed);
    try {
      window.localStorage.setItem('rmsa_sidebar_collapsed', String(collapsed));
    } catch {
      // ignore
    }
  };

  const setAccentColor = (color: AccentColor) => {
    setAccentColorState(color);
    try {
      window.localStorage.setItem('rmsa_accent', color);
    } catch {
      // ignore
    }
  };

  const setLanguage = (lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem('rmsa_lang', lang);
    } catch {
      // ignore
    }
  };

  const setDashboardCompact = (compact: boolean) => {
    setDashboardCompactState(compact);
    try {
      window.localStorage.setItem('rmsa_compact', String(compact));
    } catch {
      // ignore
    }
  };

  const toggleTheme = () => setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  const setTheme = (next: Theme) => setThemeState(next);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        toggleTheme,
        setTheme,
        sidebarCollapsed,
        setSidebarCollapsed,
        accentColor,
        setAccentColor,
        language,
        setLanguage,
        dashboardCompact,
        setDashboardCompact,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
