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
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ErrorBanner, Pill } from './ui/taxis-ui';

export function JoinOrgScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout, refreshMe } = useAuth();

  const [code, setCode] = useState('');
  const {
    preview,
    error: previewError,
    loading: previewLoading,
  } = useInvitePreview(code);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAccept() {
    const trimmed = code.trim();
    if (!trimmed) {
      setError('Enter an invite code from your church or ministry administrator.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const joined = await api.acceptInvite(trimmed);
      await refreshMe(joined.organization.slug);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not accept invite.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 24) + 16,
            paddingBottom: Math.max(insets.bottom, 24) + 16,
          },
        ]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.container}>
          <View style={styles.headerBlock}>
            <Text style={styles.kicker}>Welcome to Taxis</Text>
            <Text style={styles.title}>Join an Organization</Text>
            <Text style={styles.subtitle}>
              Signed in as {user?.firstName} {user?.lastName} ({user?.email}). Enter an
              invite code from your pastor or ministry leader to get started.
            </Text>
          </View>

          <View style={styles.card}>
            {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

            <View style={styles.field}>
              <Text style={styles.label}>Invite Code</Text>
              <TextInput
                style={styles.input}
                value={code}
                onChangeText={(text) => setCode(text.toUpperCase())}
                placeholder="e.g. STMARK26"
                placeholderTextColor={TaxisColors.inkMuted}
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!submitting}
                onSubmitEditing={handleAccept}
              />
              {previewLoading ? (
                <View style={styles.statusRow}>
                  <ActivityIndicator size="small" color={TaxisColors.brand} />
                  <Text style={styles.statusText}>Checking code...</Text>
                </View>
              ) : null}
              {preview ? (
                <View style={styles.previewBox}>
                  <View style={styles.previewHeader}>
                    <Text style={styles.previewOrg}>{preview.organization.name}</Text>
                    <Pill label={getRoleColors(preview.role).label} tone="success" />
                  </View>
                  <Text style={styles.previewHint}>
                    Ready to join as {getRoleColors(preview.role).label}
                  </Text>
                </View>
              ) : null}
              {previewError && code.trim().length >= 3 ? (
                <Text style={styles.previewError}>{previewError}</Text>
              ) : null}
            </View>

            <Pressable
              onPress={() => void handleAccept()}
              disabled={submitting}
              style={({ pressed }) => [
                styles.primaryButton,
                submitting && styles.disabled,
                pressed && !submitting && styles.pressed,
              ]}>
              {submitting ? (
                <ActivityIndicator color={TaxisColors.inkInverse} />
              ) : (
                <Text style={styles.primaryButtonText}>Join Organization</Text>
              )}
            </Pressable>

            <Pressable
              onPress={() => void logout()}
              disabled={submitting}
              style={({ pressed }) => [styles.signOutButton, pressed && styles.pressed]}>
              <Text style={styles.signOutText}>Sign Out</Text>
            </Pressable>
          </View>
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
  scrollContent: {
    paddingHorizontal: TaxisSpacing.md,
    flexGrow: 1,
    justifyContent: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: TaxisSpacing.lg,
  },
  headerBlock: {
    gap: 6,
  },
  kicker: {
    fontSize: 12,
    fontWeight: '700',
    color: TaxisColors.brandInk,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: TaxisColors.ink,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 14,
    color: TaxisColors.inkSecondary,
    lineHeight: 20,
  },
  card: {
    backgroundColor: TaxisColors.surface,
    borderWidth: 1,
    borderColor: TaxisColors.line,
    borderRadius: TaxisRadii.panel,
    padding: TaxisSpacing.lg,
    gap: TaxisSpacing.md,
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
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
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
    marginTop: 4,
  },
  previewHeader: {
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
  previewHint: {
    fontSize: 12,
    color: TaxisColors.success,
  },
  previewError: {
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
  },
  primaryButtonText: {
    color: TaxisColors.inkInverse,
    fontSize: 15,
    fontWeight: '600',
  },
  signOutButton: {
    backgroundColor: TaxisColors.subtle,
    borderRadius: TaxisRadii.control,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutText: {
    color: TaxisColors.inkSecondary,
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
