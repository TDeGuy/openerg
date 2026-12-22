import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { createVoice, coxFor, sampleCalls } from '@/coach';
import { wantsDuck } from '@/coach/voice';
import { describeFlag, FLAG_COPY } from '@/analysis';
import { Field, Stepper } from '@/components/analysis/ui';
import type { CoxswainSettings, TechniqueFlag } from '@/core/types';
import { useSettings } from '@/storage/settings';
import { Button, Card, Divider, Row, Screen, SectionTitle, Segmented, Text, Toggle } from '@/ui/kit';
import { spacing, useTheme } from '@/ui/theme';

type Voice = { id: string; name: string; language: string };

export default function CoxswainSettingsScreen() {
  const t = useTheme();
  const cox = useSettings((s) => s.settings.coxswain);
  const updateCoxswain = useSettings((s) => s.updateCoxswain);
  const voice = useMemo(() => createVoice(), []);
  const [voices, setVoices] = useState<Voice[] | null>(null);
  const [voiceQuery, setVoiceQuery] = useState('');
  const sampleIdx = useRef(0);

  useEffect(() => {
    let alive = true;
    voice
      .listVoices()
      .then((v) => alive && setVoices(v))
      .catch(() => alive && setVoices([]));
    return () => {
      alive = false;
      voice.stop();
    };
  }, [voice]);

  const set = (patch: Partial<CoxswainSettings>) => updateCoxswain(patch);

  const preview = () => {
    const lines = sampleCalls(coxFor(null, cox).personality);
    if (lines.length === 0) return;
    const text = lines[sampleIdx.current++ % lines.length];
    const call = { id: `preview-${Date.now()}`, elapsedMs: 0, text, category: 'motivation' as const, priority: 2 as const };
    const s = { ...cox, voiceEnabled: true, enabled: true };
    voice.stop();
    voice.speak(call, s);
  };

  // shortcut: plain substring filter capped at 40 rows; upgrade to a sectioned picker if voice lists get unwieldy.
  const shownVoices = useMemo(() => {
    const q = voiceQuery.trim().toLowerCase();
    return (voices ?? []).filter((v) => !q || v.name.toLowerCase().includes(q) || v.language.toLowerCase().includes(q)).slice(0, 40);
  }, [voices, voiceQuery]);
  const currentVoice = voices?.find((v) => v.id === cox.voiceId);

  const categories: { key: keyof CoxswainSettings; label: string; hint: string }[] = [
    { key: 'pacingCalls', label: 'Pacing', hint: 'Pace vs target, pace boat, plan segments' },
    { key: 'techniqueCalls', label: 'Technique', hint: 'Force-curve and rhythm feedback' },
    { key: 'motivationCalls', label: 'Motivation', hint: 'Encouragement and pushes' },
    { key: 'splitCalls', label: 'Splits', hint: 'Split times and distance milestones' },
    { key: 'rateCalls', label: 'Rate', hint: 'Stroke rate vs target' },
  ];
  const flags = Object.keys(FLAG_COPY) as TechniqueFlag[];
  const muted = cox.mutedFlags ?? [];
  const toggleFlag = (f: TechniqueFlag, on: boolean) => set({ mutedFlags: on ? muted.filter((m) => m !== f) : [...muted, f] });

  return (
    <Screen edges={['left', 'right']}>
      <Stack.Screen options={{ title: 'Coxswain' }} />
      <Card>
        <Row label="Coxswain" hint="Coaching calls while you row" right={<Toggle value={cox.enabled} onChange={(v) => set({ enabled: v })} />} />
        <Divider />
        <Row label="Speak calls" hint="Through the phone or your headphones" right={<Toggle value={cox.voiceEnabled} onChange={(v) => set({ voiceEnabled: v })} />} />
        <Divider />
        <Row label="Show calls" hint="As a banner while you row" right={<Toggle value={cox.bannerEnabled} onChange={(v) => set({ bannerEnabled: v })} />} />
        <Divider />
        <Row label="Vibrate" hint="On urgent calls only" right={<Toggle value={cox.hapticsEnabled} onChange={(v) => set({ hapticsEnabled: v })} />} />
      </Card>

      <SectionTitle>How they cox</SectionTitle>
      <Card>
        <Text size="sm" tone="dim">
          A workout can choose its own style. Tests use Race.
        </Text>
        <Segmented
          value={cox.style}
          onChange={(v) => set({ style: v })}
          options={[
            { value: 'training', label: 'Training' },
            { value: 'race', label: 'Race' },
          ]}
        />
        <Text size="sm" tone="dim">
          Training voice
        </Text>
        <Segmented
          value={cox.personality === 'race' ? 'calm' : cox.personality}
          onChange={(v) => set({ personality: v })}
          options={[
            { value: 'calm', label: 'Calm' },
            { value: 'encouraging', label: 'Encouraging' },
          ]}
        />
        <Text size="sm" tone="dim">
          How often
        </Text>
        <Segmented
          value={cox.frequency}
          onChange={(v) => set({ frequency: v })}
          options={[
            { value: 'minimal', label: 'Minimal' },
            { value: 'normal', label: 'Normal' },
            { value: 'chatty', label: 'Chatty' },
          ]}
        />
        <Text size="sm" tone="dim">
          You will hear things like “{sampleCalls(coxFor(null, cox).personality)[0] ?? ''}”
        </Text>
      </Card>

      <SectionTitle>What they call</SectionTitle>
      <Card>
        {categories.map((c, i) => (
          <React.Fragment key={c.key}>
            {i > 0 ? <Divider /> : null}
            <Row label={c.label} hint={c.hint} right={<Toggle value={Boolean(cox[c.key])} onChange={(v) => set({ [c.key]: v } as Partial<CoxswainSettings>)} />} />
          </React.Fragment>
        ))}
      </Card>

      <SectionTitle>Technique faults</SectionTitle>
      <Card>
        <Row
          label="Repeat a fault at most"
          hint="Times per piece; the last one is announced as the last"
          right={<Stepper value={cox.maxCuesPerFault} onChange={(v) => set({ maxCuesPerFault: v })} step={1} min={1} max={6} format={(v) => String(Math.round(v))} />}
        />
        {flags.map((f) => (
          <React.Fragment key={f}>
            <Divider />
            <Row label={describeFlag(f).title} right={<Toggle value={!muted.includes(f)} onChange={(on) => toggleFlag(f, on)} />} />
          </React.Fragment>
        ))}
      </Card>

      <SectionTitle>Voice</SectionTitle>
      <Card>
        <Row
          label="Lower music while the coxswain speaks"
          hint="iOS lowers other audio; Android depends on the speech engine."
          right={<Toggle value={wantsDuck(cox)} onChange={(v) => set({ duckMusic: v })} />}
        />
        <Divider />
        <Row label="Speech rate" right={<Stepper value={cox.voiceRate} onChange={(v) => set({ voiceRate: v })} step={0.1} min={0.5} max={1.5} />} />
        <Divider />
        <Row label="Pitch" right={<Stepper value={cox.voicePitch} onChange={(v) => set({ voicePitch: v })} step={0.1} min={0.5} max={2} />} />
        <Button title="Hear a call" variant="secondary" onPress={preview} />
        <Divider />
        <Text size="sm" tone="dim">
          Voice: <Text weight="700">{cox.voiceId ? (currentVoice?.name ?? cox.voiceId) : 'System default'}</Text>
        </Text>
        {voices === null ? (
          <Text tone="faint" size="sm">
            Loading voices…
          </Text>
        ) : voices.length === 0 ? (
          <Text tone="faint" size="sm">
            No extra voices are installed; the system default is used. You can add voices in your phone's accessibility / text-to-speech settings.
          </Text>
        ) : (
          <>
            <Field value={voiceQuery} onChangeText={setVoiceQuery} placeholder={`Search ${voices.length} voices (name or language, e.g. en-GB)`} autoCapitalize="none" autoCorrect={false} />
            <VoiceOption label="System default" sub="" selected={cox.voiceId == null} onPress={() => set({ voiceId: null })} color={t.accent} />
            {shownVoices.map((v) => (
              <VoiceOption key={v.id} label={v.name} sub={v.language} selected={cox.voiceId === v.id} onPress={() => set({ voiceId: v.id })} color={t.accent} />
            ))}
          </>
        )}
      </Card>
    </Screen>
  );
}

function VoiceOption({ label, sub, selected, onPress, color }: { label: string; sub: string; selected: boolean; onPress: () => void; color: string }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 }}>
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={color} />
      <View style={{ flex: 1 }}>
        <Text>{label}</Text>
        {sub ? (
          <Text size="sm" tone="dim">
            {sub}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
