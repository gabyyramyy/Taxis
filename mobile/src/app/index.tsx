import { useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  NoticeBanner,
  Pill,
  ScreenHeader,
  confirmAction,
  useTabContentBottomPadding,
} from '@/components/ui/taxis-ui';
import {
  TaxisColors,
  TaxisLayout,
  TaxisRadii,
  TaxisSpacing,
} from '@/constants/taxis-theme';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatRelativeDate } from '@/lib/format';
import type { GroupItem, JoinRequestItem } from '@/lib/types';

export default function MinistriesScreen() {
  const { activeSlug, activeMembership } = useAuth();
  const bottomPadding = useTabContentBottomPadding();

  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);

  const loadedSlugRef = useRef<string | null>(null);

  const fetchData = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
      if (!activeSlug) return;

      if (mode === 'initial') {
        setLoading(true);
      } else if (mode === 'refresh') {
        setRefreshing(true);
      }
      setError(null);

      try {
        const [groupList, requestList] = await Promise.all([
          api.getGroups(activeSlug),
          api.getJoinRequests(activeSlug).catch(() => [] as JoinRequestItem[]),
        ]);
        setGroups(groupList);
        setJoinRequests(requestList);
        loadedSlugRef.current = activeSlug;
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load ministries.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeSlug]
  );

  useFocusEffect(
    useCallback(() => {
      if (!activeSlug) return;
      const isOrgSwitch = loadedSlugRef.current !== activeSlug;
      void fetchData(isOrgSwitch ? 'initial' : 'silent');
    }, [activeSlug, fetchData])
  );

  async function handleJoinOrReapply(group: GroupItem) {
    if (!activeSlug) return;
    setBusyGroupId(group.id);
    setError(null);
    setNotice(null);
    try {
      const res = await api.joinGroup(activeSlug, group.id);
      setNotice(
        res.reapplied
          ? `Re-applied to ${group.name}. Waiting for leader approval.`
          : `Join request sent for ${group.name}.`
      );
      await fetchData('silent');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not submit join request.');
    } finally {
      setBusyGroupId(null);
    }
  }

  async function executeLeaveOrCancel(group: GroupItem, actionLabel: 'cancel' | 'leave') {
    if (!activeSlug || !group.myMembership) return;
    setBusyGroupId(group.id);
    setError(null);
    setNotice(null);
    try {
      await api.leaveOrCancelGroup(activeSlug, group.id, group.myMembership.id);
      setNotice(
        actionLabel === 'cancel'
          ? `Canceled join request for ${group.name}.`
          : `You left ${group.name}.`
      );
      await fetchData('silent');
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : `Could not ${actionLabel} membership for ${group.name}.`
      );
    } finally {
      setBusyGroupId(null);
    }
  }

  function handleLeave(group: GroupItem) {
    confirmAction(
      `Leave ${group.name}?`,
      'You will need to request approval again if you want to rejoin later.',
      'Leave Group',
      () => {
        void executeLeaveOrCancel(group, 'leave');
      }
    );
  }

  async function handleReviewRequest(
    request: JoinRequestItem,
    decision: 'APPROVED' | 'REJECTED'
  ) {
    if (!activeSlug) return;
    setBusyRequestId(request.id);
    setError(null);
    setNotice(null);
    try {
      await api.reviewJoinRequest(activeSlug, request.groupId, request.id, decision);
      const applicant = `${request.user.firstName} ${request.user.lastName}`;
      setNotice(
        decision === 'APPROVED'
          ? `Approved ${applicant} for ${request.groupName}.`
          : `Rejected ${applicant}'s request for ${request.groupName}.`
      );
      await fetchData('silent');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update join request.');
    } finally {
      setBusyRequestId(null);
    }
  }

  const isOrgManager =
    activeMembership?.role === 'PASTOR' ||
    activeMembership?.role === 'OPERATIONS' ||
    activeMembership?.role === 'LEADER';

  const renderHeader = () => (
    <View style={styles.listHeader}>
      {error ? (
        <ErrorBanner message={error} onRetry={() => void fetchData('initial')} />
      ) : null}
      {notice ? (
        <NoticeBanner message={notice} tone="success" onDismiss={() => setNotice(null)} />
      ) : null}

      {joinRequests.length > 0 ? (
        <View style={styles.requestsSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Pending Join Requests</Text>
            <Pill label={`${joinRequests.length} pending`} tone="warning" />
          </View>

          {joinRequests.map((req) => {
            const isBusy = busyRequestId === req.id;
            const applicantName = `${req.user.firstName} ${req.user.lastName}`;
            return (
              <View key={req.id} style={styles.requestCard}>
                <View style={styles.requestTopRow}>
                  <View style={styles.requestInfo}>
                    <Text style={styles.requestName}>{applicantName}</Text>
                    <Text style={styles.requestMeta}>
                      Wants to join <Text style={styles.requestGroup}>{req.groupName}</Text>
                      {req.createdAt ? ` • ${formatRelativeDate(req.createdAt)}` : ''}
                    </Text>
                    {req.user.email ? (
                      <Text style={styles.requestEmail}>{req.user.email}</Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.requestActions}>
                  <Pressable
                    disabled={isBusy}
                    onPress={() => void handleReviewRequest(req, 'APPROVED')}
                    style={({ pressed }) => [
                      styles.approveButton,
                      isBusy && styles.disabled,
                      pressed && !isBusy && styles.pressed,
                    ]}>
                    {isBusy ? (
                      <ActivityIndicator size="small" color={TaxisColors.inkInverse} />
                    ) : (
                      <Text style={styles.approveButtonText}>Approve</Text>
                    )}
                  </Pressable>

                  <Pressable
                    disabled={isBusy}
                    onPress={() => void handleReviewRequest(req, 'REJECTED')}
                    style={({ pressed }) => [
                      styles.rejectButton,
                      isBusy && styles.disabled,
                      pressed && !isBusy && styles.pressed,
                    ]}>
                    <Text style={styles.rejectButtonText}>Reject</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {groups.length > 0 ? (
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>All Ministries & Groups</Text>
          <Text style={styles.sectionCount}>{groups.length}</Text>
        </View>
      ) : null}
    </View>
  );

  const renderGroupCard = ({ item }: { item: GroupItem }) => {
    const membership = item.myMembership;
    const isBusy = busyGroupId === item.id;
    const leadersLabel =
      item.leaders.length > 0
        ? item.leaders.map((l) => `${l.firstName} ${l.lastName}`).join(', ')
        : null;

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.groupName}>{item.name}</Text>
          {membership?.status === 'APPROVED' ? (
            <Pill
              label={membership.role === 'LEADER' ? 'Group Leader' : 'Approved Member'}
              tone={membership.role === 'LEADER' ? 'brand' : 'success'}
            />
          ) : membership?.status === 'PENDING' ? (
            <Pill label="Pending Approval" tone="warning" />
          ) : membership?.status === 'REJECTED' ? (
            <Pill label="Rejected" tone="danger" />
          ) : null}
        </View>

        <Text style={styles.groupDesc}>
          {item.description || 'Community ministry group.'}
        </Text>

        <View style={styles.metaRow}>
          <Text style={styles.metaText}>
            {item.approvedCount} {item.approvedCount === 1 ? 'member' : 'members'}
          </Text>
          {isOrgManager && item.pendingCount > 0 ? (
            <Text style={styles.metaPending}>
              • {item.pendingCount} pending
            </Text>
          ) : null}
          {leadersLabel ? (
            <Text style={styles.metaText} numberOfLines={1}>
              • Led by {leadersLabel}
            </Text>
          ) : null}
        </View>

        <View style={styles.cardActions}>
          {!membership ? (
            <Pressable
              disabled={isBusy}
              onPress={() => void handleJoinOrReapply(item)}
              style={({ pressed }) => [
                styles.primaryButton,
                isBusy && styles.disabled,
                pressed && !isBusy && styles.pressed,
              ]}>
              {isBusy ? (
                <ActivityIndicator size="small" color={TaxisColors.inkInverse} />
              ) : (
                <Text style={styles.primaryButtonText}>Request to Join</Text>
              )}
            </Pressable>
          ) : null}

          {membership?.status === 'PENDING' ? (
            <Pressable
              disabled={isBusy}
              onPress={() => void executeLeaveOrCancel(item, 'cancel')}
              style={({ pressed }) => [
                styles.warningOutlineButton,
                isBusy && styles.disabled,
                pressed && !isBusy && styles.pressed,
              ]}>
              {isBusy ? (
                <ActivityIndicator size="small" color={TaxisColors.warning} />
              ) : (
                <Text style={styles.warningOutlineButtonText}>Cancel Request</Text>
              )}
            </Pressable>
          ) : null}

          {membership?.status === 'APPROVED' ? (
            <Pressable
              disabled={isBusy}
              onPress={() => handleLeave(item)}
              style={({ pressed }) => [
                styles.secondaryButton,
                isBusy && styles.disabled,
                pressed && !isBusy && styles.pressed,
              ]}>
              {isBusy ? (
                <ActivityIndicator size="small" color={TaxisColors.inkSecondary} />
              ) : (
                <Text style={styles.secondaryButtonText}>Leave Group</Text>
              )}
            </Pressable>
          ) : null}

          {membership?.status === 'REJECTED' ? (
            <Pressable
              disabled={isBusy}
              onPress={() => void handleJoinOrReapply(item)}
              style={({ pressed }) => [
                styles.brandSoftButton,
                isBusy && styles.disabled,
                pressed && !isBusy && styles.pressed,
              ]}>
              {isBusy ? (
                <ActivityIndicator size="small" color={TaxisColors.brandInk} />
              ) : (
                <Text style={styles.brandSoftButtonText}>Re-apply to Join</Text>
              )}
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Ministries"
        subtitle="Explore groups, manage memberships, and review requests"
        orgName={activeMembership?.organization.name}
        role={activeMembership?.role}
      />

      {loading ? (
        <LoadingState label="Loading ministries..." />
      ) : (
        <FlatList
          data={groups}
          keyExtractor={(item) => item.id}
          renderItem={renderGroupCard}
          ListHeaderComponent={renderHeader}
          ListEmptyComponent={
            !error ? (
              <EmptyState
                title="No ministries yet"
                description="This organization hasn't created any ministry groups yet. Pull down to refresh."
                actionLabel="Refresh"
                onAction={() => void fetchData('refresh')}
              />
            ) : undefined
          }
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: bottomPadding },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void fetchData('refresh')}
              tintColor={TaxisColors.brand}
              colors={[TaxisColors.brand]}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: TaxisColors.page,
  },
  listContent: {
    padding: TaxisSpacing.md,
    width: '100%',
    maxWidth: TaxisLayout.maxContentWidth,
    alignSelf: 'center',
    gap: 12,
  },
  listHeader: {
    gap: 14,
    marginBottom: 4,
  },
  requestsSection: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: TaxisColors.ink,
  },
  sectionCount: {
    fontSize: 13,
    fontWeight: '600',
    color: TaxisColors.inkMuted,
  },
  requestCard: {
    backgroundColor: TaxisColors.warningSoft,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: TaxisRadii.card,
    padding: TaxisSpacing.md,
    gap: 12,
  },
  requestTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  requestInfo: {
    flex: 1,
    gap: 2,
  },
  requestName: {
    fontSize: 16,
    fontWeight: '700',
    color: TaxisColors.ink,
  },
  requestMeta: {
    fontSize: 13,
    color: TaxisColors.inkSecondary,
    lineHeight: 19,
  },
  requestGroup: {
    fontWeight: '700',
    color: TaxisColors.ink,
  },
  requestEmail: {
    fontSize: 12,
    color: TaxisColors.inkMuted,
  },
  requestActions: {
    flexDirection: 'row',
    gap: TaxisSpacing.sm,
  },
  approveButton: {
    flex: 1,
    backgroundColor: TaxisColors.success,
    borderRadius: TaxisRadii.control,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approveButtonText: {
    color: TaxisColors.inkInverse,
    fontSize: 14,
    fontWeight: '600',
  },
  rejectButton: {
    flex: 1,
    backgroundColor: TaxisColors.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: TaxisRadii.control,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectButtonText: {
    color: TaxisColors.danger,
    fontSize: 14,
    fontWeight: '600',
  },
  card: {
    backgroundColor: TaxisColors.surface,
    borderWidth: 1,
    borderColor: TaxisColors.line,
    borderRadius: TaxisRadii.card,
    padding: TaxisSpacing.md,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: TaxisSpacing.sm,
  },
  groupName: {
    fontSize: 17,
    fontWeight: '700',
    color: TaxisColors.ink,
    flex: 1,
  },
  groupDesc: {
    fontSize: 14,
    color: TaxisColors.inkSecondary,
    lineHeight: 20,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 13,
    color: TaxisColors.inkMuted,
  },
  metaPending: {
    fontSize: 13,
    fontWeight: '600',
    color: TaxisColors.warning,
  },
  cardActions: {
    marginTop: 4,
    flexDirection: 'row',
    gap: TaxisSpacing.sm,
  },
  primaryButton: {
    flex: 1,
    backgroundColor: TaxisColors.brand,
    borderRadius: TaxisRadii.control,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: TaxisColors.inkInverse,
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: TaxisColors.subtle,
    borderWidth: 1,
    borderColor: TaxisColors.line,
    borderRadius: TaxisRadii.control,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: TaxisColors.inkSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  warningOutlineButton: {
    flex: 1,
    backgroundColor: TaxisColors.warningSoft,
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: TaxisRadii.control,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warningOutlineButtonText: {
    color: TaxisColors.warning,
    fontSize: 14,
    fontWeight: '600',
  },
  brandSoftButton: {
    flex: 1,
    backgroundColor: TaxisColors.brandSoft,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: TaxisRadii.control,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandSoftButtonText: {
    color: TaxisColors.brandInk,
    fontSize: 14,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.8,
  },
});
