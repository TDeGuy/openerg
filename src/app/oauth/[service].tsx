import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { finishSignIn, retryFailed, signInWaiting } from '@/integrations/upload';
import { getWorkout } from '@/storage/db';
import { dialog } from '@/ui/dialog';
import { Screen, Text } from '@/ui/kit';
import { spacing, useTheme } from '@/ui/theme';

/** Where Strava and Concept2 send people back to (openerg://oauth/<service>). Finishes the sign-in, then leaves. */
export default function OAuthReturn() {
  const t = useTheme();
  const { service, code, state, error } = useLocalSearchParams<{ service: string; code?: string; state?: string; error?: string }>();
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    // The Uploads screen may still be waiting for this same result; then it reports it, not us.
    const reportedThere = signInWaiting();
    const leave = () => {
      if (router.canGoBack()) return router.back();
      // The app was restarted by the link: put Home underneath so Back works.
      router.replace('/');
      router.push('/settings/services');
    };
    if (service !== 'strava' && service !== 'concept2') return leave();
    finishSignIn(service, { code, state, error })
      .then(() => {
        if (!reportedThere) retryFailed(getWorkout).catch(() => {});
      })
      .catch((e) => {
        if (!reportedThere) dialog('Could not finish signing in', e instanceof Error ? e.message : String(e));
      })
      .finally(leave);
  }, [service, code, state, error]);
  return (
    <Screen scroll={false}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
        <ActivityIndicator color={t.accent} />
        <Text tone="dim">Finishing sign-in</Text>
      </View>
    </Screen>
  );
}
