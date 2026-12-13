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
import { formatEventDateParts, formatEventTimeRange } from '@/lib/format';
import type { EventItem, HouseholdItem } from '@/lib/types';

export default function EventsScreen() {
  const { activeSlug, activeMembership, user } = useAuth();
  const bottomPadding = useTabContentBottomPadding();

  const [events, setEvents] = useState<EventItem[]>([]);
  const [myHousehold, setMyHousehold] = useState<HouseholdItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadedSlugRef = useRef<string | null>(null);

  const fetchData = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
      if (!activeSlug || !user) return;

      if (mode === 'initial') {
        setLoading(true);
      } else if (mode === 'refresh') {
        setRefreshing(true);
      }
      setError(null);

      try {
        const [eventList, households] = await Promise.all([
          api.getUpcomingEvents(activeSlug),
          api.getHouseholds(activeSlug).catch(() => [] as HouseholdItem[]),
        ]);
        setEvents(eventList);
        const mine =
          households.find((h) => h.members.some((m) => m.userId === user.id)) ?? null;
        setMyHousehold(mine);
        loadedSlugRef.current = activeSlug;
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load upcoming events.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeSlug, user]
  );

  useFocusEffect(
    useCallback(() => {
      if (!activeSlug) return;
      const isOrgSwitch = loadedSlugRef.current !== activeSlug;
      void fetchData(isOrgSwitch ? 'initial' : 'silent');
    }, [activeSlug, fetchData])
  );

  async function handleSelfToggle(event: EventItem) {
    if (!activeSlug || !user) return;
    const key = `self:${event.id}`;
    setBusyKey(key);
    setError(null);
    setNotice(null);

    try {
      if (event.myCheckedInAt) {
        await api.undoCheckin(activeSlug, event.id, user.id);
        setNotice(`Removed your check-in for "${event.title}".`);
      } else {
        await api.checkinSelf(activeSlug, event.id);
        setNotice(`Checked in to "${event.title}".`);
      }
      await fetchData('silent');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Check-in update failed.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleFamilyCheckin(event: EventItem) {
    if (!activeSlug || !myHousehold) return;
    const key = `family:${event.id}`;
    setBusyKey(key);
    setError(null);
    setNotice(null);

    try {
      const res = await api.checkinHousehold(activeSlug, event.id, myHousehold.id);
      const newlyChecked = res.checkedIn.length;
      const alreadyChecked = res.alreadyCheckedIn.length;

      if (newlyChecked > 0 && alreadyChecked > 0) {
        setNotice(
          `Checked in ${newlyChecked} ${newlyChecked === 1 ? 'member' : 'members'} of ${myHousehold.name} (${alreadyChecked} already checked in).`
        );
      } else if (newlyChecked > 0) {
        setNotice(
          `Checked in ${newlyChecked} ${newlyChecked === 1 ? 'member' : 'members'} of ${myHousehold.name} to "${event.title}".`
        );
      } else {
        setNotice(`Everyone in ${myHousehold.name} is already checked in to "${event.title}".`);
      }
      await fetchData('silent');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not check in your household.');
    } finally {
      setBusyKey(null);
    }
  }

  const renderHeader = () => (
    <View style={styles.listHeader}>
      {error ? (
        <ErrorBanner message={error} onRetry={() => void fetchData('initial')} />
      ) : null}
      {notice ? (
        <NoticeBanner message={notice} tone="success" onDismiss={() => setNotice(null)} />
      ) : null}
      {myHousehold ? (
        <View style={styles.householdStrip}>
          <Text style={styles.householdStripLabel}>
            Household linked: <Text style={styles.householdStripName}>{myHousehold.name}</Text> (
            {myHousehold.members.length}{' '}
            {myHousehold.members.length === 1 ? 'member' : 'members'})
          </Text>
        </View>
      ) : null}
    </View>
  );

  const renderEvent = ({ item }: { item: EventItem }) => {
    const dateParts = formatEventDateParts(item.startsAt);
    const isCheckedIn = Boolean(item.myCheckedInAt);
    const selfBusy = busyKey === `self:${item.id}`;
    const familyBusy = busyKey === `family:${item.id}`;
    const anyBusy = selfBusy || familyBusy;

    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.dateBox}>
            <Text style={styles.dateMonth}>{dateParts.month}</Text>
            <Text style={styles.dateDay}>{dateParts.day}</Text>
          </View>

          <View style={styles.cardTopInfo}>
            <View style={styles.badgeRow}>
              <Pill
                label={item.group ? item.group.name : 'Organization-wide'}
                tone={item.group ? 'brand' : 'neutral'}
              />
              <Pill
                label={`${item.attendanceCount} attending`}
                tone={isCheckedIn ? 'success' : 'neutral'}
              />
            </View>
            <Text style={styles.eventTitle}>{item.title}</Text>
            <Text style={styles.eventMeta}>
              {formatEventTimeRange(item.startsAt, item.endsAt)}
            </Text>
            {item.location ? (
              <Text style={styles.eventLocation}>📍 {item.location}</Text>
            ) : null}
          </View>
        </View>

        {item.description ? (
          <Text style={styles.eventDesc}>{item.description}</Text>
        ) : null}

        <View style={styles.actionsColumn}>
          <Pressable
            disabled={anyBusy}
            onPress={() => void handleSelfToggle(item)}
            style={({ pressed }) => [
              isCheckedIn ? styles.checkedInButton : styles.checkinButton,
              anyBusy && styles.disabled,
              pressed && !anyBusy && styles.pressed,
            ]}>
            {selfBusy ? (
              <ActivityIndicator
                size="small"
                color={isCheckedIn ? TaxisColors.success : TaxisColors.inkInverse}
              />
            ) : (
              <Text
                style={
                  isCheckedIn ? styles.checkedInButtonText : styles.checkinButtonText
                }>
                {isCheckedIn ? 'Checked In ✓ (Undo)' : 'Check In'}
              </Text>
            )}
          </Pressable>

          {myHousehold ? (
            <Pressable
              disabled={anyBusy}
              onPress={() => void handleFamilyCheckin(item)}
              style={({ pressed }) => [
                styles.familyButton,
                anyBusy && styles.disabled,
                pressed && !anyBusy && styles.pressed,
              ]}>
              {familyBusy ? (
                <ActivityIndicator size="small" color={TaxisColors.brandInk} />
              ) : (
                <Text style={styles.familyButtonText}>
                  Check In My Family ({myHousehold.name})
                </Text>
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
        title="Events"
        subtitle="Upcoming gatherings and instant check-in"
        orgName={activeMembership?.organization.name}
        role={activeMembership?.role}
      />

      {loading ? (
        <LoadingState label="Loading upcoming events..." />
      ) : (
        <FlatList
          data={events}
          keyExtractor={(item) => item.id}
          renderItem={renderEvent}
          ListHeaderComponent={renderHeader}
          ListEmptyComponent={
            !error ? (
              <EmptyState
                title="No upcoming events"
                description="There are no upcoming events scheduled right now. Pull down to check again."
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
    gap: 10,
    marginBottom: 4,
  },
  householdStrip: {
    backgroundColor: TaxisColors.brandSoft,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: TaxisRadii.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  householdStripLabel: {
    fontSize: 13,
    color: TaxisColors.brandInk,
  },
  householdStripName: {
    fontWeight: '700',
  },
  card: {
    backgroundColor: TaxisColors.surface,
    borderWidth: 1,
    borderColor: TaxisColors.line,
    borderRadius: TaxisRadii.card,
    padding: TaxisSpacing.md,
    gap: 12,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  dateBox: {
    width: 56,
    paddingVertical: 8,
    borderRadius: TaxisRadii.control,
    backgroundColor: TaxisColors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateMonth: {
    fontSize: 11,
    fontWeight: '700',
    color: TaxisColors.brandInk,
    letterSpacing: 0.5,
  },
  dateDay: {
    fontSize: 22,
    fontWeight: '800',
    color: TaxisColors.ink,
    marginTop: 1,
  },
  cardTopInfo: {
    flex: 1,
    gap: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 2,
  },
  eventTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TaxisColors.ink,
  },
  eventMeta: {
    fontSize: 13,
    color: TaxisColors.inkSecondary,
    fontWeight: '500',
  },
  eventLocation: {
    fontSize: 13,
    color: TaxisColors.inkMuted,
  },
  eventDesc: {
    fontSize: 14,
    color: TaxisColors.inkSecondary,
    lineHeight: 20,
  },
  actionsColumn: {
    gap: TaxisSpacing.sm,
    marginTop: 2,
  },
  checkinButton: {
    backgroundColor: TaxisColors.brand,
    borderRadius: TaxisRadii.control,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  checkinButtonText: {
    color: TaxisColors.inkInverse,
    fontSize: 14,
    fontWeight: '600',
  },
  checkedInButton: {
    backgroundColor: TaxisColors.successSoft,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: TaxisRadii.control,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  checkedInButtonText: {
    color: TaxisColors.success,
    fontSize: 14,
    fontWeight: '700',
  },
  familyButton: {
    backgroundColor: TaxisColors.brandSoft,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: TaxisRadii.control,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  familyButtonText: {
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
