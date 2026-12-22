import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { finishSignIn, signInWaiting } from '@/integrations/upload';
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
    const leave = () => (router.canGoBack() ? router.back() : router.replace('/settings/services'));
    if (service !== 'strava' && service !== 'concept2') return leave();
    finishSignIn(service, { code, state, error })
      .catch((e) => {
        // The services screen is still waiting for the same result and shows it there.
        if (!signInWaiting()) dialog('Could not finish signing in', e instanceof Error ? e.message : String(e));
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
