import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import { Field } from '@/components/analysis/ui';
import type { UploadMode, UploadService } from '@/core/types';
import { C2_HOST, C2_REDIRECT } from '@/integrations/concept2';
import { forgetService, useIntegrations } from '@/integrations/store';
import { STRAVA_CALLBACK_DOMAIN } from '@/integrations/strava';
import { connectC2Token, connectService, disconnectService, retryFailed, SERVICE_NAME } from '@/integrations/upload';
import { getWorkout } from '@/storage/db';
import { useSettings } from '@/storage/settings';
import { dialog } from '@/ui/dialog';
import { Button, Card, Screen, SectionTitle, Segmented, Text } from '@/ui/kit';
import { spacing, useTheme } from '@/ui/theme';

const MODES: { value: UploadMode; label: string }[] = [
  { value: 'always', label: 'Send it' },
  { value: 'ask', label: 'Ask me' },
  { value: 'never', label: 'Do nothing' },
];

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Steps({ steps }: { steps: string[] }) {
  return (
    <View style={{ gap: spacing.sm }}>
      {steps.map((s, i) => (
        <View key={s} style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Text weight="700" tone="accent" style={{ width: 18 }}>
            {i + 1}
          </Text>
          <Text tone="dim" selectable style={{ flex: 1 }}>
            {s}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Status line, what to do after a workout, and Disconnect. Shared by both services. */
function Connected({ service }: { service: UploadService }) {
  const t = useTheme();
  const modes = useSettings((s) => s.settings.uploads);
  const update = useSettings((s) => s.update);
  const [busy, setBusy] = useState(false);
  const disconnect = async () => {
    setBusy(true);
    await disconnectService(service);
    setBusy(false);
    const { alert, dismissAlert } = useIntegrations.getState();
    if (alert?.kind === 'disconnect-failed') {
      dialog('Disconnected on this phone', alert.message);
      dismissAlert();
    }
  };
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Ionicons name="checkmark-circle" size={22} color={t.good} />
        <Text weight="700" tone="good">
          Connected
        </Text>
      </View>
      <Text tone="dim">When you finish a workout</Text>
      <Segmented value={modes[service]} onChange={(v) => update({ uploads: { ...modes, [service]: v } })} options={MODES} />
      <Button title="Disconnect" variant="secondary" loading={busy} onPress={disconnect} />
    </>
  );
}

/** Runs a connect attempt, reports a failure in words, and sends anything that was waiting for a sign-in. */
function useConnect(service: UploadService) {
  const [busy, setBusy] = useState(false);
  const run = async (connect: () => Promise<void>) => {
    setBusy(true);
    try {
      await connect();
      retryFailed(getWorkout).catch(() => {});
    } catch (e) {
      dialog(`${SERVICE_NAME[service]} is not connected`, message(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function AppKeys({ service }: { service: UploadService }) {
  const auth = useIntegrations((s) => s[service]);
  const patch = useIntegrations((s) => s.patch);
  const { busy, run } = useConnect(service);
  const set = (p: Partial<typeof auth>) => patch({ [service]: { ...auth, ...p } });
  return (
    <>
      <Field label="Client ID" value={auth.clientId} onChangeText={(v) => set({ clientId: v.trim() })} autoCapitalize="none" autoCorrect={false} />
      <Field label="Client secret" value={auth.clientSecret} onChangeText={(v) => set({ clientSecret: v.trim() })} autoCapitalize="none" autoCorrect={false} secureTextEntry />
      <Button title={`Sign in to ${service === 'strava' ? 'Strava' : 'Concept2'}`} loading={busy} disabled={!auth.clientId || !auth.clientSecret} onPress={() => run(() => connectService(service))} />
    </>
  );
}

function Concept2() {
  const connected = useIntegrations((s) => !!s.concept2.tokens);
  const auth = useIntegrations((s) => s.concept2);
  const env = useIntegrations((s) => s.c2Env);
  const patch = useIntegrations((s) => s.patch);
  const [way, setWay] = useState<'token' | 'app'>(auth.clientId ? 'app' : 'token');
  const [token, setToken] = useState('');
  const { busy, run } = useConnect('concept2');
  const site = C2_HOST[env].replace('https://', '');

  const switchEnv = (v: typeof env) => {
    if (v === env) return;
    const apply = () => {
      patch({ c2Env: v, concept2: { ...auth, tokens: null } });
      // The two sites are separate accounts: "sent" on one says nothing about the other.
      forgetService('concept2');
    };
    if (!connected) return apply();
    dialog(`Switch to the ${v === 'production' ? 'real logbook' : 'practice site'}?`, 'They are separate accounts, so this disconnects Concept2 and you connect again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Switch and disconnect', style: 'destructive', onPress: apply },
    ]);
  };

  return (
    <Card>
      <SectionTitle>Concept2 Logbook</SectionTitle>
      <Segmented
        value={env}
        onChange={switchEnv}
        options={[
          { value: 'production', label: 'Real logbook' },
          { value: 'dev', label: 'Practice site' },
        ]}
      />
      <Text size="sm" tone={env === 'dev' ? 'warn' : 'dim'}>
        {env === 'dev'
          ? 'The practice site is a separate account for testing. Workouts sent there never show up in your real logbook.'
          : 'Concept2 approves apps before they can add workouts here. If it refuses, test on the practice site and email ranking@concept2.com.'}
      </Text>
      {connected ? (
        <Connected service="concept2" />
      ) : (
        <>
          <Segmented
            value={way}
            onChange={setWay}
            options={[
              { value: 'token', label: 'Paste a token' },
              { value: 'app', label: 'Sign in with app keys' },
            ]}
          />
          {way === 'token' ? (
            <>
              <Steps steps={[`Log in at ${site} and open Edit Profile, then Applications.`, 'Under Concept2 Logbook API, create a token and copy it.', 'Paste it here.']} />
              <Button title={`Open ${site}`} variant="secondary" onPress={() => Linking.openURL(C2_HOST[env]).catch((e) => dialog('Could not open the site', message(e)))} />
              <Field label="Token" value={token} onChangeText={setToken} autoCapitalize="none" autoCorrect={false} secureTextEntry />
              <Button
                title="Connect"
                loading={busy}
                disabled={!token.trim()}
                onPress={() =>
                  run(async () => {
                    await connectC2Token(token);
                    setToken('');
                  })
                }
              />
            </>
          ) : (
            <>
              <Steps
                steps={[
                  `Open your app at ${site}/developers/keys.`,
                  `Set its callback to exactly ${C2_REDIRECT} with two slashes. Older versions of OpenErg asked for three, which Concept2 refuses.`,
                  'Copy the client ID and secret here.',
                ]}
              />
              <AppKeys service="concept2" />
            </>
          )}
        </>
      )}
    </Card>
  );
}

function Strava() {
  const connected = useIntegrations((s) => !!s.strava.tokens);
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <SectionTitle>Strava</SectionTitle>
      {connected ? (
        <Connected service="strava" />
      ) : (
        <>
          <Text tone="dim">The free way: connect Strava on the Concept2 site (Edit Profile, Applications). New logbook workouts then go to Strava by themselves.</Text>
          {open ? (
            <>
              <Steps steps={['Create an app at strava.com/settings/api. Strava may ask for a paid subscription.', `Set Authorization Callback Domain to ${STRAVA_CALLBACK_DOMAIN}.`, 'Copy the client ID and secret here.']} />
              <AppKeys service="strava" />
            </>
          ) : (
            <Button title="Connect Strava directly" variant="secondary" onPress={() => setOpen(true)} />
          )}
        </>
      )}
    </Card>
  );
}

export default function ServicesScreen() {
  const load = useIntegrations((s) => s.load);
  const loaded = useIntegrations((s) => s.loaded);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: 'Uploads' }} />
      {/* Cards wait for the saved state: a change made earlier would overwrite saved tokens. */}
      {loaded ? (
        <>
          <Concept2 />
          <Strava />
          <Text size="sm" tone="dim">
            Keys and tokens stay in this phone's secure storage. Nothing is sent until you connect.
          </Text>
        </>
      ) : null}
    </Screen>
  );
}
