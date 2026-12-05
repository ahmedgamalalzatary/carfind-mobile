// Design tokens: the only place colours, spacing, sizes and type live. Screens and components read
// them through useTheme(); no hard-coded colours or sizes anywhere else.
//
// Direction: a field tool used outdoors, in a car, often at night. Calm ink neutrals, one confident
// blue for actions, and two loud signal colours kept for what matters: red = wanted, green = clean.

const palette = {
  ink950: '#0B0E13',
  ink900: '#11151C',
  ink850: '#161B23',
  ink800: '#1D232D',
  ink700: '#2A3240',
  ink500: '#5B6575',
  ink400: '#8892A2',
  ink200: '#C9CFD8',
  ink100: '#E4E8EE',
  ink50: '#F4F6F9',
  white: '#FFFFFF',

  blue600: '#1D5BD8',
  blue500: '#2F6FEB',
  blue400: '#5B8EF5',
  blue100: '#DCE7FD',
  blue900: '#14264A',

  red600: '#C9302C',
  red500: '#E5484D',
  red100: '#FDE2E1',
  red900: '#4A1515',

  green600: '#1F8A55',
  green500: '#30A46C',
  green100: '#DDF3E6',
  green900: '#123A26',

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
  background: palette.ink50,
  surface: palette.white,
  surfaceRaised: palette.white,
  border: palette.ink100,
  text: palette.ink900,
  textMuted: palette.ink500,
  textOnPrimary: palette.white,
  primary: palette.blue600,
  primaryPressed: palette.blue500,
  primarySoft: palette.blue100,
  danger: palette.red600,
  dangerSoft: palette.red100,
  success: palette.green600,
  successSoft: palette.green100,
  warning: palette.amber600,
  warningSoft: palette.amber100,
  backdrop: 'rgba(11, 14, 19, 0.5)',
};

export const darkColors: ColorTokens = {
  background: palette.ink950,
  surface: palette.ink900,
  surfaceRaised: palette.ink850,
  border: palette.ink700,
  text: palette.ink100,
  textMuted: palette.ink400,
  textOnPrimary: palette.white,
  primary: palette.blue500,
  primaryPressed: palette.blue400,
  primarySoft: palette.blue900,
  danger: palette.red500,
  dangerSoft: palette.red900,
  success: palette.green500,
  successSoft: palette.green900,
  warning: palette.amber500,
  warningSoft: palette.amber900,
  backdrop: 'rgba(0, 0, 0, 0.6)',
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
