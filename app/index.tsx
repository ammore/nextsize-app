import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useAuth } from '../lib/AuthContext';

export default function Index() {
  const { invite } = useLocalSearchParams<{ invite?: string }>();
  const { session, household, loading } = useAuth();

  useEffect(() => {
    if (loading) return;

    // Persist invite token so it survives the redirect to sign-in
    if (invite && Platform.OS === 'web') {
      sessionStorage.setItem('pendingInvite', invite as string);
    }

    if (!session) {
      router.replace('/(auth)/sign-in');
    } else if (!household) {
      router.replace('/onboarding');
    } else {
      router.replace('/(tabs)/gaps');
    }
  }, [loading, session, household, invite]);

  return null;
}
