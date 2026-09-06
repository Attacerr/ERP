export const colors = {
  background: '#F6F7F9',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF1F5',
  border: '#DDE2E8',
  text: '#111827',
  textMuted: '#6B7280',
  primary: '#1F4ED8',
  primaryPressed: '#1A41B5',
  primarySoft: '#E8EEFD',
  onPrimary: '#FFFFFF',
  danger: '#C62828',
  dangerSoft: '#FDECEC',
  success: '#1B7F4B',
  successSoft: '#E6F4EC',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const typography = {
  title: { fontSize: 28, fontWeight: '700', color: colors.text },
  heading: { fontSize: 20, fontWeight: '600', color: colors.text },
  body: { fontSize: 16, color: colors.text },
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  caption: { fontSize: 13, color: colors.textMuted },
} as const;
