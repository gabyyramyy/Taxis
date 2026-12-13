import { DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppTabs from '@/components/app-tabs';
import { AuthScreen } from '@/components/AuthScreen';
import { JoinOrgScreen } from '@/components/JoinOrgScreen';
import { TaxisColors } from '@/constants/taxis-theme';
import { AuthProvider, useAuth } from '@/lib/auth';

SplashScreen.preventAutoHideAsync().catch(() => {});

const TaxisNavigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: TaxisColors.brand,
    background: TaxisColors.page,
    card: TaxisColors.surface,
    text: TaxisColors.ink,
    border: TaxisColors.line,
    notification: TaxisColors.brand,
  },
};

function RootGate() {
  const { ready, token, user, memberships } = useAuth();

  if (!ready) {
    return (
      <View style={styles.bootScreen}>
        <View style={styles.bootBadge}>
          <Text style={styles.bootBadgeText}>T</Text>
        </View>
        <ActivityIndicator size="small" color={TaxisColors.brand} />
        <Text style={styles.bootText}>Restoring your session...</Text>
      </View>
    );
  }

  if (!token || !user) {
    return <AuthScreen />;
  }

  if (memberships.length === 0) {
    return <JoinOrgScreen />;
  }

  return <AppTabs />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider value={TaxisNavigationTheme}>
        <StatusBar style="dark" />
        <AuthProvider>
          <RootGate />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  bootScreen: {
    flex: 1,
    backgroundColor: TaxisColors.page,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  bootBadge: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: TaxisColors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bootBadgeText: {
    color: TaxisColors.inkInverse,
    fontSize: 28,
    fontWeight: '800',
  },
  bootText: {
    fontSize: 14,
    color: TaxisColors.inkMuted,
  },
});
