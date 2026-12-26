// Design tokens: the only place colours, spacing, sizes and type live. Screens and components read
// them through useTheme(); no hard-coded colours or sizes anywhere else.
//
// Direction (rebrand to رصد / Rasd, 2026-12-26): road signage for people who work outdoors, by day and
// by night. Dark is "asphalt": a warm near-black with a signal orange that glows a little, like a
// reflector in headlights. Light is "concrete": a warm off-white with a deeper, burnt signal orange.
// Warm stone greys for text, tinted chips (a soft fill and a thin border), and clear accents for icons
// and badges: teal, blue, yellow and purple. Green stays for a wanted plate and success (owner, 2026-12-21),
// crimson for destructive actions and errors.
// As before: light colours are deep, with white text on them; dark colours are bright, with near-black
// text on them. Every text colour reaches 4.5:1 on the backgrounds it sits on.

const palette = {
  // Dark: asphalt.
  asphalt950: '#0F0F0E',
  asphalt900: '#141311',
  asphalt800: '#1C1B18',
  asphalt700: '#262420',
  asphalt600: '#34312C',

  // Light: concrete.
  white: '#FFFFFF',
  concrete25: '#FAF9F7',
  concrete50: '#F6F5F2',
  concrete100: '#EEECE7',
  concrete200: '#E2DFD8',

  // Warm stone text.
  stone50: '#F7F5F2',
  stone400: '#ADA79F',
  stone450: '#968F87',
  stone500: '#68625B',
  stone600: '#514C46',
  stone900: '#1A1816',

  // Brand: signal orange, bright on dark, burnt on light (white text must read on it).
  signal: '#FF6A13',
  signalPressed: '#E85A08',
  signalSoftDark: '#3A2112',
  burnt: '#C84300',
  burntPressed: '#A93800',
  burntDeep: '#B33B00',
  burntSoft: '#FDEBDD',

  // Accents and states.
  green: '#34D27B',
  greenDeep: '#13733A',
  greenSoftDark: '#12301F',
  greenSoftLight: '#DCF5E4',
  teal: '#2DD4BF',
  tealDeep: '#0F766E',
  tealSoftDark: '#0E2E2B',
  tealSoftLight: '#D9F4F0',
  blue: '#60A5FA',
  blueDeep: '#1D4ED8',
  blueSoftDark: '#16263F',
  blueSoftLight: '#DBEAFE',
  yellow: '#FACC15',
  yellowDeep: '#925805',
  yellowSoftDark: '#352C0B',
  yellowSoftLight: '#FEF6D3',
  purple: '#C084FC',
  purpleDeep: '#7E22CE',
  purpleSoftDark: '#2B1D3D',
  purpleSoftLight: '#F3E8FF',
  pink: '#F472B6',
  pinkDeep: '#BE185D',
  pinkSoftDark: '#35182A',
  pinkSoftLight: '#FCE7F3',
  crimson: '#FF4D6A',
  crimsonDeep: '#C8102E',
  crimsonSoftDark: '#3D1520',
  crimsonSoftLight: '#FDE4E8',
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
  /** Text and icons on any strong fill (primary, danger, warning, teal, violet). */
  textOnPrimary: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  /** Brand colour for small text (captions, badges, chips); the same as primary in the dark theme. */
  primaryText: string;
  /** Destructive actions, errors; a wanted plate on the map. */
  danger: string;
  dangerSoft: string;
  /** Wanted plate in lists (owner, 2026-12-21), success. */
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
  /** Bottom sheets: the card colour. */
  sheet: string;
  backdrop: string;
  /** Shadow under floating parts (tab bar, sheets); a faint orange glow in the dark theme. */
  shadow: string;
  glow: string;
};

export const lightColors: ColorTokens = {
  background: palette.concrete50,
  surface: palette.white,
  surfaceRaised: palette.concrete100,
  inset: palette.concrete25,
  border: palette.concrete200,
  input: palette.white,
  text: palette.stone900,
  textMuted: palette.stone600,
  textSubtle: palette.stone500,
  textOnPrimary: palette.white,
  primary: palette.burnt,
  primaryPressed: palette.burntPressed,
  primarySoft: palette.burntSoft,
  primaryText: palette.burntDeep,
  danger: palette.crimsonDeep,
  dangerSoft: palette.crimsonSoftLight,
  success: palette.greenDeep,
  successSoft: palette.greenSoftLight,
  warning: palette.yellowDeep,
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
  backdrop: 'rgba(26, 24, 22, 0.45)',
  shadow: 'rgba(26, 24, 22, 0.08)',
  glow: 'rgba(200, 67, 0, 0)',
};

export const darkColors: ColorTokens = {
  background: palette.asphalt950,
  surface: palette.asphalt800,
  surfaceRaised: palette.asphalt700,
  inset: palette.asphalt900,
  border: palette.asphalt600,
  input: palette.asphalt900,
  text: palette.stone50,
  textMuted: palette.stone400,
  textSubtle: palette.stone450,
  textOnPrimary: palette.asphalt950,
  primary: palette.signal,
  primaryPressed: palette.signalPressed,
  primarySoft: palette.signalSoftDark,
  primaryText: palette.signal,
  danger: palette.crimson,
  dangerSoft: palette.crimsonSoftDark,
  success: palette.green,
  successSoft: palette.greenSoftDark,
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
  sheet: palette.asphalt800,
  backdrop: 'rgba(0, 0, 0, 0.7)',
  shadow: 'rgba(0, 0, 0, 0.5)',
  glow: 'rgba(255, 106, 19, 0.2)',
};

/** The colours that come as a pair (strong + soft fill): badges, chips, icon tiles, banners. */
export type Tone = 'primary' | 'danger' | 'success' | 'warning' | 'teal' | 'info' | 'violet' | 'pink' | 'neutral';

/** A tone's colour for small text: the same as strong, except the light theme's deeper orange. */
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
 * toasts, primary buttons) more, with a faint orange glow in the dark theme.
 */
export function shadows(colors: ColorTokens) {
  return {
    card: `0px 2px 8px 0px ${colors.shadow}`,
    float: `0px 6px 18px 0px ${colors.shadow}, 0px 0px 12px 1px ${colors.glow}`,
  } as const;
}

/** 4-point spacing scale. */
export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/** Tighter than before, like road signs: inputs and buttons 10, cards 12, the floating tab bar 18. */
export const radius = { sm: 8, md: 10, lg: 12, xl: 18, pill: 999 } as const;

/**
 * IBM Plex Sans Arabic in four real weights (no faked bold), loaded at start. Plex has no ExtraBold:
 * each name moves one step lighter than Changa's, so headings still stand out from body text.
 */
export const fonts = {
  regular: 'IBMPlexSansArabic',
  semibold: 'IBMPlexSansArabic-Medium',
  bold: 'IBMPlexSansArabic-SemiBold',
  heavy: 'IBMPlexSansArabic-Bold',
} as const;

export type FontWeightName = keyof typeof fonts;

/** The regular face, for text inputs. */
export const fontFamily = fonts.regular;

/**
 * Type scale: size and line height. Plex Arabic is 1.5 em tall (ascent + descent), so every line
 * height is at least 1.5x the size, or tall letters would be cut. Nothing below 12 (outdoors).
 */
export const type = {
  caption: { fontSize: 12, lineHeight: 18 },
  label: { fontSize: 14, lineHeight: 21 },
  body: { fontSize: 15, lineHeight: 24 },
  title: { fontSize: 18, lineHeight: 28 },
  headline: { fontSize: 24, lineHeight: 36 },
  display: { fontSize: 32, lineHeight: 48 },
  /** The wordmark on the splash only. */
  hero: { fontSize: 40, lineHeight: 60 },
} as const;

export type TypeVariant = keyof typeof type;

/** Smallest comfortable touch target. */
export const touchTarget = 48;
