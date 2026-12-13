import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  TaxisColors,
  TaxisRadii,
  TaxisSpacing,
  getRoleColors,
} from '@/constants/taxis-theme';
import { useInvitePreview } from '@/hooks/use-invite-preview';
import { API_BASE_URL } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { OrgRole } from '@/lib/types';
import { ErrorBanner, NoticeBanner, Pill } from './ui/taxis-ui';

type AuthMode = 'signin' | 'register';

const DEMO_PASSWORD = 'Password123!';

const DEMO_ACCOUNTS: {
  label: string;
  role: OrgRole;
  email: string;
  note: string;
}[] = [
  { label: 'Pastor', role: 'PASTOR', email: 'pastor@stmark.com', note: 'القسيس' },
  { label: 'Ops Team', role: 'OPERATIONS', email: 'ops@stmark.com', note: 'Operation Team' },
  { label: 'Waleed', role: 'LEADER', email: 'waleed@stmark.com', note: 'ثانوي وجامعة' },
  { label: 'Danny', role: 'LEADER', email: 'danny@stmark.com', note: 'إعدادي' },
  { label: 'Baher', role: 'LEADER', email: 'baher@stmark.com', note: 'مدارس الأحد' },
  { label: 'Mina', role: 'MEMBER', email: 'member@stmark.com', note: 'عائلة فهمي' },
];

export function AuthScreen() {
  const insets = useSafeAreaInsets();
  const { login, register, sessionNotice, clearSessionNotice } = useAuth();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  const {
    preview: invitePreview,
    error: inviteLookupError,
    loading: inviteLoading,
  } = useInvitePreview(inviteCode, mode === 'register');

  const [submitting, setSubmitting] = useState(false);
  const [activeDemoEmail, setActiveDemoEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function switchMode(next: AuthMode) {
    setMode(next);
    setError(null);
  }

  async function handleSignIn() {
    setError(null);
    clearSessionNotice();
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoSignIn(demoEmail: string) {
    setError(null);
    clearSessionNotice();
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setActiveDemoEmail(demoEmail);
    setSubmitting(true);
    try {
      await login(demoEmail, DEMO_PASSWORD);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setSubmitting(false);
      setActiveDemoEmail(null);
    }
  }

  async function handleRegister() {
    setError(null);
    clearSessionNotice();
    if (!firstName.trim() || !lastName.trim()) {
      setError('Please enter your first and last name.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        firstName,
        lastName,
        email,
        password,
        inviteCode: inviteCode.trim() || undefined,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 20) + 16,
            paddingBottom: Math.max(insets.bottom, 24) + 16,
          },
        ]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.container}>
          <View style={styles.heroBanner}>
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>T</Text>
            </View>
            <View style={styles.heroTextWrap}>
              <Text style={styles.heroTitle}>Taxis</Text>
              <Text style={styles.heroSubtitle}>
                Church ministries, events, and community updates
              </Text>
            </View>
          </View>

          {sessionNotice ? (
            <NoticeBanner
              message={sessionNotice}
              tone="warning"
              onDismiss={clearSessionNotice}
            />
          ) : null}

          <View style={styles.card}>
            <View style={styles.modeSwitch}>
              <Pressable
                onPress={() => switchMode('signin')}
                style={[
                  styles.modeTab,
                  mode === 'signin' && styles.modeTabActive,
                ]}>
                <Text
                  style={[
                    styles.modeTabText,
                    mode === 'signin' && styles.modeTabTextActive,
                  ]}>
                  Sign In
                </Text>
              </Pressable>
              <Pressable
                onPress={() => switchMode('register')}
                style={[
                  styles.modeTab,
                  mode === 'register' && styles.modeTabActive,
                ]}>
                <Text
                  style={[
                    styles.modeTabText,
                    mode === 'register' && styles.modeTabTextActive,
                  ]}>
                  Create Account
                </Text>
              </Pressable>
            </View>

            {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

            {mode === 'register' ? (
              <View style={styles.nameRow}>
                <View style={[styles.field, styles.halfField]}>
                  <Text style={styles.label}>First Name</Text>
                  <TextInput
                    style={styles.input}
                    value={firstName}
                    onChangeText={setFirstName}
                    placeholder="Mina"
                    placeholderTextColor={TaxisColors.inkMuted}
                    autoCapitalize="words"
                    textContentType="givenName"
                    editable={!submitting}
                  />
                </View>
                <View style={[styles.field, styles.halfField]}>
                  <Text style={styles.label}>Last Name</Text>
                  <TextInput
                    style={styles.input}
                    value={lastName}
                    onChangeText={setLastName}
                    placeholder="Salib"
                    placeholderTextColor={TaxisColors.inkMuted}
                    autoCapitalize="words"
                    textContentType="familyName"
                    editable={!submitting}
                  />
                </View>
              </View>
            ) : null}

            <View style={styles.field}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@church.org"
                placeholderTextColor={TaxisColors.inkMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="emailAddress"
                editable={!submitting}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter password'}
                placeholderTextColor={TaxisColors.inkMuted}
                secureTextEntry
                textContentType={mode === 'register' ? 'newPassword' : 'password'}
                editable={!submitting}
                onSubmitEditing={mode === 'signin' ? handleSignIn : handleRegister}
              />
            </View>

            {mode === 'register' ? (
              <View style={styles.field}>
                <Text style={styles.label}>Invite Code (Optional)</Text>
                <TextInput
                  style={styles.input}
                  value={inviteCode}
                  onChangeText={(text) => setInviteCode(text.toUpperCase())}
                  placeholder="e.g. STMARK26"
                  placeholderTextColor={TaxisColors.inkMuted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  editable={!submitting}
                />
                {inviteLoading ? (
                  <View style={styles.inviteStatusRow}>
                    <ActivityIndicator size="small" color={TaxisColors.brand} />
                    <Text style={styles.inviteStatusText}>Checking invite code...</Text>
                  </View>
                ) : null}
                {invitePreview ? (
                  <View style={styles.invitePreviewBox}>
                    <View style={styles.invitePreviewHeader}>
                      <Text style={styles.invitePreviewOrg}>
                        {invitePreview.organization.name}
                      </Text>
                      <Pill
                        label={getRoleColors(invitePreview.role).label}
                        tone="success"
                      />
                    </View>
                    <Text style={styles.invitePreviewSub}>
                      Valid invite • You will join automatically on sign up
                    </Text>
                  </View>
                ) : null}
                {inviteLookupError && inviteCode.trim().length >= 3 ? (
                  <Text style={styles.inviteErrorText}>{inviteLookupError}</Text>
                ) : null}
              </View>
            ) : null}

            <Pressable
              onPress={mode === 'signin' ? handleSignIn : handleRegister}
              disabled={submitting}
              style={({ pressed }) => [
                styles.primaryButton,
                submitting && styles.buttonDisabled,
                pressed && !submitting && styles.pressed,
              ]}>
              {submitting && !activeDemoEmail ? (
                <ActivityIndicator color={TaxisColors.inkInverse} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {mode === 'signin' ? 'Sign In' : 'Create Account'}
                </Text>
              )}
            </Pressable>
          </View>

          {mode === 'signin' ? (
            <View style={styles.demoCard}>
              <Text style={styles.demoTitle}>Quick Sign In (Demo Accounts)</Text>
              <Text style={styles.demoSubtitle}>
                Tap any account to sign in immediately with password {DEMO_PASSWORD}
              </Text>
              <View style={styles.demoGrid}>
                {DEMO_ACCOUNTS.map((account) => {
                  const palette = getRoleColors(account.role);
                  const isBusy = activeDemoEmail === account.email;
                  return (
                    <Pressable
                      key={account.email}
                      disabled={submitting}
                      onPress={() => void handleDemoSignIn(account.email)}
                      style={({ pressed }) => [
                        styles.demoButton,
                        { backgroundColor: palette.bg, borderColor: `${palette.fg}33` },
                        submitting && styles.buttonDisabled,
                        pressed && !submitting && styles.pressed,
                      ]}>
                      {isBusy ? (
                        <ActivityIndicator size="small" color={palette.fg} />
                      ) : (
                        <>
                          <Text style={[styles.demoButtonLabel, { color: palette.fg }]}>
                            {account.label}
                          </Text>
                          <Text style={styles.demoButtonNote}>{account.note}</Text>
                        </>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <Text style={styles.footerApi}>API: {API_BASE_URL}</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: TaxisColors.page,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: TaxisSpacing.md,
    flexGrow: 1,
    justifyContent: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: TaxisSpacing.md,
  },
  heroBanner: {
    backgroundColor: TaxisColors.hero,
    borderRadius: TaxisRadii.panel,
    padding: TaxisSpacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: TaxisSpacing.md,
  },
  brandMark: {
    width: 48,
    height: 48,
    borderRadius: TaxisRadii.card,
    backgroundColor: TaxisColors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkText: {
    color: TaxisColors.inkInverse,
    fontSize: 24,
    fontWeight: '800',
  },
  heroTextWrap: {
    flex: 1,
    gap: 2,
  },
  heroTitle: {
    color: TaxisColors.inkInverse,
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  heroSubtitle: {
    color: '#CBD5E1',
    fontSize: 13,
    lineHeight: 18,
  },
  card: {
    backgroundColor: TaxisColors.surface,
    borderWidth: 1,
    borderColor: TaxisColors.line,
    borderRadius: TaxisRadii.panel,
    padding: TaxisSpacing.lg,
    gap: TaxisSpacing.md,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: TaxisColors.subtle,
    borderRadius: TaxisRadii.control,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minHeight: 40,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTabActive: {
    backgroundColor: TaxisColors.surface,
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  modeTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: TaxisColors.inkMuted,
  },
  modeTabTextActive: {
    color: TaxisColors.ink,
  },
  nameRow: {
    flexDirection: 'row',
    gap: TaxisSpacing.sm,
  },
  halfField: {
    flex: 1,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: TaxisColors.inkSecondary,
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
  inviteStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  inviteStatusText: {
    fontSize: 13,
    color: TaxisColors.inkMuted,
  },
  invitePreviewBox: {
    backgroundColor: TaxisColors.successSoft,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: TaxisRadii.control,
    padding: 12,
    gap: 4,
    marginTop: 4,
  },
  invitePreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  invitePreviewOrg: {
    fontSize: 14,
    fontWeight: '700',
    color: TaxisColors.success,
    flex: 1,
  },
  invitePreviewSub: {
    fontSize: 12,
    color: TaxisColors.success,
  },
  inviteErrorText: {
    fontSize: 13,
    color: TaxisColors.warning,
    marginTop: 2,
  },
  primaryButton: {
    backgroundColor: TaxisColors.brand,
    borderRadius: TaxisRadii.control,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryButtonText: {
    color: TaxisColors.inkInverse,
    fontSize: 15,
    fontWeight: '600',
  },
  demoCard: {
    backgroundColor: TaxisColors.surface,
    borderWidth: 1,
    borderColor: TaxisColors.line,
    borderRadius: TaxisRadii.panel,
    padding: TaxisSpacing.md,
    gap: 10,
  },
  demoTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: TaxisColors.ink,
  },
  demoSubtitle: {
    fontSize: 12,
    color: TaxisColors.inkMuted,
    lineHeight: 17,
  },
  demoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: TaxisSpacing.sm,
  },
  demoButton: {
    borderWidth: 1,
    borderRadius: TaxisRadii.control,
    paddingVertical: 10,
    paddingHorizontal: 12,
    minWidth: '30%',
    flexGrow: 1,
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },
  demoButtonLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  demoButtonNote: {
    fontSize: 11,
    color: TaxisColors.inkMuted,
    marginTop: 2,
  },
  footerApi: {
    fontSize: 12,
    color: TaxisColors.inkMuted,
    textAlign: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.82,
  },
});
