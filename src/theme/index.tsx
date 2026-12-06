import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useSettings } from '@/stores/settings';

import { darkColors, fontFamily, fonts, lightColors, radius, shadows, spacing, touchTarget, type, type ColorTokens } from './tokens';

export type Scheme = 'light' | 'dark';

export type Theme = {
  scheme: Scheme;
  colors: ColorTokens;
  spacing: typeof spacing;
  radius: typeof radius;
  type: typeof type;
  fontFamily: string;
  fonts: typeof fonts;
  shadows: ReturnType<typeof shadows>;
  touchTarget: number;
};

function buildTheme(scheme: Scheme): Theme {
  const colors = scheme === 'dark' ? darkColors : lightColors;
  return {
    scheme,
    colors,
    shadows: shadows(colors),
    spacing,
    radius,
    type,
    fontFamily,
    fonts,
    touchTarget,
  };
}

const ThemeContext = createContext<Theme>(buildTheme('light'));

/** Picks light or dark from the user's choice, or from the phone when the choice is "system". */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const preference = useSettings((s) => s.themePreference);
  const system = useColorScheme();
  const scheme: Scheme = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  const theme = useMemo(() => buildTheme(scheme), [scheme]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

export * from './tokens';
