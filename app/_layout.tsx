import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack, router, useSegments } from 'expo-router';
import * as Sentry from '@sentry/react-native';
import { AuthProvider, useAuth } from '../lib/AuthContext';
import { acceptInvite } from '../services/auth';

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  enabled: !__DEV__,
});

function RootLayoutNav() {
  const { session, household, loading, refreshHousehold } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = segments[0] === 'onboarding';

    if (!session) {
      // Not signed in — go to sign in
      if (!inAuthGroup) router.replace('/(auth)/sign-in');
    } else if (!household) {
      // Signed in but no household — check for pending invite first
      if (Platform.OS === 'web') {
        const pendingToken = sessionStorage.getItem('pendingInvite');
        if (pendingToken) {
          sessionStorage.removeItem('pendingInvite');
          acceptInvite(pendingToken, session.user.id)
            .then(() => refreshHousehold())
            .catch(() => {
              // Invalid/expired invite — fall through to onboarding
              if (!inOnboarding) router.replace('/onboarding');
            });
          return;
        }
      }
      if (!inOnboarding) router.replace('/onboarding');
    } else {
      // Signed in with household — go to app
      if (inAuthGroup || inOnboarding) router.replace('/(tabs)/gaps');
    }
  }, [session, household, loading]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="onboarding" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootLayoutNav />
    </AuthProvider>
  );
}
