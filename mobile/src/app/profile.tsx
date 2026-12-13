import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  ErrorBanner,
  NoticeBanner,
  Pill,
  RoleBadge,
  ScreenHeader,
  confirmAction,
  useTabContentBottomPadding,
} from '@/components/ui/taxis-ui';
import {
  TaxisColors,
  TaxisLayout,
  TaxisRadii,
  TaxisSpacing,
  getRoleColors,
} from '@/constants/taxis-theme';
import { useInvitePreview } from '@/hooks/use-invite-preview';
import { API_BASE_URL, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatOrgType, getInitials } from '@/lib/format';

export default function ProfileScreen() {
  const {
    user,
    memberships,
    activeSlug,
    activeMembership,
    setActiveSlug,
    refreshMe,
    logout,
  } = useAuth();
  const bottomPadding = useTabContentBottomPadding();

  const [inviteCode, setInviteCode] = useState('');
  const {
    preview: invitePreview,
    error: inviteLookupError,
    loading: inviteLoading,
  } = useInvitePreview(inviteCode);

  const [joining, setJoining] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleRefresh() {
    setRefreshing(true);
    setError(null);
    try {
      await refreshMe();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to refresh profile.');
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSwitchOrg(slug: string, name: string) {
    if (slug === activeSlug) return;
    setError(null);
    await setActiveSlug(slug);
    setNotice(`Switched active organization to ${name}.`);
  }

  async function handleJoinOrg() {
    const trimmed = inviteCode.trim();
    if (!trimmed) {
      setError('Enter an invite code to join another organization.');
      return;
    }

    setJoining(true);
    setError(null);
    setNotice(null);
    try {
      const joined = await api.acceptInvite(trimmed);
      await refreshMe(joined.organization.slug);
      setInviteCode('');
      setNotice(`Joined ${joined.organization.name} and switched active organization.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not accept invite code.');
    } finally {
      setJoining(false);
    }
  }

  function handleSignOutPress() {
    confirmAction(
      'Sign out of Taxis?',
      'You will need to sign in again to access your organizations.',
      'Sign Out',
      () => {
        void logout();
      }
    );
  }

  const fullName = user ? `${user.firstName} ${user.lastName}` : '';
  const initials = user ? getInitials(user.firstName, user.lastName) : '?';

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Profile"
        subtitle="Account details, organizations, and settings"
        orgName={activeMembership?.organization.name}
        role={activeMembership?.role}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: bottomPadding },
          ]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void handleRefresh()}
              tintColor={TaxisColors.brand}
              colors={[TaxisColors.brand]}
            />
          }>
          {error ? (
            <ErrorBanner
              message={error}
              onRetry={() => void handleRefresh()}
              onDismiss={() => setError(null)}
            />
          ) : null}

          {notice ? (
            <NoticeBanner
              message={notice}
              tone="success"
              onDismiss={() => setNotice(null)}
            />
          ) : null}

          <View style={styles.userCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <View style={styles.userInfo}>
              <Text style={styles.userName}>{fullName}</Text>
              <Text style={styles.userEmail}>{user?.email}</Text>
              {activeMembership ? (
                <View style={styles.activeTagRow}>
                  <RoleBadge role={activeMembership.role} />
                  <Text style={styles.activeOrgText} numberOfLines={1}>
                    {activeMembership.organization.name}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Switch Organization</Text>
              <Text style={styles.sectionSubtitle}>
                Tap an organization to switch all tabs to its ministries, events, and updates.
              </Text>
            </View>

            <View style={styles.orgList}>
              {memberships.map((membership) => {
                const isSelected = membership.organization.slug === activeSlug;
                return (
                  <Pressable
                    key={membership.organization.id}
                    onPress={() =>
                      void handleSwitchOrg(
                        membership.organization.slug,
                        membership.organization.name
                      )
                    }
                    style={({ pressed }) => [
                      styles.orgRow,
                      isSelected && styles.orgRowActive,
                      pressed && styles.pressed,
                    ]}>
                    <View style={styles.orgRowMain}>
                      <View style={styles.orgNameRow}>
                        <Text style={styles.orgRowName}>
                          {membership.organization.name}
                        </Text>
                        {isSelected ? <Pill label="Active" tone="brand" /> : null}
                      </View>
                      <Text style={styles.orgRowMeta}>
                        {formatOrgType(membership.organization.type)} • /
                        {membership.organization.slug}
                      </Text>
                    </View>
                    <RoleBadge role={membership.role} />
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Join Another Organization</Text>
              <Text style={styles.sectionSubtitle}>
                Have an invite code from another parish or ministry? Enter it below.
              </Text>
            </View>

            <View style={styles.field}>
              <TextInput
                style={styles.input}
                value={inviteCode}
                onChangeText={(text) => setInviteCode(text.toUpperCase())}
                placeholder="Enter invite code (e.g. STMARK26)"
                placeholderTextColor={TaxisColors.inkMuted}
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!joining}
                onSubmitEditing={handleJoinOrg}
              />

              {inviteLoading ? (
                <View style={styles.statusRow}>
                  <ActivityIndicator size="small" color={TaxisColors.brand} />
                  <Text style={styles.statusText}>Checking invite code...</Text>
                </View>
              ) : null}

              {invitePreview ? (
                <View style={styles.previewBox}>
                  <View style={styles.previewTop}>
                    <Text style={styles.previewOrg}>
                      {invitePreview.organization.name}
                    </Text>
                    <Pill
                      label={getRoleColors(invitePreview.role).label}
                      tone="success"
                    />
                  </View>
                  <Text style={styles.previewSub}>
                    Valid invite • Tap Join to add this organization
                  </Text>
                </View>
              ) : null}

              {inviteLookupError && inviteCode.trim().length >= 3 ? (
                <Text style={styles.lookupError}>{inviteLookupError}</Text>
              ) : null}
            </View>

            <Pressable
              disabled={joining || !inviteCode.trim()}
              onPress={() => void handleJoinOrg()}
              style={({ pressed }) => [
                styles.primaryButton,
                (joining || !inviteCode.trim()) && styles.disabled,
                pressed && !joining && styles.pressed,
              ]}>
              {joining ? (
                <ActivityIndicator color={TaxisColors.inkInverse} />
              ) : (
                <Text style={styles.primaryButtonText}>Join Organization</Text>
              )}
            </Pressable>
          </View>

          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>Connected API Server</Text>
            <Text style={styles.infoValue} selectable>
              {API_BASE_URL}
            </Text>
            <Text style={styles.infoHint}>
              Configure EXPO_PUBLIC_API_URL in mobile/.env when testing on a physical phone.
            </Text>
          </View>

          <Pressable
            onPress={handleSignOutPress}
            style={({ pressed }) => [styles.signOutButton, pressed && styles.pressed]}>
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: TaxisColors.page,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: TaxisSpacing.md,
    width: '100%',
    maxWidth: TaxisLayout.maxContentWidth,
    alignSelf: 'center',
    gap: TaxisSpacing.md,
  },
  userCard: {
    backgroundColor: TaxisColors.surface,
    borderWidth: 1,
    borderColor: TaxisColors.line,
    borderRadius: TaxisRadii.panel,
    padding: TaxisSpacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: TaxisSpacing.md,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: TaxisRadii.full,
    backgroundColor: TaxisColors.brandSoft,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 22,
    fontWeight: '800',
    color: TaxisColors.brandInk,
  },
  userInfo: {
    flex: 1,
    gap: 3,
  },
  userName: {
    fontSize: 19,
    fontWeight: '700',
    color: TaxisColors.ink,
  },
  userEmail: {
    fontSize: 14,
    color: TaxisColors.inkMuted,
  },
  activeTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  activeOrgText: {
    fontSize: 13,
    fontWeight: '600',
    color: TaxisColors.inkSecondary,
    flexShrink: 1,
  },
  sectionCard: {
    backgroundColor: TaxisColors.surface,
    borderWidth: 1,
    borderColor: TaxisColors.line,
    borderRadius: TaxisRadii.panel,
    padding: TaxisSpacing.md,
    gap: 12,
  },
  sectionHeader: {
    gap: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: TaxisColors.ink,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: TaxisColors.inkMuted,
    lineHeight: 18,
  },
  orgList: {
    gap: TaxisSpacing.sm,
  },
  orgRow: {
    borderWidth: 1,
    borderColor: TaxisColors.line,
    backgroundColor: TaxisColors.page,
    borderRadius: TaxisRadii.card,
    padding: 12,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  orgRowActive: {
    borderColor: TaxisColors.brand,
    backgroundColor: '#F5F7FF',
  },
  orgRowMain: {
    flex: 1,
    gap: 3,
  },
  orgNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  orgRowName: {
    fontSize: 15,
    fontWeight: '700',
    color: TaxisColors.ink,
  },
  orgRowMeta: {
    fontSize: 12,
    color: TaxisColors.inkMuted,
  },
  field: {
    gap: 6,
  },
  input: {
    backgroundColor: TaxisColors.page,
    borderWidth: 1,
    borderColor: TaxisColors.line,
    borderRadius: TaxisRadii.control,
    paddingHorizontal: 12,
    minHeight: 46,
    fontSize: 15,
    color: TaxisColors.ink,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  statusText: {
    fontSize: 13,
    color: TaxisColors.inkMuted,
  },
  previewBox: {
    backgroundColor: TaxisColors.successSoft,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: TaxisRadii.control,
    padding: 12,
    gap: 4,
    marginTop: 2,
  },
  previewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewOrg: {
    fontSize: 14,
    fontWeight: '700',
    color: TaxisColors.success,
    flex: 1,
  },
  previewSub: {
    fontSize: 12,
    color: TaxisColors.success,
  },
  lookupError: {
    fontSize: 13,
    color: TaxisColors.warning,
  },
  primaryButton: {
    backgroundColor: TaxisColors.brand,
    borderRadius: TaxisRadii.control,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: TaxisColors.inkInverse,
    fontSize: 14,
    fontWeight: '600',
  },
  infoCard: {
    backgroundColor: TaxisColors.subtle,
    borderWidth: 1,
    borderColor: TaxisColors.line,
    borderRadius: TaxisRadii.card,
    padding: TaxisSpacing.md,
    gap: 4,
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: TaxisColors.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: TaxisColors.ink,
  },
  infoHint: {
    fontSize: 12,
    color: TaxisColors.inkMuted,
    lineHeight: 17,
    marginTop: 2,
  },
  signOutButton: {
    backgroundColor: TaxisColors.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: TaxisRadii.control,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutText: {
    color: TaxisColors.danger,
    fontSize: 15,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.8,
  },
});
