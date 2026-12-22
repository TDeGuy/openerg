/** End-of-workout summary card. Loads the saved record when an id is available. */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import type { LiveMetrics, SplitSummary, WorkoutRecord } from '@/core/types';
import { pbEventsFor } from '@/analysis';
import { syncReference2k } from '@/analysis/reference2k';
import { formatDistance, formatDuration, formatPace, paceUnit } from '@/core/units';
import { eventLabel } from '@/components/analysis/helpers';
import { UploadCard } from '@/integrations/UploadCard';
import { getWorkout, listWorkouts } from '@/storage/db';
import { Blade } from '@/ui/Blade';
import { bladeFor } from '@/ui/bladePattern';
import { Button, Stat, Text } from '@/ui/kit';
import { spacing, useTheme } from '@/ui/theme';

export interface SummarySnapshot {
  title: string;
  metrics: LiveMetrics | null;
  splits: SplitSummary[];
  /** Real average of the recorded HR samples. */
  avgHr: number | null;
}

interface Totals {
  title: string;
  elapsedMs: number;
  distanceM: number;
  avgPace: number;
  avgWatts: number;
  avgRate: number;
  avgHr: number | null;
  calories: number;
  strokes: number;
}

function fromRecord(r: WorkoutRecord): Totals {
  return {
    title: r.title,
    elapsedMs: r.elapsedMs,
    distanceM: r.distanceM,
    avgPace: r.avgPaceMsPer500,
    avgWatts: r.avgWatts,
    avgRate: r.avgStrokeRate,
    avgHr: r.avgHeartRate,
    calories: r.calories,
    strokes: r.strokeCount,
  };
}

function fromSnapshot(s: SummarySnapshot): Totals {
  const m = s.metrics;
  return {
    title: s.title,
    elapsedMs: m?.elapsedMs ?? 0,
    distanceM: m?.distanceM ?? 0,
    avgPace: m?.avgPaceMsPer500 ?? 0,
    avgWatts: m?.avgWatts ?? 0,
    avgRate: m?.avgStrokeRate ?? 0,
    avgHr: s.avgHr,
    calories: m?.calories ?? 0,
    strokes: m?.strokeCount ?? 0,
  };
}

export function SummaryCard({
  workoutId,
  snapshot,
  saveFailed,
  onRetry,
  onViewAnalysis,
  onDone,
}: {
  workoutId: string | null;
  snapshot: SummarySnapshot;
  /** Save failed and the workout is still held in memory. */
  saveFailed?: boolean;
  onRetry?: () => Promise<unknown>;
  onViewAnalysis: (id: string) => void;
  onDone: () => void;
}) {
  const [retrying, setRetrying] = useState(false);
  const t = useTheme();
  const [record, setRecord] = useState<WorkoutRecord | null>(null);
  const [loading, setLoading] = useState(!!workoutId);
  const [pb, setPb] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    if (!workoutId) return;
    setLoading(true);
    getWorkout(workoutId)
      .then((r) => alive && setRecord(r))
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [workoutId]);

  // New PB: the saved piece is now the best for its event; also keeps the profile 2k current.
  useEffect(() => {
    if (!workoutId) return;
    let alive = true;
    listWorkouts()
      .then((items) => {
        syncReference2k(items);
        if (alive) setPb(pbEventsFor(items, workoutId));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [workoutId]);

  const s = record ? fromRecord(record) : fromSnapshot(snapshot);
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.lg }}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" size="xxl" weight="800" style={{ lineHeight: 50 }}>
            {pb.length ? 'Your best yet' : 'Easy there'}
          </Text>
          <Text tone="dim">
            {pb.length ? `New personal best: ${pb.map(eventLabel).join(', ')}` : s.title}
          </Text>
        </View>
        {loading ? <ActivityIndicator color={t.accent} /> : <Blade {...bladeFor(record ?? { title: s.title })} width={120} />}
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Stat label="Time" value={formatDuration(s.elapsedMs)} size="xxl" tone="accent" style={{ flex: 1 }} />
        <Stat label="Distance" value={formatDistance(s.distanceM)} size="xxl" style={{ flex: 1 }} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.lg }}>
        {[
          { label: 'Average pace', value: formatPace(s.avgPace, record?.machineType), unit: paceUnit(record?.machineType) },
          { label: 'Power', value: s.avgWatts > 0 ? String(Math.round(s.avgWatts)) : '–', unit: 'W' },
          { label: 'Stroke rate', value: s.avgRate > 0 ? String(Math.round(s.avgRate)) : '–', unit: 'spm' },
          ...(s.avgHr ? [{ label: 'Heart rate', value: String(Math.round(s.avgHr)), unit: 'bpm' }] : []),
          { label: 'Strokes', value: String(s.strokes) },
          { label: 'Calories', value: String(Math.round(s.calories)) },
        ].map((x) => (
          <Stat key={x.label} label={x.label} value={x.value} unit={x.unit} size="xl" style={{ width: '33.3%' }} />
        ))}
      </View>
      {saveFailed && !workoutId ? (
        <View style={{ gap: spacing.sm }}>
          <Text tone="bad" weight="700">
            Not saved yet
          </Text>
          <Text tone="dim" size="sm">
            The workout is still held in memory. Save it before you leave.
          </Text>
          <Button
            title="Save again"
            loading={retrying}
            onPress={() => {
              setRetrying(true);
              Promise.resolve(onRetry?.()).finally(() => setRetrying(false));
            }}
          />
        </View>
      ) : !workoutId ? (
        <Text tone="faint" size="sm">
          Nothing was rowed, so there is nothing to save.
        </Text>
      ) : null}
      <UploadCard workoutId={workoutId} variant="summary" />
      {workoutId ? <Button title="See how it went" onPress={() => onViewAnalysis(workoutId)} /> : null}
      <Button title="Done" variant="secondary" onPress={onDone} />
    </View>
  );
}
