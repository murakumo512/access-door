export type AppThemeMode = 'dark' | 'light';

export interface ThemePalette {
  mode: AppThemeMode;
  bg: string;
  card: string;
  subtle: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryStrong: string;
  primarySoft: string;
  primaryText: string;
  onPrimary: string;
  violet: string;
  success: string;
  successSoft: string;
  successText: string;
  warning: string;
  warningSoft: string;
  warningText: string;
  error: string;
  errorSoft: string;
  errorText: string;
}

export const LIGHT_THEME: ThemePalette = {
  mode: 'light',
  bg: '#F8FAFC',
  card: '#FFFFFF',
  subtle: '#F1F5F9',
  border: '#CBD5E1',
  text: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#475569',
  primary: '#6366F1',
  primaryStrong: '#4F46E5',
  primarySoft: 'rgba(99, 102, 241, 0.12)',
  primaryText: '#3730A3',
  onPrimary: '#FFFFFF',
  violet: '#8B5CF6',
  success: '#22C55E',
  successSoft: '#ECFDF5',
  successText: '#15803D',
  warning: '#F59E0B',
  warningSoft: '#FFFBEB',
  warningText: '#92400E',
  error: '#EF4444',
  errorSoft: '#FEF2F2',
  errorText: '#B91C1C',
};

export const DARK_THEME: ThemePalette = {
  mode: 'dark',
  bg: '#0B0F19',
  card: '#111827',
  subtle: '#1E293B',
  border: '#334155',
  text: '#F8FAFC',
  textSecondary: '#E2E8F0',
  textMuted: '#CBD5E1',
  primary: '#6366F1',
  primaryStrong: '#4F46E5',
  primarySoft: 'rgba(99, 102, 241, 0.22)',
  primaryText: '#C7D2FE',
  onPrimary: '#FFFFFF',
  violet: '#8B5CF6',
  success: '#22C55E',
  successSoft: 'rgba(34, 197, 94, 0.16)',
  successText: '#86EFAC',
  warning: '#F59E0B',
  warningSoft: 'rgba(245, 158, 11, 0.16)',
  warningText: '#FDE68A',
  error: '#EF4444',
  errorSoft: 'rgba(239, 68, 68, 0.16)',
  errorText: '#FCA5A5',
};
