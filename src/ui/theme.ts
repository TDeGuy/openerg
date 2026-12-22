import { useSettings } from '@/storage/settings';

export interface Palette {
  /** Dark background (drives the status-bar style). */
  dark: boolean;
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textDim: string;
  textFaint: string;
  accent: string;
  accentText: string;
  /** Second blade paint: patterns and comparison marks only, never text. */
  paint2: string;
  good: string;
  warn: string;
  bad: string;
  /** Chart series colours. */
  pace: string;
  watts: string;
  rate: string;
  heart: string;
  force: string;
  forceAlt: string;
  /** HR / training zone colours, index 0 = zone 1. */
  zones: [string, string, string, string, string];
}

export const spacing = { xs: 4, sm: 8, md: 12, lg: 20, xl: 24, xxl: 32 } as const;
export const radius = { sm: 6, md: 12, lg: 20, pill: 999 } as const;

export type FontFace = 'Sofia-Display' | 'Sofia-Regular' | 'Sofia-SemiBold' | 'Sofia-Bold';

export const font = {
  display: 'Sofia-Display' as FontFace,
  regular: 'Sofia-Regular' as FontFace,
  semibold: 'Sofia-SemiBold' as FontFace,
  bold: 'Sofia-Bold' as FontFace,
  /** Heavy condensed figures that keep their width as they change. */
  metric: { fontVariant: ['tabular-nums'] as 'tabular-nums'[], fontFamily: 'Sofia-Display' as FontFace },
  size: { xs: 13, sm: 15, md: 17, lg: 21, xl: 28, xxl: 44, huge: 64 },
};

/** Tideway: river green, primrose and coral. The default kit. */
const glacier: Palette = {
  dark: true,
  bg: '#0F3A38', surface: '#174846', surfaceAlt: '#215653', border: '#33706B',
  text: '#F6F3E4', textDim: '#C6DAD0', textFaint: '#A9C6BB',
  accent: '#FFD447', accentText: '#0F3A38', paint2: '#FF7D5C',
  good: '#8CE5A6', warn: '#FFB74A', bad: '#FFA08C',
  pace: '#FFD447', watts: '#FF9C7D', rate: '#8FD8F0', heart: '#FFA08C',
  force: '#FFD447', forceAlt: '#8FD8F0',
  zones: ['#A9C6BB', '#8CE5A6', '#8FD8F0', '#FFD447', '#FF9C7D'],
};

/** Cedar: varnished hull brown, orange and cream. */
const ember: Palette = {
  dark: true,
  bg: '#47231A', surface: '#562D22', surfaceAlt: '#66392C', border: '#87523F',
  text: '#FFF3E2', textDim: '#EBCFBB', textFaint: '#D9B49D',
  accent: '#FFB13D', accentText: '#47231A', paint2: '#F3E6CF',
  good: '#A8DF95', warn: '#FFD166', bad: '#FFB0A0',
  pace: '#FFB13D', watts: '#F3E6CF', rate: '#9FD4E8', heart: '#FFB0A0',
  force: '#FFB13D', forceAlt: '#9FD4E8',
  zones: ['#D9B49D', '#A8DF95', '#9FD4E8', '#FFB13D', '#FFB0A0'],
};

/** Cerise: plum, bright pink and white. */
const regatta: Palette = {
  dark: true,
  bg: '#40173A', surface: '#502148', surfaceAlt: '#612C58', border: '#83467A',
  text: '#FFF2F8', textDim: '#E9C9DD', textFaint: '#D5ABC7',
  accent: '#FF9CC0', accentText: '#40173A', paint2: '#FFF2F8',
  good: '#A0E3B4', warn: '#FFCB66', bad: '#FFB3A3',
  pace: '#FF9CC0', watts: '#FFCB66', rate: '#A9CDFF', heart: '#FFB3A3',
  force: '#FF9CC0', forceAlt: '#A9CDFF',
  zones: ['#D5ABC7', '#A0E3B4', '#A9CDFF', '#FFCB66', '#FF9CC0'],
};

/** Isis: deep blue, sky and signal orange. */
const boathouse: Palette = {
  dark: true,
  bg: '#122C5C', surface: '#1B386D', surfaceAlt: '#26467F', border: '#3E629F',
  text: '#F2F6FF', textDim: '#C7D6F2', textFaint: '#A9BEE4',
  accent: '#9BD3FF', accentText: '#122C5C', paint2: '#FF7436',
  good: '#93E3B0', warn: '#FFC457', bad: '#FFB0A8',
  pace: '#9BD3FF', watts: '#FFB37F', rate: '#D5C2FF', heart: '#FFB0A8',
  force: '#9BD3FF', forceAlt: '#FFB37F',
  zones: ['#A9BEE4', '#93E3B0', '#9BD3FF', '#FFC457', '#FFB0A8'],
};

/** Duck egg: a light kit for bright rooms. */
const chalk: Palette = {
  dark: false,
  bg: '#D3E8E1', surface: '#E6F3EE', surfaceAlt: '#BFDAD1', border: '#93B8AC',
  text: '#0C2B33', textDim: '#28464D', textFaint: '#3C595F',
  accent: '#0D4A6B', accentText: '#F2FBF8', paint2: '#E2573B',
  good: '#0F5F38', warn: '#7A4300', bad: '#A01F2B',
  pace: '#0D4A6B', watts: '#7A4300', rate: '#5B3596', heart: '#A01F2B',
  force: '#0D4A6B', forceAlt: '#A23A22',
  zones: ['#3C595F', '#0F5F38', '#0D4A6B', '#7A4300', '#A01F2B'],
};

/** Ids are stored in settings, so they keep their old names. */
export const THEMES = {
  glacier: { name: 'Tideway', palette: glacier },
  ember: { name: 'Cedar', palette: ember },
  regatta: { name: 'Cerise', palette: regatta },
  boathouse: { name: 'Isis', palette: boathouse },
  chalk: { name: 'Duck egg', palette: chalk },
} as const;

export type ThemeId = keyof typeof THEMES;

/** Stored values from before named themes existed map onto the new ids. */
export function resolveThemeId(pref: string): ThemeId {
  if (pref in THEMES) return pref as ThemeId;
  if (pref === 'light' || pref === 'daylight') return 'chalk';
  if (pref === 'tide') return 'glacier';
  return 'glacier';
}

/** Current palette, honouring the user's theme setting. */
export function useTheme(): Palette {
  const pref = useSettings((s) => s.settings.theme);
  return THEMES[resolveThemeId(pref)].palette;
}
