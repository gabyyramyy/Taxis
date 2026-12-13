import type { OrgRole } from '@/lib/types';

export const TaxisColors = {
  page: '#F8FAFC',
  surface: '#FFFFFF',
  subtle: '#F1F5F9',
  hero: '#0F172A',
  line: '#E2E8F0',
  lineSubtle: '#F1F5F9',
  ink: '#0F172A',
  inkSecondary: '#475569',
  inkMuted: '#64748B',
  inkInverse: '#FFFFFF',
  brand: '#4F46E5',
  brandSoft: '#EEF2FF',
  brandInk: '#4338CA',
  success: '#047857',
  successSoft: '#ECFDF5',
  warning: '#B45309',
  warningSoft: '#FFFBEB',
  danger: '#B91C1C',
  dangerSoft: '#FEF2F2',
  pastor: '#7E22CE',
  pastorSoft: '#FAF5FF',
  leader: '#1D4ED8',
  leaderSoft: '#EFF6FF',
  ops: '#0F766E',
  opsSoft: '#F0FDFA',
} as const;

export const TaxisRadii = {
  control: 8,
  card: 12,
  panel: 16,
  full: 9999,
} as const;

export const TaxisSpacing = {
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const TaxisLayout = {
  maxContentWidth: 720,
} as const;

export function getRoleColors(role: OrgRole): { bg: string; fg: string; label: string } {
  switch (role) {
    case 'PASTOR':
      return { bg: TaxisColors.pastorSoft, fg: TaxisColors.pastor, label: 'Pastor' };
    case 'OPERATIONS':
      return { bg: TaxisColors.opsSoft, fg: TaxisColors.ops, label: 'Operations' };
    case 'LEADER':
      return { bg: TaxisColors.leaderSoft, fg: TaxisColors.leader, label: 'Leader' };
    case 'MEMBER':
    default:
      return { bg: TaxisColors.subtle, fg: TaxisColors.inkSecondary, label: 'Member' };
  }
}
