import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { errorMessage, IconButton } from '@/components/live/common';
import { HomePicker } from '@/components/live/HomePicker';
import { StartSheet, planSubtitle } from '@/components/live/plans';
import { startOrConnect } from '@/components/live/start';
import type { WorkoutListItem, WorkoutPlan } from '@/core/types';
import { formatDuration, formatPace, paceUnit } from '@/core/units';
import { useIntegrations } from '@/integrations/store';
import { useSession, useSessionExtras } from '@/session';
import { getFavoritePlanIds, listCustomPlans, listWorkouts, useDbVersion } from '@/storage/db';
import { useSettings } from '@/storage/settings';
import { dialog } from '@/ui/dialog';
import { Blade, BLADE_PATH } from '@/ui/Blade';
import { bladeFor } from '@/ui/bladePattern';
import { Button, Card, SectionTitle, Screen, Text } from '@/ui/kit';
import { radius, spacing, useTheme } from '@/ui/theme';
import { BUILT_IN_WORKOUTS, QUICK_WORKOUTS, planTitle } from '@/workouts';

const STATUS_TEXT = {
  idle: 'Not connected',
  scanning: 'Scanning…',
  connecting: 'Connecting…',
  connected: 'Connected',
  reconnecting: 'Reconnecting…',
  disconnected: 'Disconnected',
  error: 'Connection error',
} as const;

function weekStart(now = new Date()): number {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
  return d.getTime();
}

/** Tappable surface with a ≥44 pt target and an accessible label. */
function Tile({ label, onPress, style, children }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        { backgroundColor: t.surface, borderRadius: radius.md, borderCurve: 'continuous', padding: spacing.md, minHeight: 48, gap: 2 },
        pressed && { opacity: 0.7 },
        style,
      ]}>
      {children}
    </Pressable>
  );
}

/** Which erg, and whether it is ready. Opens the connect screen. */
function ConnectionLine() {
  const t = useTheme();
  const connection = useSession((s) => s.connection);
  const hr = useSession((s) => s.hrConnected);
  const simulator = useSettings((s) => s.settings.useSimulator);
  const dev = connection.device;
  const on = connection.status === 'connected';
  const busy = connection.status === 'scanning' || connection.status === 'connecting' || connection.status === 'reconnecting';
  const color = on ? t.good : connection.status === 'error' ? t.bad : busy ? t.warn : t.textFaint;
  const label = on && dev ? (dev.simulated || simulator ? 'Simulator ready' : `${dev.name} ready`) : connection.status === 'idle' ? 'Connect your erg' : STATUS_TEXT[connection.status];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}${hr ? ', heart rate strap connected' : ''}. Open connection settings`}
      onPress={() => router.push('/connect')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48, flex: 1, opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={on ? 'checkmark-circle' : busy ? 'sync-circle' : 'bluetooth'} size={22} color={color} />
      <Text weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>
        {label}
      </Text>
      {hr ? <Ionicons name="heart" size={18} color={t.heart} /> : null}
      {on ? null : <Ionicons name="chevron-forward" size={18} color={t.textDim} />}
    </Pressable>
  );
}

/** The one loud thing on this screen: a painted blade, shaft running off the left edge, that starts a free row. */
function JustRowBlade() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const w = Math.min(width, 440);
  // The blade starts at x=38 of its 100-wide canvas; draw it large enough that the blade alone fills the row.
  const scale = (w - spacing.lg - 44) / 60.4;
  const h = 40 * scale * 0.86;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Just row. No set distance or time"
      onPress={() => startOrConnect(null)}
      style={({ pressed }) => ({ height: h, marginHorizontal: -spacing.lg, transform: [{ translateX: pressed ? 3 : 0 }], opacity: pressed ? 0.9 : 1 })}>
      <Svg width={w} height={h} viewBox={`${38 - 44 / scale} 0 ${w / scale} 40`} preserveAspectRatio="none" style={{ position: 'absolute' }}>
        <Path d="M0 18.2 L42 17.2 L42 22.8 L0 21.8 Z" fill={t.textFaint} />
        <Path d={BLADE_PATH} fill={t.accent} />
      </Svg>
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: 44 + w * 0.17, right: spacing.lg + 12, justifyContent: 'center' }}>
        <Text size="huge" weight="800" numberOfLines={1} adjustsFontSizeToFit style={{ color: t.accentText, lineHeight: 66 }}>
          Just row
        </Text>
        <Text weight="600" style={{ color: t.accentText }}>
          Sit down, pull, stop when you like
        </Text>
      </View>
    </Pressable>
  );
}

function IntegrationBanner() {
  const t = useTheme();
  const alert = useIntegrations((s) => s.alert);
  const dismiss = useIntegrations((s) => s.dismissAlert);
  if (!alert) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.md, backgroundColor: t.surface, paddingLeft: spacing.md }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${alert.message} Open connected services`}
        onPress={() => router.push('/settings/services')}
        style={{ flex: 1, minHeight: 44, justifyContent: 'center', paddingVertical: spacing.sm }}>
        <Text size="sm" weight="600" tone="warn">
          {alert.message}
        </Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={dismiss} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="close" size={20} color={t.textDim} />
      </Pressable>
    </View>
  );
}

function PlanRow({ title, plans, onPick }: { title: string; plans: WorkoutPlan[]; onPick: (p: WorkoutPlan) => void }) {
  if (!plans.length) return null;
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        {plans.map((p) => (
          <Tile key={p.id} label={`${p.name || planTitle(p)}, open start options`} onPress={() => onPick(p)} style={{ width: 168, gap: spacing.xs }}>
            <Blade {...bladeFor({ plan: p })} width={56} />
            <Text weight="700" numberOfLines={1}>
              {p.name || planTitle(p)}
            </Text>
            {planSubtitle(p) ? (
              <Text size="sm" tone="dim" numberOfLines={1}>
                {planSubtitle(p)}
              </Text>
            ) : null}
          </Tile>
        ))}
      </ScrollView>
    </>
  );
}

export default function RowHome() {
  const t = useTheme();
  const version = useDbVersion();
  const init = useSession((s) => s.init);
  const connect = useSession((s) => s.connect);
  const status = useSession((s) => s.connection.status);
  const phase = useSession((s) => s.phase);
  const lastErgId = useSettings((s) => s.settings.lastErgId);
  const [initDone, setInitDone] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [recent, setRecent] = useState<WorkoutListItem[]>([]);
  const [custom, setCustom] = useState<WorkoutPlan[]>([]);
  const [favIds, setFavIds] = useState<string[]>([]);
  const [sheet, setSheet] = useState<WorkoutPlan | null>(null);
  const [picking, setPicking] = useState(false);
  const homeIds = useSettings((s) => s.settings.homeWorkoutIds);
  const updateSettings = useSettings((s) => s.update);

  useEffect(() => {
    if (useSession.getState().connection.status === 'connected') {
      setInitDone(true);
      return;
    }
    init()
      .then((r) => setInitError(r.ok ? null : (r.reason ?? 'Bluetooth unavailable')))
      .catch((e) => setInitError(errorMessage(e)))
      .finally(() => setInitDone(true));
  }, [init]);

  useEffect(() => {
    let alive = true;
    // shortcut: "This week" counts only the latest 100 workouts, plenty for one week.
    Promise.all([listWorkouts({ limit: 100 }), listCustomPlans(), getFavoritePlanIds()])
      .then(([w, c, f]) => {
        if (!alive) return;
        setRecent(w);
        setCustom(c);
        setFavIds(f);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [version]);

  const pool = useMemo(() => [...QUICK_WORKOUTS, ...custom, ...BUILT_IN_WORKOUTS], [custom]);
  const homePlans = useMemo(() => homeIds.map((id) => pool.find((p) => p.id === id)).filter((p): p is WorkoutPlan => !!p), [homeIds, pool]);
  const favourites = useMemo(() => [...custom, ...BUILT_IN_WORKOUTS].filter((p) => favIds.includes(p.id)), [custom, favIds]);
  const recentPlans = useMemo(() => {
    const seen = new Set<string>();
    const out: WorkoutPlan[] = [];
    for (const w of recent) {
      const p = w.plan;
      if (!p || seen.has(p.id) || p.kind === 'just-row') continue;
      seen.add(p.id);
      out.push(p);
      if (out.length >= 8) break;
    }
    return out;
  }, [recent]);
  const week = useMemo(() => {
    const from = weekStart();
    // Real sessions only, on the machine used most recently (metres of different machines do not add up).
    const real = recent.filter((w) => !w.simulated);
    const items = real.filter((w) => w.startedAt >= from && w.machineType === (real[0]?.machineType ?? w.machineType));
    return { metres: items.reduce((a, w) => a + w.distanceM, 0), sessions: items.length, ms: items.reduce((a, w) => a + w.elapsedMs, 0) };
  }, [recent]);
  const last = recent[0] ?? null;

  const pmLost = useSessionExtras((s) => s.pmLost);
  // "Not now" hides it until the link is newly lost again (pmLost overriding it kept the card stuck).
  useEffect(() => {
    if (pmLost) setDismissed(false);
  }, [pmLost]);
  const offerReconnect = initDone && !initError && !dismissed && !!lastErgId && (status === 'idle' || status === 'disconnected' || status === 'error');
  const inProgress = phase === 'rowing' || phase === 'rest' || phase === 'ready' || phase === 'paused';

  const reconnect = async () => {
    if (!lastErgId) return;
    setReconnecting(true);
    try {
      await connect(lastErgId);
    } catch (e) {
      dialog('Could not reconnect', `${errorMessage(e)}\n\nWake the PM5 and open Connect on it, then pick it from the list.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open list', onPress: () => router.push('/connect') },
      ]);
    } finally {
      setReconnecting(false);
    }
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: -spacing.sm }}>
        <ConnectionLine />
        <IconButton icon="settings-outline" label="Settings" color={t.text} onPress={() => router.push('/settings')} style={{ marginRight: -10 }} />
      </View>
      <IntegrationBanner />
      {initError && status !== 'connected' ? (
        <Text size="sm" tone="warn">
          {initError}
        </Text>
      ) : null}

      {offerReconnect ? (
        <Card>
          <Text weight="700">{pmLost ? 'Lost the PM5' : 'Row on your last erg?'}</Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button title="Reconnect" onPress={() => void reconnect()} loading={reconnecting} style={{ flex: 1 }} />
            <Button title="Not now" variant="ghost" onPress={() => setDismissed(true)} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : null}

      {inProgress ? (
        <Button title="Back to your row" onPress={() => router.push('/live')} />
      ) : null}

      <JustRowBlade />

      <SectionTitle right={<Button title="Edit" small variant="ghost" onPress={() => setPicking(true)} style={{ marginRight: -spacing.md }} />}>Set pieces</SectionTitle>
      {homePlans.length === 0 ? <Text tone="dim">No pieces here yet. Tap Edit to pick some.</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {homePlans.map((p) => {
          const name = p.name || planTitle(p);
          const short = name.length <= 6;
          return (
            <Tile
              key={p.id}
              label={`${name}, open start options`}
              onPress={() => setSheet(p)}
              style={{ flexBasis: short ? '30%' : '47%', flexGrow: 1, minHeight: 68, justifyContent: 'center', alignItems: 'center' }}>
              <Text size={short ? 'xl' : 'md'} weight="800" numberOfLines={2} style={{ textAlign: 'center' }}>
                {name}
              </Text>
            </Tile>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: -spacing.sm }}>
        <Button title="All workouts" variant="secondary" style={{ flex: 1 }} onPress={() => router.push('/workouts')} />
        <Button title="Build your own" variant="secondary" style={{ flex: 1 }} onPress={() => router.push('/workouts/builder')} />
      </View>

      <PlanRow title="Favourites" plans={favourites} onPick={setSheet} />
      <PlanRow title="Row it again" plans={recentPlans} onPick={setSheet} />

      <SectionTitle>This week</SectionTitle>
      {week.sessions ? (
        <Text tone="dim">
          <Text size="xl" weight="800">
            {`${Math.round(week.metres).toLocaleString()} m`}
          </Text>
          {`  in ${week.sessions} ${week.sessions === 1 ? 'row' : 'rows'}, ${formatDuration(week.ms, { tenths: false })} on the erg`}
        </Text>
      ) : (
        <Text tone="dim">Nothing yet. The first one counts most.</Text>
      )}

      {last ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Last row: ${last.title}. Open analysis`}
          onPress={() => router.push(`/workout/${last.id}`)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, opacity: pressed ? 0.7 : 1 })}>
          <Blade {...bladeFor(last)} width={64} />
          <View style={{ flex: 1 }}>
            <Text weight="700" numberOfLines={1}>
              {last.title || (last.plan ? planTitle(last.plan) : 'Workout')}
            </Text>
            <Text size="sm" tone="dim" numberOfLines={1}>
              {last.simulated ? 'Simulator, ' : 'Last row, '}
              {new Date(last.startedAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text size="xl" weight="800" style={{ fontVariant: ['tabular-nums'], lineHeight: 30 }}>
              {formatPace(last.avgPaceMsPer500, last.machineType)}
            </Text>
            <Text size="sm" tone="dim">
              {paceUnit(last.machineType)}
            </Text>
          </View>
        </Pressable>
      ) : null}

      <StartSheet plan={sheet} onClose={() => setSheet(null)} />
      <HomePicker visible={picking} pool={pool} ids={homeIds} onChange={(ids) => updateSettings({ homeWorkoutIds: ids })} onClose={() => setPicking(false)} />
    </Screen>
  );
}
