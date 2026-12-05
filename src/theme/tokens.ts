// Design tokens: the only place colours, spacing, sizes and type live. Screens and components read
// them through useTheme(); no hard-coded colours or sizes anywhere else.
//
// Direction (owner, 2026-12-05: black, white and green): a field tool used outdoors, in a car, often
// at night. Pure neutral greys from white to black, one green for actions and for "clean", and two
// signal colours kept only for safety: red = wanted / destructive, amber = warning.

const palette = {
  black: '#000000',
  gray950: '#0A0A0A',
  gray900: '#121212',
  gray850: '#1A1A1A',
  gray700: '#2E2E2E',
  gray500: '#6B6B6B',
  gray400: '#A3A3A3',
  gray200: '#D4D4D4',
  gray100: '#E8E8E8',
  gray50: '#F5F5F5',
  white: '#FFFFFF',

  // The brand green: deep enough for white text in the light theme (5:1), bright on black.
  green800: '#116B37',
  green700: '#15803D',
  green500: '#22C55E',
  green400: '#4ADE80',
  green100: '#DCFCE7',
  green950: '#06301A',

  red600: '#C9302C',
  red500: '#E5484D',
  red100: '#FDE2E1',
  red900: '#4A1515',

  amber600: '#B7791F',
  amber500: '#F5A524',
  amber100: '#FDF0D5',
  amber900: '#4A3410',
} as const;

export type ColorTokens = {
  background: string;
  surface: string;
  surfaceRaised: string;
  border: string;
  text: string;
  textMuted: string;
  textOnPrimary: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  /** Wanted plate, destructive actions, errors. */
  danger: string;
  dangerSoft: string;
  /** Clean plate, success. */
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  backdrop: string;
};

export const lightColors: ColorTokens = {
  background: palette.gray50,
  surface: palette.white,
  surfaceRaised: palette.white,
  border: palette.gray100,
  text: palette.black,
  textMuted: palette.gray500,
  textOnPrimary: palette.white,
  primary: palette.green700,
  primaryPressed: palette.green800,
  primarySoft: palette.green100,
  danger: palette.red600,
  dangerSoft: palette.red100,
  success: palette.green700,
  successSoft: palette.green100,
  warning: palette.amber600,
  warningSoft: palette.amber100,
  backdrop: 'rgba(0, 0, 0, 0.5)',
};

export const darkColors: ColorTokens = {
  background: palette.black,
  surface: palette.gray950,
  surfaceRaised: palette.gray850,
  border: palette.gray700,
  text: palette.white,
  textMuted: palette.gray400,
  textOnPrimary: palette.black,
  primary: palette.green500,
  primaryPressed: palette.green400,
  primarySoft: palette.green950,
  danger: palette.red500,
  dangerSoft: palette.red900,
  success: palette.green500,
  successSoft: palette.green950,
  warning: palette.amber500,
  warningSoft: palette.amber900,
  backdrop: 'rgba(0, 0, 0, 0.7)',
};

/** 4-point spacing scale. */
export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

/** The one font, loaded at start (Changa). */
export const fontFamily = 'Changa';

/** Type scale: size and line height (Arabic needs generous line height). */
export const type = {
  caption: { fontSize: 12, lineHeight: 18 },
  label: { fontSize: 14, lineHeight: 20 },
  body: { fontSize: 16, lineHeight: 26 },
  title: { fontSize: 20, lineHeight: 30 },
  headline: { fontSize: 26, lineHeight: 38 },
  display: { fontSize: 34, lineHeight: 48 },
} as const;

export type TypeVariant = keyof typeof type;

/** Smallest comfortable touch target. */
export const touchTarget = 48;
