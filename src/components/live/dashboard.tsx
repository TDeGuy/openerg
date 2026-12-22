/** Live page pieces: fixed-size page layout, tiles, graphs, rest / waiting / connection panels. */
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { analyzeForceCurve } from '@/analysis';
import { emptyMetrics } from '@/core/defaults';
import type { GraphPosition, LiveGraphKey, LiveMetrics, LivePageConfig, MetricKey, StrokeSample } from '@/core/types';
import { formatDuration, formatPace } from '@/core/units';
import { useSession } from '@/session';
import { useSettings } from '@/storage/settings';
import { Text } from '@/ui/kit';
import { font, radius, spacing, useTheme } from '@/ui/theme';

import { ForceCurvePanel } from './ForceCurve';
import { type MetricValue, type TileValue, tileValues } from './metrics';
import { PaceBoat } from './overlays';
import { graphOptions, toggleOption } from './graphs';
import { PaceHistoryGraph, SeriesGraph, SplitBars } from './PieceGraphs';
import { editPages } from './layouts';
import {
  type Box,
  computeProgress,
  currentTarget,
  formatIntervalValue,
  layoutPage,
  type LiveProgress,
  type LiveTone,
  nextRep,
  repIndex,
  repLabel,
  tileFonts,
} from './progress';

const EMPTY = emptyMetrics();
const GAP = spacing.sm;
const WINDOW = 60;

export const GRAPH_LABELS: Record<LiveGraphKey, string> = {
  forceCurve: 'Force curve',
  paceRate: 'Pace & rate',
  paceHistory: 'Split over piece',
  watts: 'Watts',
  heartRate: 'Heart rate',
  strokeScore: 'Stroke score',
  splits: 'Splits',
  paceBoat: 'Pace boat',
  wattsHistory: 'Watts over piece',
  rateHistory: 'Rate over piece',
  hrHistory: 'Heart rate over piece',
  splitBars: 'Split bars',
  ratioTrend: 'Drive : recovery',
  peakForceTrend: 'Peak force trend',
};

export function useLiveMetrics(): LiveMetrics {
  return useSession((s) => s.metrics) ?? EMPTY;
}

export function useLiveProgress(): LiveProgress | null {
  const m = useLiveMetrics();
  const plan = useSession((s) => s.plan);
  const splits = useSession((s) => s.splits);
  return useMemo(() => computeProgress(plan, m, splits), [plan, m, splits]);
}

const abs = (b: Box) => ({ position: 'absolute' as const, left: b.x, top: b.y, width: b.w, height: b.h });

/* ───────────── Metric tiles ───────────── */

function toneColor(t: ReturnType<typeof useTheme>, tone: LiveTone | undefined, zone: MetricValue['zone']): string {
  if (zone) return t.zones[zone - 1];
  switch (tone) {
    case 'good':
      return t.good;
    case 'warn':
      return t.warn;
    case 'bad':
      return t.bad;
    case 'accent':
      return t.accent;
    case 'dim':
      return t.textDim;
    default:
      return t.text;
  }
}

/** "Rate spm", "Distance (m)", and just "Watts", which names its own unit. */
const withUnit = (label: string, unit?: string) => (!unit || unit === 'W' ? label : unit === 'm' ? `${label} (m)` : `${label} ${unit}`);

/** A tile that scales its numbers to its box. */
export const MetricTile = memo(function MetricTile({ label, value, unit, tone, zone, width, height, lead }: TileValue & { width: number; height: number; /** The page's main number: painted. */ lead?: boolean }) {
  const t = useTheme();
  // The lead tile is painted; against a target or in a heart-rate zone the paint itself carries the colour.
  const signal = zone || tone === 'good' || tone === 'warn' || tone === 'bad';
  const paint = lead ? (signal ? toneColor(t, tone, zone) : t.accent) : t.surface;
  const ink = signal ? t.bg : t.accentText;
  const color = lead ? ink : toneColor(t, tone, zone);
  const f = tileFonts(width, height, value.length);
  return (
    <View
      accessible
      accessibilityLabel={`${label} ${value} ${unit ?? ''}`}
      style={{
        width,
        height,
        backgroundColor: paint,
        borderRadius: radius.md,
        borderCurve: 'continuous',
        paddingHorizontal: spacing.md,
        paddingVertical: 4,
        overflow: 'hidden',
      }}>
      <Text numberOfLines={1} weight="600" style={{ color: lead ? ink : t.textDim, fontSize: f.label, lineHeight: f.label * 1.3 }}>
        {withUnit(label, unit)}
      </Text>
      {/* The label stays put; only the number is centred, so nothing jumps when its size changes. */}
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[font.metric, { color, fontSize: f.value, lineHeight: f.value * 1.02 }]}>
          {value}
        </Text>
      </View>
    </View>
  );
});

/**
 * One live page drawn into exactly width×height. Shared by the live screen and the
 * dashboard editor preview (which passes its own tile / graph renderers).
 */
export function PageLayout({
  width,
  height,
  tiles,
  graphs,
  position,
  renderGraph,
  renderTile,
}: {
  width: number;
  height: number;
  tiles: TileValue[];
  graphs: LiveGraphKey[];
  position?: GraphPosition;
  renderGraph: (g: LiveGraphKey, w: number, h: number) => React.ReactNode;
  /** Must position itself at `box` (absolute). */
  renderTile?: (v: TileValue, index: number, box: Box, all: Box[]) => React.ReactNode;
}) {
  const L = layoutPage(width, height, tiles.length, graphs.length, GAP, position);
  return (
    <View style={{ width, height }}>
      {L.graphs.map((_, i) => graphs[i]).map((g, i) => (
        <View key={`${g}${i}`} style={abs(L.graphs[i])}>
          {renderGraph(g, L.graphs[i].w, L.graphs[i].h)}
        </View>
      ))}
      {tiles.slice(0, L.tiles.length).map((v, i) => (
        <React.Fragment key={v.id}>
          {renderTile ? (
            renderTile(v, i, L.tiles[i], L.tiles)
          ) : (
            <View style={abs(L.tiles[i])}>
              <MetricTile {...v} width={L.tiles[i].w} height={L.tiles[i].h} lead={i === 0} />
            </View>
          )}
        </React.Fragment>
      ))}
    </View>
  );
}

function useTileValues(keys: readonly MetricKey[]): TileValue[] {
  const profile = useSettings((s) => s.settings.profile);
  const forceUnit = useSettings((s) => s.settings.forceUnit);
  const m = useLiveMetrics();
  const plan = useSession((s) => s.plan);
  const paceBoat = useSession((s) => s.paceBoat);
  const analysis = useSession((s) => s.lastStrokeAnalysis);
  const machine = useSession((s) => s.connection.device?.machineType);
  const progress = useLiveProgress();
  return useMemo(
    () => tileValues(keys, { machine, m, profile, forceUnit, plan, paceBoat, analysis, progress, target: currentTarget(plan, m, progress) }),
    [keys, m, profile, forceUnit, plan, paceBoat, analysis, progress, machine],
  );
}

/** Store-connected live page. */
export function LivePageView({ page, width, height }: { page: LivePageConfig; width: number; height: number }) {
  const tiles = useTileValues(page.tiles);
  const forceDefault = useSettings((s) => s.settings.forceCurveOverlays);
  // Chips on the force curve toggle that graph's own overlays on this page.
  const toggle = (g: LiveGraphKey, key: string) => {
    const st = useSettings.getState();
    const { livePages, savedLayouts, activeLayoutId, forceCurveOverlays } = st.settings;
    const next = livePages.map((p) => (p.id === page.id ? { ...p, graphOptions: toggleOption(p, g, key, forceCurveOverlays) } : p));
    st.update(editPages({ livePages, savedLayouts, activeLayoutId }, next));
  };
  return (
    <PageLayout
      width={width}
      height={height}
      tiles={tiles}
      graphs={page.graphs.slice(0, 2)}
      position={page.graphPosition}
      renderGraph={(g, w, h) => <LiveGraph kind={g} width={w} height={h} options={graphOptions(page, g, forceDefault)} onToggle={(k) => toggle(g, k)} />}
    />
  );
}

/* ───────────── Graphs ───────────── */

const PAD = spacing.sm;

/** Card frame; children get the inner size. */
export function GraphFrame({ width, height, children }: { width: number; height: number; children: (w: number, h: number) => React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ width, height, padding: PAD, borderRadius: radius.md, backgroundColor: t.surface, overflow: 'hidden' }}>
      {children(Math.max(0, width - PAD * 2), Math.max(0, height - PAD * 2))}
    </View>
  );
}

export function LiveGraph({ kind, width, height, options, onToggle }: { kind: LiveGraphKey; width: number; height: number; options: string[]; onToggle?: (key: string) => void }) {
  return (
    <GraphFrame width={width} height={height}>
      {(w, h) => {
        switch (kind) {
          case 'forceCurve':
            return <ForceCurvePanel width={w} height={h} enabled={options} onToggle={onToggle} />;
          case 'splits':
            return <SplitsTable height={h} />;
          case 'paceBoat':
            return <PaceBoat width={w} height={h} />;
          case 'paceHistory':
            return <PaceHistoryGraph width={w} height={h} options={options} />;
          case 'splitBars':
            return <SplitBars width={w} height={h} />;
          case 'wattsHistory':
          case 'rateHistory':
          case 'hrHistory':
          case 'ratioTrend':
          case 'peakForceTrend':
            return <SeriesGraph kind={kind} width={w} height={h} options={options} />;
          default:
            return <StrokeGraph kind={kind} width={w} height={h} options={options} />;
        }
      }}
    </GraphFrame>
  );
}

const scoreCache = new WeakMap<StrokeSample, number>();
function strokeScore(s: StrokeSample, heightCm: number | null | undefined): number {
  let v = scoreCache.get(s);
  if (v === undefined) {
    const a = analyzeForceCurve(s.forceCurve, {
      driveTimeMs: s.driveTimeMs,
      recoveryTimeMs: s.recoveryTimeMs,
      driveLengthM: s.driveLengthM,
      strokeRate: s.strokeRate,
      heightCm: heightCm ?? undefined,
    });
    v = a.valid ? a.score : 0;
    scoreCache.set(s, v);
  }
  return v;
}

interface Series {
  label: string;
  color: string;
  values: number[];
  /** Plot lower values higher (pace: faster = higher). */
  invert?: boolean;
  format: (v: number) => string;
}

const int = (v: number) => (v > 0 ? String(Math.round(v)) : '–');

/** Rolling graph of the last 60 strokes. */
const StrokeGraph = memo(function StrokeGraph({ kind, width, height, options }: { kind: 'paceRate' | 'watts' | 'heartRate' | 'strokeScore'; width: number; height: number; options: string[] }) {
  const t = useTheme();
  const strokes = useSession((s) => s.strokes);
  const heightCm = useSettings((s) => s.settings.profile.heightCm);
  const machine = useSession((s) => s.connection.device?.machineType);
  const win = strokes.slice(-WINDOW);
  const series: Series[] = (() => {
    switch (kind) {
      case 'paceRate':
        return [
          { label: 'Pace', color: t.pace, values: win.map((s) => s.paceMsPer500), invert: true, format: (v: number) => formatPace(v, machine) },
          { label: 'Rate', color: t.rate, values: win.map((s) => s.strokeRate), format: int },
        ].filter((x) => options.includes(x.label.toLowerCase()));
      case 'watts':
        return [{ label: 'Watts', color: t.watts, values: win.map((s) => s.watts), format: int }];
      case 'heartRate':
        return [{ label: 'Heart rate', color: t.heart, values: win.map((s) => s.heartRate ?? 0), format: int }];
      case 'strokeScore':
        return [{ label: 'Stroke score', color: t.accent, values: win.map((s) => strokeScore(s, heightCm)), format: int }];
    }
  })();
  const chartH = Math.max(0, height - 20);
  const paths = series.map((se) => buildPath(se.values, se.invert ?? false, width, chartH));
  const any = paths.some(Boolean);
  return (
    <View style={{ width, height }} accessibilityLabel={`${GRAPH_LABELS[kind]} over the last ${WINDOW} strokes`}>
      <View style={{ height: 20, flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
        {series.map((se) => (
          <Text key={se.label} size="xs" weight="700" style={{ color: se.color }}>
            {se.label} {se.format(se.values[se.values.length - 1] ?? 0)}
          </Text>
        ))}
        <Text size="xs" tone="faint" style={{ marginLeft: 'auto' }}>
          last {win.length} strokes
        </Text>
      </View>
      {any ? (
        <Svg width={width} height={chartH}>
          {paths.map((d, i) => (d ? <Path key={i} d={d} stroke={series[i].color} strokeWidth={i === 0 ? 2.5 : 2} fill="none" /> : null))}
        </Svg>
      ) : (
        <Text size="sm" tone="faint">
          Builds up as you row.
        </Text>
      )}
    </View>
  );
});

function buildPath(vals: number[], invert: boolean, w: number, h: number): string {
  const good = vals.filter((v) => v > 0);
  if (good.length < 2 || w <= 0 || h <= 0) return '';
  let lo = Math.min(...good);
  let hi = Math.max(...good);
  if (hi - lo < 1e-6) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.1;
  lo -= pad;
  hi += pad;
  let d = '';
  vals.forEach((v, i) => {
    if (!(v > 0)) return;
    const x = (i / (WINDOW - 1)) * w;
    const n = (v - lo) / (hi - lo);
    const y = invert ? n * h : h - n * h;
    d += `${d ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return d;
}

const ROW_H = 24;
const COLS = ['#', 'Time', 'Dist', 'Pace', 'W', 'Rate', 'HR'] as const;

/** Most recent splits that fit the height, newest at the bottom, plus the split in progress. */
export const SplitsTable = memo(function SplitsTable({ height }: { height: number }) {
  const t = useTheme();
  const splits = useSession((s) => s.splits);
  const machine = useSession((s) => s.connection.device?.machineType);
  const m = useLiveMetrics();
  const live = m.strokeCount > 0;
  const fit = Math.max(1, Math.floor((height - ROW_H) / ROW_H) - (live ? 1 : 0));
  const row = (cells: string[], key: string | number, bold?: boolean) => (
    <View key={key} style={{ height: ROW_H, flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderColor: t.border }}>
      {cells.map((v, i) => (
        <Text key={i} size="sm" numberOfLines={1} weight={bold ? '700' : undefined} style={[font.metric, { flex: i === 0 ? 0.5 : 1, textAlign: i === 0 ? 'left' : 'right' }]}>
          {v}
        </Text>
      ))}
    </View>
  );
  return (
    <View style={{ height, overflow: 'hidden' }}>
      <View style={{ height: ROW_H, flexDirection: 'row', alignItems: 'center' }}>
        {COLS.map((c, i) => (
          <Text key={c} size="xs" tone="faint" weight="700" style={{ flex: i === 0 ? 0.5 : 1, textAlign: i === 0 ? 'left' : 'right' }}>
            {c}
          </Text>
        ))}
      </View>
      {splits.length === 0 && !live ? <Text tone="faint">Splits appear here as you complete them.</Text> : null}
      {splits.slice(-fit).map((s) =>
        row(
          [
            String(s.index + 1),
            formatDuration(s.splitTimeMs),
            `${Math.round(s.splitDistanceM)}`,
            formatPace(s.avgPaceMsPer500, machine),
            int(s.avgWatts),
            int(s.avgStrokeRate),
            s.avgHeartRate ? String(Math.round(s.avgHeartRate)) : '–',
          ],
          s.index,
        ),
      )}
      {live ? row(['›', 'now', '', formatPace(m.splitAvgPaceMsPer500, machine), int(m.splitAvgWatts), '', ''], 'now', true) : null}
    </View>
  );
});

/* ───────────── Rest / waiting ───────────── */

/** Full-area rest panel: countdown and the next rep's target. */
export const RestPanel = memo(function RestPanel({ width, height }: { width: number; height: number }) {
  const t = useTheme();
  const m = useLiveMetrics();
  const plan = useSession((s) => s.plan);
  const machine = useSession((s) => s.connection.device?.machineType);
  const next = nextRep(plan, m);
  const undefinedRest = m.intervalType === 'rest-undefined' || (plan?.intervals?.[plan.repeatForever ? 0 : repIndex(plan, m)]?.undefinedRest ?? false);
  const tgt = next?.def.target ?? plan?.target;
  const targetBits = [tgt?.paceMsPer500 ? `@ ${formatPace(tgt.paceMsPer500, machine)}` : null, tgt?.strokeRate ? `${tgt.strokeRate} spm` : null].filter(Boolean);
  const big = Math.max(48, Math.min(height * 0.55, width * 0.32));
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ width, height, backgroundColor: t.surface, borderRadius: radius.lg, padding: spacing.lg, alignItems: 'center', justifyContent: 'center', gap: spacing.xs }}>
      <Text size="xl" weight="800" tone="warn">
        Paddle light
      </Text>
      {undefinedRest ? (
        <Text size="xl" weight="700" style={{ textAlign: 'center' }}>
          Start rowing when you are ready
        </Text>
      ) : (
        <Text style={[font.metric, { color: t.text, fontSize: big, lineHeight: big * 1.02 }]} numberOfLines={1} adjustsFontSizeToFit>
          {formatDuration(m.restTimeRemainingMs, { tenths: false })}
        </Text>
      )}
      <Text size="xl" tone="dim" style={{ textAlign: 'center' }} numberOfLines={2} adjustsFontSizeToFit>
        {next
          ? `Next, ${repLabel(next.index, next.total)}: ${formatIntervalValue(next.def)}${targetBits.length ? ` ${targetBits.join(', ')}` : ''}`
          : 'That was the last one'}
      </Text>
    </View>
  );
});

export function WaitingPanel() {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.accent, borderRadius: radius.lg, borderCurve: 'continuous', paddingVertical: spacing.xl, paddingHorizontal: spacing.xxl, maxWidth: 460 }}>
      <Text size="huge" weight="800" style={{ color: t.accentText, lineHeight: 68 }}>
        Sit ready
      </Text>
      <Text weight="600" style={{ color: t.accentText }}>
        The clock starts on your first stroke.
      </Text>
    </View>
  );
}

/* ───────────── Connection banner ───────────── */

export function ConnectionBanner() {
  const t = useTheme();
  const status = useSession((s) => s.connection.status);
  const error = useSession((s) => s.connection.error);
  if (status === 'connected') return null;
  const reconnecting = status === 'reconnecting' || status === 'connecting';
  const color = reconnecting ? t.warn : t.bad;
  const text = reconnecting ? 'Connection lost. Reconnecting, keep rowing' : status === 'error' ? `Erg error: ${error ?? 'unknown'}` : 'Erg disconnected';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text}. Tap to open connection settings.`}
      onPress={() => router.push('/connect')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: t.surface, borderWidth: 1.5, borderColor: color }}>
      <Ionicons name={reconnecting ? 'sync' : 'bluetooth'} size={20} color={color} />
      <Text weight="700" style={{ color, flex: 1 }}>
        {text}
      </Text>
      {!reconnecting ? (
        <Text weight="700" style={{ color }}>
          Reconnect
        </Text>
      ) : null}
    </Pressable>
  );
}
