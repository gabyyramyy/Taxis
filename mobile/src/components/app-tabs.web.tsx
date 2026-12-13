import {
  TabList,
  TabListProps,
  Tabs,
  TabSlot,
  TabTrigger,
  TabTriggerSlotProps,
} from 'expo-router/ui';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  TaxisColors,
  TaxisLayout,
  TaxisRadii,
  TaxisSpacing,
} from '@/constants/taxis-theme';
import { useAuth } from '@/lib/auth';

export default function AppTabs() {
  return (
    <Tabs style={styles.tabsRoot}>
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="index" href="/" asChild>
            <TabButton>Ministries</TabButton>
          </TabTrigger>
          <TabTrigger name="events" href="/events" asChild>
            <TabButton>Events</TabButton>
          </TabTrigger>
          <TabTrigger name="announcements" href="/announcements" asChild>
            <TabButton>Updates</TabButton>
          </TabTrigger>
          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton>Profile</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
      <TabSlot style={styles.slot} />
    </Tabs>
  );
}

export function TabButton({
  children,
  isFocused,
  ref: _ref,
  ...props
}: TabTriggerSlotProps) {
  return (
    <Pressable
      {...props}
      style={({ pressed }) => [
        styles.tabButton,
        isFocused && styles.tabButtonActive,
        pressed && styles.pressed,
      ]}>
      <Text style={[styles.tabButtonText, isFocused && styles.tabButtonTextActive]}>
        {children}
      </Text>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  const { activeMembership } = useAuth();

  return (
    <View {...props} style={styles.navBar}>
      <View style={styles.navInner}>
        <View style={styles.brandGroup}>
          <View style={styles.brandBadge}>
            <Text style={styles.brandBadgeText}>T</Text>
          </View>
          <View>
            <Text style={styles.brandTitle}>Taxis</Text>
            {activeMembership ? (
              <Text style={styles.brandOrg} numberOfLines={1}>
                {activeMembership.organization.name}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.tabGroup}>{props.children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabsRoot: {
    flex: 1,
    backgroundColor: TaxisColors.page,
  },
  slot: {
    flex: 1,
  },
  navBar: {
    backgroundColor: TaxisColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: TaxisColors.line,
    paddingHorizontal: TaxisSpacing.md,
    paddingVertical: 10,
  },
  navInner: {
    width: '100%',
    maxWidth: TaxisLayout.maxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandBadge: {
    width: 32,
    height: 32,
    borderRadius: TaxisRadii.control,
    backgroundColor: TaxisColors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBadgeText: {
    color: TaxisColors.inkInverse,
    fontSize: 16,
    fontWeight: '800',
  },
  brandTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: TaxisColors.ink,
  },
  brandOrg: {
    fontSize: 12,
    color: TaxisColors.inkMuted,
    maxWidth: 180,
  },
  tabGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  tabButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: TaxisRadii.control,
    minHeight: 38,
    justifyContent: 'center',
  },
  tabButtonActive: {
    backgroundColor: TaxisColors.brandSoft,
  },
  tabButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: TaxisColors.inkSecondary,
  },
  tabButtonTextActive: {
    color: TaxisColors.brandInk,
  },
  pressed: {
    opacity: 0.75,
  },
});
