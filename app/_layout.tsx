import { useEffect } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import { AuthProvider, useAuth } from '../lib/AuthContext';

function RootLayoutNav() {
  const { session, household, loading } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = segments[0] === 'onboarding';

    if (!session) {
      // Not signed in — go to sign in
      if (!inAuthGroup) router.replace('/(auth)/sign-in');
    } else if (!household) {
      // Signed in but no household — go to onboarding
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
