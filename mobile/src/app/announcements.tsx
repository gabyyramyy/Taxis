import { useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  EmptyState,
  ErrorBanner,
  LoadingState,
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
import { formatRelativeDate } from '@/lib/format';
import type { AnnouncementItem } from '@/lib/types';

export default function AnnouncementsScreen() {
  const { activeSlug, activeMembership } = useAuth();
  const bottomPadding = useTabContentBottomPadding();

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        const list = await api.getAnnouncements(activeSlug);
        setAnnouncements(list);
        loadedSlugRef.current = activeSlug;
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load updates.');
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

  const renderItem = ({ item }: { item: AnnouncementItem }) => {
    const authorName = item.author
      ? `${item.author.firstName} ${item.author.lastName}`
      : 'Ministry Team';

    return (
      <View style={styles.card}>
        <View style={styles.topRow}>
          <Pill
            label={item.group ? item.group.name : 'Organization-wide'}
            tone={item.group ? 'brand' : 'neutral'}
          />
          <Text style={styles.dateText}>{formatRelativeDate(item.publishedAt)}</Text>
        </View>

        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.body}>{item.body}</Text>

        <View style={styles.footer}>
          <Text style={styles.authorText}>Posted by {authorName}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Updates"
        subtitle="Announcements from your church and ministry groups"
        orgName={activeMembership?.organization.name}
        role={activeMembership?.role}
      />

      {loading ? (
        <LoadingState label="Loading updates..." />
      ) : (
        <FlatList
          data={announcements}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ListHeaderComponent={
            error ? (
              <View style={styles.headerError}>
                <ErrorBanner message={error} onRetry={() => void fetchData('initial')} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            !error ? (
              <EmptyState
                title="No announcements yet"
                description="Organization-wide and approved ministry updates will appear here."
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
  headerError: {
    marginBottom: 8,
  },
  card: {
    backgroundColor: TaxisColors.surface,
    borderWidth: 1,
    borderColor: TaxisColors.line,
    borderRadius: TaxisRadii.card,
    padding: TaxisSpacing.md,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: TaxisSpacing.sm,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '500',
    color: TaxisColors.inkMuted,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: TaxisColors.ink,
    lineHeight: 23,
  },
  body: {
    fontSize: 14,
    color: TaxisColors.inkSecondary,
    lineHeight: 21,
  },
  footer: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: TaxisColors.lineSubtle,
  },
  authorText: {
    fontSize: 12,
    fontWeight: '600',
    color: TaxisColors.inkMuted,
  },
});
