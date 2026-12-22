import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname } from 'expo-router';
import { useFonts } from 'expo-font';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { retryFailed } from '@/integrations/upload';
import { useSession } from '@/session';
import { getWorkout } from '@/storage/db';
import { useSettings } from '@/storage/settings';
import { dialog, DialogHost } from '@/ui/dialog';
import { FONT_FILES } from '@/ui/fonts';
import { font, useTheme } from '@/ui/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Opens /live once whenever a workout arms (rowing started, or a piece was set on the PM). */
function LiveWatcher() {
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;
  useEffect(
    () =>
      useSession.subscribe((s, prev) => {
        const wasArmed = prev.phase !== 'idle' && prev.phase !== 'finished';
        const armed = s.phase !== 'idle' && s.phase !== 'finished';
        if (armed && !wasArmed && pathRef.current !== '/live') router.push('/live');
      }),
    [],
  );
  return null;
}

export default function RootLayout() {
  const settingsLoaded = useSettings((s) => s.loaded);
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  // A font that will not load must not lock anyone out: the system font takes over.
  const loaded = settingsLoaded && (fontsLoaded || !!fontError);
  const load = useSettings((s) => s.load);
  const healthAccepted = useSettings((s) => s.settings.healthNoticeAccepted);
  const t = useTheme();

  useEffect(() => {
    if (!loaded || healthAccepted) return;
    dialog(
      'Training information only',
      'OpenErg shows heart rate, pace and training zones. It is not medical advice and does not diagnose or treat any condition. Ask a doctor before you start or change hard training, or if you have a heart or other health condition. Stop and get help if you feel dizzy, faint or have chest pain.',
      [{ text: 'I understand', onPress: () => useSettings.getState().update({ healthNoticeAccepted: true }) }],
    );
  }, [loaded, healthAccepted]);

  useEffect(() => {
    // Portrait everywhere; the live screen switches to landscape itself. Unsupported on web.
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    void load();
  }, [load]);
  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => {});
  }, [loaded]);

  // Workouts finished without signal go up the next time the app opens.
  useEffect(() => {
    if (loaded) retryFailed(getWorkout).catch(() => {});
  }, [loaded]);

  if (!loaded) return null;

  // Navigators paint this behind screens mid-transition; the default light backdrop shows as a flash.
  const base = t.dark ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: t.bg, card: t.surface, text: t.text, border: t.border, primary: t.accent } };

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: t.bg }}>
      <ThemeProvider value={navTheme}>
      <SafeAreaProvider>
        <StatusBar style={t.dark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: t.bg },
            headerTintColor: t.text,
            headerTitleStyle: { fontFamily: font.bold, fontSize: font.size.lg },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: t.bg },
            headerBackButtonDisplayMode: 'minimal',
          }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          {/* Singular: the watcher and the start flow may both push /live for the same workout. */}
          <Stack.Screen name="live" dangerouslySingular options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="connect" options={{ title: 'Connect', presentation: 'modal' }} />
        </Stack>
        <LiveWatcher />
        <DialogHost />
      </SafeAreaProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
