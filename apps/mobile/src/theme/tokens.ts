// Mandatory design tokens (spec §4). Every screen uses these; no ad-hoc colours.
export const colors = {
  bg: '#080C09',
  bg2: '#101811',
  card: '#17231A',
  elevated: '#202E24',
  accent: '#70E33B',
  accent2: '#B4F58B',
  text: '#FFFFFF',
  text2: '#A6B2A6',
  border: '#26382B',
  borderStrong: '#35503B',
  glow: 'rgba(112,227,59,0.18)',
  onAccent: '#071006',
  // Status tones stay inside the green/grey family; meaning is always also given in text/icons (spec §20).
  warn: '#D9E36F',
  danger: '#F08A7A',
  muted: '#6E7C70',
  overlay: 'rgba(4,7,5,0.78)',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 18, xl: 24, pill: 999 } as const;
export const type = {
  display: { fontSize: 30, fontWeight: '700' as const, letterSpacing: -0.5 },
  title: { fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.3 },
  heading: { fontSize: 17, fontWeight: '600' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  small: { fontSize: 13, fontWeight: '400' as const },
  label: { fontSize: 12, fontWeight: '600' as const },
  mono: { fontSize: 13, fontVariant: ['tabular-nums'] as ('tabular-nums')[] },
};
export const hitSlop = { top: 8, bottom: 8, left: 8, right: 8 };
export const minTouch = 44;
