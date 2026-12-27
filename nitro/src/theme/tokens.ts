/**
 * Trove design tokens (the "Atelier" identity).
 * Warm, calm, communal. A noticeboard for real life, not software for work.
 * These exact values are the source of truth from the product spec.
 */

/** The light palette. Every key has a dark counterpart in `darkColors`. */
export const lightColors = {
  // Core
  paper: '#F2EAD9', // app background (warm oat)
  surface: '#FBF6EC', // cards
  surfaceAlt: '#F7F0E1', // subtle fills
  ink: '#2B2620', // primary text (warm espresso)
  inkSoft: '#6A5F52', // secondary text
  inkFaint: '#A3947E', // metadata
  hairline: '#E4D9C3', // borders
  hairlineSoft: '#EADFCB',

  // Brand
  brand: '#4C6444', // primary actions
  brandDeep: '#3A4E34', // pressed / dark-green text
  brandSoft: '#E7ECDD', // green wash, label backgrounds
  honey: '#D29A40', // warm accent and spark

  // On-color text
  onBrand: '#FBF6EC',

  // Priority
  priorityHigh: '#C04A3C',
  priorityMedium: '#4C6444',
  priorityLow: '#C9BCA4',

  // Overdue (light red card wash)
  overdueSurface: '#F6E1DC',
  overdueBorder: '#E4B6AC',

  // Coming up (honey wash, for a date bearing down but not yet missed)
  dueSoonSurface: '#F8EAD2',
  dueSoonBorder: '#E7C892',
  dueSoonInk: '#9A6B1E',

  // Stuck (no progress for a week or more). A card warms from `surface`
  // through the warm stop to the hot one as the weeks pass.
  stuckWarmSurface: '#F7E4C6',
  stuckWarmBorder: '#E5C690',
  stuckHotSurface: '#EDB9AC',
  stuckHotBorder: '#D48A79',

  // A code block in notes: dark in both schemes.
  codeSurface: '#2B2620',
  codeBorder: '#3A342C',
  codeInk: '#F3F4F6',

  // Text and icons over photos and video, which stay light in both schemes.
  onMedia: '#FBF6EC',

  // The dim behind a sheet or drawer.
  scrim: 'rgba(43, 38, 32, 0.45)',
  // `surface` with no opacity, the end of a fade from it.
  surfaceClear: 'rgba(251, 246, 236, 0)',

  white: '#FFFFFF',
  transparent: 'transparent',
};

export type Palette = { readonly [K in keyof typeof lightColors]: string };

/**
 * The dark palette: the same oat, espresso and green, turned over. Paper is a
 * warm espresso, text is oat, and the green lifts to a sage that reads on the
 * dark ground, with espresso text on its buttons.
 */
export const darkColors: Palette = {
  // Core
  paper: '#1A1713', // app background (deep espresso)
  surface: '#26221C', // cards
  surfaceAlt: '#211D18', // subtle fills
  ink: '#F2EAD9', // primary text (oat)
  inkSoft: '#C2B5A2', // secondary text
  inkFaint: '#8C7F6C', // metadata
  hairline: '#3A332A', // borders
  hairlineSoft: '#2F2A23',

  // Brand
  brand: '#86A277', // primary actions (sage)
  brandDeep: '#B2C9A3', // pressed / green text
  brandSoft: '#2A3326', // green wash, label backgrounds
  honey: '#DDA852', // warm accent and spark

  // On-color text
  onBrand: '#1A1713',

  // Priority
  priorityHigh: '#DA6A57',
  priorityMedium: '#86A277',
  priorityLow: '#5C5247',

  // Overdue (dark red card wash)
  overdueSurface: '#3A2420',
  overdueBorder: '#653B32',

  // Coming up (honey wash)
  dueSoonSurface: '#352B1B',
  dueSoonBorder: '#6B5426',
  dueSoonInk: '#E6BC6C',

  // Stuck
  stuckWarmSurface: '#362B1A',
  stuckWarmBorder: '#6B5426',
  stuckHotSurface: '#4A231D',
  stuckHotBorder: '#80392D',

  codeSurface: '#110F0C',
  codeBorder: '#3A332A',
  codeInk: '#F3F4F6',

  onMedia: '#FBF6EC',

  scrim: 'rgba(0, 0, 0, 0.55)',
  surfaceClear: 'rgba(38, 34, 28, 0)',

  white: '#FFFFFF',
  transparent: 'transparent',
};

export type ColorScheme = 'light' | 'dark';

/** The palette for a colour scheme. In components, use `useColors()`. */
export function colorsFor(scheme: ColorScheme): Palette {
  return scheme === 'dark' ? darkColors : lightColors;
}

/** Accent colors a space can take (shown as a dot and on tags). */
export const spaceAccents = {
  sage: '#5F7050',
  brand: '#4C6444',
  moss: '#6E7A3C',
  teal: '#3F6E63',
  dusk: '#5B6E7A',
  lilac: '#7C6E9A',
  plum: '#8E5B6A',
  rose: '#B5566A',
  terracotta: '#C16E43',
  clay: '#A6572F',
  ochre: '#C2922F',
  honey: '#D29A40',
} as const;

export type SpaceAccentName = keyof typeof spaceAccents;

export const spaceAccentOrder: SpaceAccentName[] = [
  'sage',
  'brand',
  'moss',
  'teal',
  'dusk',
  'lilac',
  'plum',
  'rose',
  'terracotta',
  'clay',
  'ochre',
  'honey',
];

/** Resolve a stored space color (hex or accent name) to a hex value. */
export function resolveAccent(color: string | null | undefined): string {
  if (!color) return spaceAccents.sage;
  if (color in spaceAccents) return spaceAccents[color as SpaceAccentName];
  return color; // already a hex value
}

/** Example label chip tints (warm). */
export const labelChips = {
  urgent: { bg: '#F6E1DC', text: '#A23A30' },
  events: { bg: '#E7ECDD', text: '#3A4E34' },
  content: { bg: '#FBEFD9', text: '#9A6A12' },
} as const;

export const darkLabelChips: { readonly [K in keyof typeof labelChips]: { bg: string; text: string } } = {
  urgent: { bg: '#3A2420', text: '#E89384' },
  events: { bg: '#2A3326', text: '#B2C9A3' },
  content: { bg: '#352B1B', text: '#E6BC6C' },
};

export function labelChipsFor(scheme: ColorScheme) {
  return scheme === 'dark' ? darkLabelChips : labelChips;
}

export const priority = {
  high: { label: 'High' },
  medium: { label: 'Medium' },
  low: { label: 'Low' },
} as const;

export type PriorityLevel = keyof typeof priority;

// Hottest red, then amber, then the warm neutral used for the bottom of a list.
// The top fifth of a list stays hottest so a short list still reads as urgent,
// and the rest eases to neutral. Colours are relative, so they cool when other
// tasks are lifted above.
const HEAT_HOT = '#C04A3C';
const HEAT_WARM = '#D99A4E';
const HEAT_NEUTRAL = '#C9BCA4';
// On dark paper the calm end sinks into the ground instead of standing out.
const HEAT_NEUTRAL_DARK = '#5C5247';

function lerpHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const mix = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return '#' + mix.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/**
 * Colour for a task's urgency dot from its place in the visible list.
 * `rank` 0 is the top. The first fifth stays the hot colour; the rest is a
 * smooth ramp to neutral at the last item. A lone task is hottest.
 */
export function heatColor(rank: number, total: number, scheme: ColorScheme = 'light'): string {
  const neutral = scheme === 'dark' ? HEAT_NEUTRAL_DARK : HEAT_NEUTRAL;
  if (total <= 1 || rank <= 0) return HEAT_HOT;
  const t = Math.min(1, Math.max(0, rank / (total - 1)));
  if (t <= 0.2) return HEAT_HOT;
  const stretch = (t - 0.2) / 0.8;
  if (stretch <= 0.5) return lerpHex(HEAT_HOT, HEAT_WARM, stretch / 0.5);
  return lerpHex(HEAT_WARM, neutral, (stretch - 0.5) / 0.5);
}

/**
 * Colour along the same ramp as a list's urgency dots.
 * 0 is the calm bottom (warm neutral). 1 is the urgent top (terracotta).
 */
export function importanceColor(importance: number, scheme: ColorScheme = 'light'): string {
  const steps = 21;
  const t = Number.isFinite(importance) ? Math.min(1, Math.max(0, importance)) : 0;
  const rank = Math.round((1 - t) * (steps - 1));
  return heatColor(rank, steps, scheme);
}

export const radii = {
  sm: 8,
  button: 12,
  card: 15,
  lg: 20,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

/** Font families — must match the keys registered with useFonts in the root layout. */
export const fonts = {
  // Fraunces (serif) — display & headings
  displayRegular: 'Fraunces_400Regular',
  displayMedium: 'Fraunces_500Medium',
  displaySemiBold: 'Fraunces_600SemiBold',
  displayBold: 'Fraunces_700Bold',
  // Hanken Grotesk (sans) — body & UI
  bodyRegular: 'HankenGrotesk_400Regular',
  bodyMedium: 'HankenGrotesk_500Medium',
  bodySemiBold: 'HankenGrotesk_600SemiBold',
  bodyBold: 'HankenGrotesk_700Bold',
} as const;

/** Type scale (mobile), from the spec. */
export const type = {
  screenTitle: { fontFamily: fonts.displaySemiBold, fontSize: 25, lineHeight: 30 },
  sectionHeading: { fontFamily: fonts.displaySemiBold, fontSize: 19, lineHeight: 24 },
  cardTitle: { fontFamily: fonts.bodySemiBold, fontSize: 15.5, lineHeight: 21 },
  body: { fontFamily: fonts.bodyRegular, fontSize: 15.5, lineHeight: 22 },
  bodyMedium: { fontFamily: fonts.bodyMedium, fontSize: 15.5, lineHeight: 22 },
  button: { fontFamily: fonts.bodySemiBold, fontSize: 16, lineHeight: 20 },
  meta: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 17 },
  label: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11.5,
    lineHeight: 14,
    letterSpacing: 0.8,
    textTransform: 'uppercase' as const,
  },
} as const;

/** Soft, warm shadows based on rgba(43,38,32,...). */
export const shadows = {
  card: {
    shadowColor: '#2B2620',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  floating: {
    shadowColor: '#2B2620',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
} as const;

export const theme = {
  lightColors,
  darkColors,
  spaceAccents,
  labelChips,
  priority,
  radii,
  spacing,
  fonts,
  type,
  shadows,
} as const;

export type Theme = typeof theme;
