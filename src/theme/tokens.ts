// Design tokens: the only place colours, spacing, sizes and type live. Screens and components read
// them through useTheme(); no hard-coded colours or sizes anywhere else.
//
// Direction (owner, 2026-12-06): the look of the first CarFind app, which its users loved. Dark is
// "obsidian": near-black with a cool slate tint, a neon green that glows a little. Light is a clean
// mint-white with emerald. Slate greys for text, tinted chips (a soft fill and a thin border), and the
// old accents for icons and badges: teal, blue, yellow and purple; red stays for wanted and destructive.
// Light green (owner's plan, 2026-12-21): the first app's #00A854 for buttons, icons, borders and big
// text; small green text uses the deeper `primaryText`, since #00A854 is hard to read when small. The
// reds and accents stay deeper than the old ones so every text colour reaches 4.5:1.

const palette = {
  // Dark: obsidian and carbon.
  obsidian: '#070B0E',
  carbon900: '#0D141B',
  carbon800: '#121B24',
  carbon700: '#1A2734',
  carbon600: '#1D303F',

  // Light: mint-white and frosted emerald.
  white: '#FFFFFF',
  mint25: '#F8FBF9',
  mint50: '#F4F8F5',
  mint100: '#EBF3EE',
  mint200: '#DDE6DF',

  // Slate text.
  slate50: '#F8FAFC',
  slate400: '#94A3B8',
  slate450: '#8494A9',
  slate500: '#56657A',
  slate600: '#475569',
  slate900: '#0F172A',

  // Brand green: neon on dark, emerald on light.
  neon: '#00E676',
  neonPressed: '#00C866',
  neonSoft: '#0F3930',
  emerald: '#00A854',
  emeraldPressed: '#008F47',
  emeraldDeep: '#007A3D',
  emeraldSoft: '#E3F5EA',

  // Accents (first app's icons and badges).
  teal: '#00E5FF',
  tealDeep: '#0369A1',
  tealSoftDark: '#0D3440',
  tealSoftLight: '#E0F2FE',
  blue: '#60A5FA',
  blueDeep: '#1D4ED8',
  blueSoftDark: '#172A47',
  blueSoftLight: '#DBEAFE',
  yellow: '#FFD600',
  amberDeep: '#A14A07',
  yellowSoftDark: '#3A3410',
  yellowSoftLight: '#FEF3C7',
  purple: '#C084FC',
  purpleDeep: '#8B2BE2',
  purpleSoftDark: '#2E1F45',
  purpleSoftLight: '#F3E8FF',
  pink: '#F472B6',
  pinkDeep: '#BE185D',
  pinkSoftDark: '#2E1A2C',
  pinkSoftLight: '#FDF2F8',
  red: '#FF5252',
  redDeep: '#C21F1F',
  redSoftDark: '#3D1820',
  redSoftLight: '#FEE2E2',
} as const;

export type ColorTokens = {
  background: string;
  /** Cards, sheets, inputs. */
  surface: string;
  /** A surface on a surface: chips, inner boxes, pressed rows. */
  surfaceRaised: string;
  /** A box inside a card: number strips, action trays, details. */
  inset: string;
  border: string;
  /** Text inputs and search boxes (darker than cards in the dark theme). */
  input: string;
  text: string;
  /** Secondary text. */
  textMuted: string;
  /** Captions and hints: the quietest text that still reads. */
  textSubtle: string;
  textOnPrimary: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  /** Green for small text (captions, badges, chips); the same as primary in the dark theme. */
  primaryText: string;
  /** Wanted plate, destructive actions, errors. */
  danger: string;
  dangerSoft: string;
  /** Clean plate, success. */
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  /** Accents for icons and badges, each with a soft fill. */
  teal: string;
  tealSoft: string;
  info: string;
  infoSoft: string;
  violet: string;
  violetSoft: string;
  pink: string;
  pinkSoft: string;
  /** Bottom sheets: the card colour, as in the first app. */
  sheet: string;
  backdrop: string;
  /** Shadow under floating parts (tab bar, sheets); a faint green glow in the dark theme. */
  shadow: string;
  glow: string;
};

export const lightColors: ColorTokens = {
  background: palette.mint50,
  surface: palette.white,
  surfaceRaised: palette.mint100,
  inset: palette.mint25,
  border: palette.mint200,
  input: palette.white,
  text: palette.slate900,
  textMuted: palette.slate600,
  textSubtle: palette.slate500,
  textOnPrimary: palette.white,
  primary: palette.emerald,
  primaryPressed: palette.emeraldPressed,
  primarySoft: palette.emeraldSoft,
  primaryText: palette.emeraldDeep,
  danger: palette.redDeep,
  dangerSoft: palette.redSoftLight,
  success: palette.emeraldDeep,
  successSoft: palette.emeraldSoft,
  warning: palette.amberDeep,
  warningSoft: palette.yellowSoftLight,
  teal: palette.tealDeep,
  tealSoft: palette.tealSoftLight,
  info: palette.blueDeep,
  infoSoft: palette.blueSoftLight,
  violet: palette.purpleDeep,
  violetSoft: palette.purpleSoftLight,
  pink: palette.pinkDeep,
  pinkSoft: palette.pinkSoftLight,
  sheet: palette.white,
  backdrop: 'rgba(15, 23, 42, 0.45)',
  shadow: 'rgba(15, 23, 42, 0.08)',
  glow: 'rgba(0, 122, 58, 0)',
};

export const darkColors: ColorTokens = {
  background: palette.obsidian,
  surface: palette.carbon800,
  surfaceRaised: palette.carbon700,
  inset: palette.carbon900,
  border: palette.carbon600,
  input: palette.carbon900,
  text: palette.slate50,
  textMuted: palette.slate400,
  textSubtle: palette.slate450,
  textOnPrimary: palette.obsidian,
  primary: palette.neon,
  primaryPressed: palette.neonPressed,
  primarySoft: palette.neonSoft,
  primaryText: palette.neon,
  danger: palette.red,
  dangerSoft: palette.redSoftDark,
  success: palette.neon,
  successSoft: palette.neonSoft,
  warning: palette.yellow,
  warningSoft: palette.yellowSoftDark,
  teal: palette.teal,
  tealSoft: palette.tealSoftDark,
  info: palette.blue,
  infoSoft: palette.blueSoftDark,
  violet: palette.purple,
  violetSoft: palette.purpleSoftDark,
  pink: palette.pink,
  pinkSoft: palette.pinkSoftDark,
  sheet: palette.carbon800,
  backdrop: 'rgba(0, 0, 0, 0.7)',
  shadow: 'rgba(0, 0, 0, 0.5)',
  glow: 'rgba(0, 230, 118, 0.22)',
};

/** The colours that come as a pair (strong + soft fill): badges, chips, icon tiles, banners. */
export type Tone = 'primary' | 'danger' | 'success' | 'warning' | 'teal' | 'info' | 'violet' | 'pink' | 'neutral';

/** A tone's colour for small text: the same as strong, except the light theme's deeper green. */
export const toneInk = (colors: ColorTokens, tone: Tone) => (tone === 'primary' ? colors.primaryText : toneColors(colors, tone).strong);

export function toneColors(colors: ColorTokens, tone: Tone): { strong: string; soft: string } {
  switch (tone) {
    case 'primary':
      return { strong: colors.primary, soft: colors.primarySoft };
    case 'danger':
      return { strong: colors.danger, soft: colors.dangerSoft };
    case 'success':
      return { strong: colors.success, soft: colors.successSoft };
    case 'warning':
      return { strong: colors.warning, soft: colors.warningSoft };
    case 'teal':
      return { strong: colors.teal, soft: colors.tealSoft };
    case 'info':
      return { strong: colors.info, soft: colors.infoSoft };
    case 'violet':
      return { strong: colors.violet, soft: colors.violetSoft };
    case 'pink':
      return { strong: colors.pink, soft: colors.pinkSoft };
    case 'neutral':
      return { strong: colors.textMuted, soft: colors.surfaceRaised };
  }
}

/**
 * Shadows (CSS box-shadow, drawn natively): cards sit a little above the page, floating parts (tab bar,
 * toasts, primary buttons) more, with a faint green glow in the dark theme as in the first app.
 */
export function shadows(colors: ColorTokens) {
  return {
    card: `0px 2px 8px 0px ${colors.shadow}`,
    float: `0px 6px 18px 0px ${colors.shadow}, 0px 0px 12px 1px ${colors.glow}`,
  } as const;
}

/** 4-point spacing scale. */
export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/** Inputs and buttons 14, cards 16, the floating tab bar 22 (as in the first app). */
export const radius = { sm: 10, md: 14, lg: 16, xl: 22, pill: 999 } as const;

/** Changa in four real weights (no faked bold), loaded at start. */
export const fonts = {
  regular: 'Changa',
  semibold: 'Changa-SemiBold',
  bold: 'Changa-Bold',
  heavy: 'Changa-ExtraBold',
} as const;

export type FontWeightName = keyof typeof fonts;

/** The regular face, for text inputs. */
export const fontFamily = fonts.regular;

/**
 * Type scale: size and line height (Arabic needs generous line height). Compact like the first app,
 * but nothing below 12 (it used 9.5-11.5, too small outdoors).
 */
export const type = {
  caption: { fontSize: 12, lineHeight: 18 },
  label: { fontSize: 14, lineHeight: 21 },
  body: { fontSize: 15, lineHeight: 24 },
  title: { fontSize: 18, lineHeight: 28 },
  headline: { fontSize: 24, lineHeight: 36 },
  display: { fontSize: 32, lineHeight: 46 },
  /** The wordmark on the splash only. */
  hero: { fontSize: 40, lineHeight: 56 },
} as const;

export type TypeVariant = keyof typeof type;

/** Smallest comfortable touch target. */
export const touchTarget = 48;
