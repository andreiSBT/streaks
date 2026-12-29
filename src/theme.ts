import { useColorScheme, useWindowDimensions } from 'react-native';

import { useStore } from './store';

const light = {
  dark: false,
  bg: '#F6F5F2',
  card: '#FFFFFF',
  text: '#1C1B19',
  muted: '#7A776F',
  border: '#E7E4DD',
  empty: '#EEECE6',
  accent: '#F97316',
  danger: '#DC2626',
  // Validated for charts (dataviz palette check): ≥3:1 on cards, inside the lightness band.
  chart: '#EA580C',
  toast: '#1C1B19',
  toastText: '#F6F5F2',
};

const dark: typeof light = {
  dark: true,
  bg: '#121212',
  card: '#1D1D1C',
  text: '#F3F1EC',
  muted: '#9A968C',
  border: '#2C2B29',
  empty: '#2A2927',
  accent: '#FB923C',
  danger: '#F87171',
  chart: '#EA580C',
  toast: '#F3F1EC',
  toastText: '#121212',
};

export type Theme = typeof light;

/** The active palette: the user's theme setting, or the system scheme when set to "system". */
export function useTheme(): Theme {
  const system = useColorScheme();
  const { settings } = useStore();
  const mode = settings.theme === 'system' ? system : settings.theme;
  return mode === 'dark' ? dark : light;
}

/** `#RRGGBB` plus an alpha from 0 to 1, for soft tints of a habit colour. */
export function withAlpha(hex: string, alpha: number): string {
  return hex + Math.round(alpha * 255).toString(16).padStart(2, '0');
}

/** Two-column layout on wide windows (tablets, desktop). */
export function useLayout() {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  return { wide, maxWidth: wide ? 980 : 560 };
}
