import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  TaxisColors,
  TaxisLayout,
  TaxisRadii,
  TaxisSpacing,
  getRoleColors,
} from '@/constants/taxis-theme';
import type { OrgRole } from '@/lib/types';

export type PillTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

const PILL_STYLES: Record<PillTone, { bg: string; fg: string }> = {
  brand: { bg: TaxisColors.brandSoft, fg: TaxisColors.brandInk },
  success: { bg: TaxisColors.successSoft, fg: TaxisColors.success },
  warning: { bg: TaxisColors.warningSoft, fg: TaxisColors.warning },
  danger: { bg: TaxisColors.dangerSoft, fg: TaxisColors.danger },
  neutral: { bg: TaxisColors.subtle, fg: TaxisColors.inkSecondary },
};

export function Pill({ label, tone = 'neutral' }: { label: string; tone?: PillTone }) {
  const palette = PILL_STYLES[tone];
  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }]}>
      <Text style={[styles.pillText, { color: palette.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function RoleBadge({ role }: { role: OrgRole }) {
  const palette = getRoleColors(role);
  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }]}>
      <Text style={[styles.pillText, { color: palette.fg }]} numberOfLines={1}>
        {palette.label}
      </Text>
    </View>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  orgName,
  role,
}: {
  title: string;
  subtitle?: string;
  orgName?: string | null;
  role?: OrgRole | null;
}) {
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? TaxisSpacing.lg : Math.max(insets.top, 12) + 8;

  return (
    <View style={[styles.headerWrapper, { paddingTop: topPadding }]}>
      <View style={styles.headerInner}>
        {(orgName || role) && (
          <View style={styles.headerMetaRow}>
            {orgName ? (
              <Text style={styles.orgName} numberOfLines={1}>
                {orgName}
              </Text>
            ) : null}
            {role ? <RoleBadge role={role} /> : null}
          </View>
        )}
        <Text style={styles.screenTitle}>{title}</Text>
        {subtitle ? <Text style={styles.screenSubtitle}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

export function ErrorBanner({
  message,
  onRetry,
  onDismiss,
}: {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}) {
  return (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Text style={styles.errorText}>{message}</Text>
      <View style={styles.bannerActions}>
        {onRetry ? (
          <Pressable
            onPress={onRetry}
            style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </Pressable>
        ) : null}
        {onDismiss ? (
          <Pressable
            onPress={onDismiss}
            style={({ pressed }) => [styles.dismissButton, pressed && styles.pressed]}>
            <Text style={styles.dismissButtonText}>Dismiss</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function NoticeBanner({
  message,
  tone = 'success',
  onDismiss,
}: {
  message: string;
  tone?: 'success' | 'brand' | 'warning';
  onDismiss?: () => void;
}) {
  const palette = PILL_STYLES[tone];
  return (
    <View
      style={[
        styles.noticeBanner,
        { backgroundColor: palette.bg, borderColor: `${palette.fg}33` },
      ]}>
      <Text style={[styles.noticeText, { color: palette.fg }]}>{message}</Text>
      {onDismiss ? (
        <Pressable
          onPress={onDismiss}
          hitSlop={8}
          style={({ pressed }) => [styles.noticeDismiss, pressed && styles.pressed]}>
          <Text style={[styles.noticeDismissText, { color: palette.fg }]}>✕</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <View style={styles.centerBox}>
      <ActivityIndicator size="large" color={TaxisColors.brand} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDesc}>{description}</Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={({ pressed }) => [styles.emptyButton, pressed && styles.pressed]}>
          <Text style={styles.emptyButtonText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function confirmAction(
  title: string,
  message: string,
  confirmLabel: string,
  onConfirm: () => void
) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`)) {
      onConfirm();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ]);
}

export function useTabContentBottomPadding(): number {
  const insets = useSafeAreaInsets();
  if (Platform.OS === 'web') {
    return TaxisSpacing.xl;
  }
  return Math.max(insets.bottom, 16) + 84;
}

const styles = StyleSheet.create({
  headerWrapper: {
    backgroundColor: TaxisColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: TaxisColors.line,
    paddingHorizontal: TaxisSpacing.md,
    paddingBottom: TaxisSpacing.md,
  },
  headerInner: {
    width: '100%',
    maxWidth: TaxisLayout.maxContentWidth,
    alignSelf: 'center',
    gap: 4,
  },
  headerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: TaxisSpacing.sm,
    marginBottom: 2,
  },
  orgName: {
    fontSize: 12,
    fontWeight: '600',
    color: TaxisColors.brandInk,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  screenTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: TaxisColors.ink,
    letterSpacing: -0.4,
  },
  screenSubtitle: {
    fontSize: 14,
    color: TaxisColors.inkMuted,
    marginTop: 2,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: TaxisRadii.full,
    alignSelf: 'flex-start',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  errorBanner: {
    backgroundColor: TaxisColors.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: TaxisRadii.card,
    padding: TaxisSpacing.md,
    gap: TaxisSpacing.sm,
  },
  errorText: {
    color: TaxisColors.danger,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  bannerActions: {
    flexDirection: 'row',
    gap: TaxisSpacing.sm,
    flexWrap: 'wrap',
  },
  retryButton: {
    backgroundColor: TaxisColors.danger,
    paddingHorizontal: 16,
    minHeight: 40,
    borderRadius: TaxisRadii.control,
    justifyContent: 'center',
    alignItems: 'center',
  },
  retryButtonText: {
    color: TaxisColors.inkInverse,
    fontSize: 14,
    fontWeight: '600',
  },
  dismissButton: {
    backgroundColor: TaxisColors.surface,
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 14,
    minHeight: 40,
    borderRadius: TaxisRadii.control,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dismissButtonText: {
    color: TaxisColors.danger,
    fontSize: 14,
    fontWeight: '600',
  },
  noticeBanner: {
    borderWidth: 1,
    borderRadius: TaxisRadii.card,
    paddingHorizontal: TaxisSpacing.md,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: TaxisSpacing.sm,
  },
  noticeText: {
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
    lineHeight: 20,
  },
  noticeDismiss: {
    padding: 4,
  },
  noticeDismissText: {
    fontSize: 14,
    fontWeight: '700',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: TaxisSpacing.xl,
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: TaxisColors.inkMuted,
  },
  emptyCard: {
    backgroundColor: TaxisColors.surface,
    borderWidth: 1,
    borderColor: TaxisColors.line,
    borderRadius: TaxisRadii.card,
    padding: TaxisSpacing.lg,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: TaxisColors.ink,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 14,
    color: TaxisColors.inkMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyButton: {
    marginTop: 8,
    backgroundColor: TaxisColors.brandSoft,
    paddingHorizontal: 16,
    minHeight: 42,
    borderRadius: TaxisRadii.control,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyButtonText: {
    color: TaxisColors.brandInk,
    fontSize: 14,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.78,
  },
});
