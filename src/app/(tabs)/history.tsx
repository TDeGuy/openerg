import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';

import { filterWorkouts, pbEvents, type WorkoutKind } from '@/analysis';
import { syncReference2k } from '@/analysis/reference2k';
import { groupByMonth, formatDate, seasonStart, type MonthSection } from '@/components/analysis/helpers';
import { IconButton } from '@/components/live/common';
import { Badge, Field } from '@/components/analysis/ui';
import type { MachineType, WorkoutListItem } from '@/core/types';
import { formatDistance, formatDuration, formatPace, paceUnit } from '@/core/units';
import { deleteWorkouts, listWorkouts, useDbVersion } from '@/storage/db';
import { Blade } from '@/ui/Blade';
import { bladeFor } from '@/ui/bladePattern';
import { Button, Chip, EmptyState, Screen, ScreenTitle, Segmented, Text } from '@/ui/kit';
import { dialog } from '@/ui/dialog';
import { spacing, useTheme } from '@/ui/theme';

type Range = 'all' | '7d' | '30d' | 'season' | 'year';
const PAGE = 40;
const DAY = 86400000;

function rangeFrom(r: Range, now: number): number | undefined {
  if (r === '7d') return now - 7 * DAY;
  if (r === '30d') return now - 30 * DAY;
  if (r === 'season') return seasonStart(now);
  if (r === 'year') return new Date(new Date(now).getFullYear(), 0, 1).getTime();
  return undefined;
}

export default function LogbookScreen() {
  const t = useTheme();
  const version = useDbVersion();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<WorkoutListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [machine, setMachine] = useState<MachineType>('rower');
  const [kind, setKind] = useState<WorkoutKind | 'all'>('all');
  const [range, setRange] = useState<Range>('all');
  const [showSim, setShowSim] = useState(true);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [count, setCount] = useState(PAGE);
  const [filtering, setFiltering] = useState(false);

  useEffect(() => {
    const h = setTimeout(() => setSearch(query.trim()), 250);
    return () => clearTimeout(h);
  }, [query]);

  const load = useCallback(async () => {
    try {
      // Summary rows only (no strokes); PB badges need every row, the list itself renders PAGE at a time.
      setItems(await listWorkouts());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setItems((prev) => prev ?? []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, version]);

  // Keep the profile reference 2k at the best RowErg 2k.
  useEffect(() => {
    if (!items) return;
    syncReference2k(items);
  }, [items]);

  useEffect(() => {
    setCount(PAGE);
    setSelected([]);
  }, [machine, kind, range, showSim, search]);

  // Most people only row, so the switch appears once a SkiErg or BikeErg piece exists.
  const otherMachines = useMemo(() => machine !== 'rower' || (items ?? []).some((w) => w.machineType === 'skierg' || w.machineType === 'bikeerg'), [items, machine]);
  const pbs = useMemo(() => pbEvents(items ?? []), [items]);
  const filtered = useMemo(
    // eslint-disable-next-line react-hooks/exhaustive-deps
    () => filterWorkouts(items ?? [], { machine, showSim, kind, search, from: rangeFrom(range, Date.now()) }),
    [items, machine, showSim, kind, search, range],
  );
  const sections = useMemo(() => groupByMonth(filtered.slice(0, count)), [filtered, count]);

  const toggle = useCallback((id: string) => {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }, []);

  const startSelect = useCallback((id?: string) => {
    setSelecting(true);
    if (id) setSelected([id]);
  }, []);
  const stopSelect = () => {
    setSelecting(false);
    setSelected([]);
  };

  const onPress = useCallback(
    (w: WorkoutListItem) => {
      if (selecting) toggle(w.id);
      else router.push(`/workout/${encodeURIComponent(w.id)}`);
    },
    [selecting, toggle],
  );

  const bulkDelete = () => {
    const n = selected.length;
    dialog(`Delete ${n} workout${n === 1 ? '' : 's'}?`, 'This permanently removes them and their stroke data. It cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteWorkouts(selected);
          } catch (e) {
            dialog('Could not delete', e instanceof Error ? e.message : String(e));
          }
          stopSelect();
        },
      },
    ]);
  };

  const renderItem = useCallback(
    ({ item }: { item: WorkoutListItem }) => (
      <LogRow
        item={item}
        selected={selected.includes(item.id)}
        selecting={selecting}
        pb={pbs.get(item.id)}
        onPress={() => onPress(item)}
        onLongPress={() => (selecting ? toggle(item.id) : startSelect(item.id))}
      />
    ),
    [selected, selecting, pbs, onPress, toggle, startSelect],
  );

  const renderHeader = useCallback(
    ({ section }: { section: MonthSection }) => (
      <View style={{ paddingTop: spacing.lg, paddingBottom: spacing.sm, backgroundColor: t.bg }}>
        <Text size="lg" weight="700">
          {section.title}
        </Text>
        <Text size="sm" tone="dim">
          {`${formatDistance(section.metres)} in ${section.sessions} ${section.sessions === 1 ? 'session' : 'sessions'}, ${formatDuration(section.durationMs, { tenths: false })}`}
        </Text>
      </View>
    ),
    [t.bg],
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const filterCount = (kind !== 'all' ? 1 : 0) + (range !== 'all' ? 1 : 0) + (showSim ? 0 : 1);
  const filtersActive = filterCount > 0 || !!search;

  return (
    <Screen scroll={false} padded={false}>
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md }}>
        <ScreenTitle
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <IconButton
                icon={filtering || filtersActive ? 'search' : 'search-outline'}
                label={`Search and filter${filterCount ? `, ${filterCount} on` : ''}`}
                color={filtering || filtersActive ? t.accent : t.text}
                onPress={() => setFiltering((v) => !v)}
              />
              <Button title={selecting ? 'Done' : 'Select'} variant="ghost" small onPress={() => (selecting ? stopSelect() : startSelect())} style={{ marginRight: -spacing.md }} />
            </View>
          }>
          Logbook
        </ScreenTitle>
        {otherMachines ? (
          <Segmented
            value={machine}
            onChange={setMachine}
            options={[
              { value: 'rower', label: 'Row' },
              { value: 'skierg', label: 'Ski' },
              { value: 'bikeerg', label: 'Bike' },
            ]}
          />
        ) : null}
        {filtering ? (
          <View style={{ gap: spacing.sm }}>
            <Field value={query} onChangeText={setQuery} placeholder="Search title, notes or tags" autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search" />
            <Segmented
              value={kind}
              onChange={setKind}
              options={[
                { value: 'all', label: 'All types' },
                { value: 'distance', label: 'Distance' },
                { value: 'time', label: 'Time' },
                { value: 'intervals', label: 'Intervals' },
                { value: 'other', label: 'Other' },
              ]}
            />
            <Segmented
              value={range}
              onChange={setRange}
              options={[
                { value: 'all', label: 'Any date' },
                { value: '7d', label: '7 days' },
                { value: '30d', label: '30 days' },
                { value: 'season', label: 'Season' },
                { value: 'year', label: 'This year' },
              ]}
            />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Chip label="Hide simulator" selected={!showSim} onPress={() => setShowSim((v) => !v)} />
              {filtersActive ? (
                <Button
                  title="Clear"
                  small
                  variant="ghost"
                  onPress={() => {
                    setQuery('');
                    setKind('all');
                    setRange('all');
                    setShowSim(true);
                  }}
                />
              ) : null}
            </View>
          </View>
        ) : filtersActive ? (
          <Text size="sm" tone="dim">
            Showing {filtered.length} of {items?.length ?? 0} workouts
          </Text>
        ) : null}
        {selecting ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text size="sm" tone="dim" style={{ flex: 1 }}>
              {selected.length === 0 ? 'Tap workouts to select them' : `${selected.length} selected`}
            </Text>
            <Button title="Compare" small variant="secondary" disabled={selected.length !== 2} onPress={() => {
              const [a, b] = selected;
              stopSelect();
              router.push(`/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`);
            }} />
            <Button title="Delete" small variant="danger" disabled={selected.length === 0} onPress={bulkDelete} />
          </View>
        ) : null}
      </View>
      {items === null ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={t.accent} />
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(w) => w.id}
          renderItem={renderItem}
          renderSectionHeader={renderHeader}
          stickySectionHeadersEnabled
          extraData={selected}
          onEndReached={() => setCount((c) => (c < filtered.length ? c + PAGE : c))}
          onEndReachedThreshold={0.6}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, flexGrow: 1, width: '100%', maxWidth: 720, alignSelf: 'center' }}
          ItemSeparatorComponent={() => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.border }} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.accent} />}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            error ? (
              <EmptyState title="Could not load workouts" detail={error} action={<Button title="Retry" onPress={load} />} />
            ) : filtersActive || items.length > 0 ? (
              <EmptyState title="No workouts" detail="Nothing matches these filters. Try another machine, date range or search." />
            ) : (
              <EmptyState
                title="No workouts yet"
                detail="Every piece you row is saved here automatically, with full stroke-by-stroke analysis. Head to the Row tab to connect your PM5 or try the simulator."
                action={<Button title="Go to Row" onPress={() => router.navigate('/')} />}
              />
            )
          }
        />
      )}
    </Screen>
  );
}

const LogRow = React.memo(function LogRow({
  item,
  selected,
  selecting,
  pb,
  onPress,
  onLongPress,
}: {
  item: WorkoutListItem;
  selected: boolean;
  selecting: boolean;
  pb?: string[];
  onPress: () => void;
  onLongPress: () => void;
}) {
  const t = useTheme();
  const isTime = bladeFor(item).pattern === 'band';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${item.title}, ${formatDate(item.startedAt)}, ${formatDistance(item.distanceM)} in ${formatDuration(item.elapsedMs)}, pace ${formatPace(item.avgPaceMsPer500, item.machineType)}`}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 72, paddingVertical: spacing.md, opacity: pressed ? 0.7 : 1 })}>
      {selecting ? <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={selected ? t.accent : t.textFaint} /> : <Blade {...bladeFor(item)} width={56} />}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>
            {item.title}
          </Text>
          {pb?.length ? <Badge label="PB" color={t.good} /> : null}
        </View>
        <Text size="sm" tone="dim" numberOfLines={1}>
          {item.simulated ? 'Simulator, ' : ''}
          {formatDate(item.startedAt)}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text size="xl" weight="800" style={{ fontVariant: ['tabular-nums'], lineHeight: 30 }}>
          {isTime ? formatDistance(item.distanceM) : formatDuration(item.elapsedMs)}
        </Text>
        <Text size="sm" tone="dim" style={{ fontVariant: ['tabular-nums'] }}>
          {`${formatPace(item.avgPaceMsPer500, item.machineType)} ${paceUnit(item.machineType)}`}
        </Text>
      </View>
    </Pressable>
  );
});
