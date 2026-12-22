/** Shared UI kit (see DESIGN.md). Screens build from these so the app looks like one thing. */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Switch,
  Text as RNText,
  TextProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Blade } from './Blade';
import { font, radius, spacing, useTheme, type FontFace } from './theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const PRESS_TRANSITION = { transitionDuration: 120, transitionTimingFunction: 'ease-out' as const };
/** Tells section titles they are inside a panel, which already has its own padding. */
const InCard = createContext(false);
/** Lets a Toggle in a Row announce the row's label to screen readers. */
const RowLabel = createContext<string | undefined>(undefined);

type Tone = 'default' | 'dim' | 'faint' | 'accent' | 'good' | 'warn' | 'bad';

export function Text({
  tone = 'default',
  size = 'md',
  weight,
  style,
  ...rest
}: TextProps & { tone?: Tone; size?: keyof typeof font.size; weight?: TextStyle['fontWeight'] }) {
  const t = useTheme();
  const w = Number(weight ?? 400);
  // Large heavy text is the display voice: titles and numbers.
  const face: FontFace = (size === 'xl' || size === 'xxl' || size === 'huge') && w >= 600 ? font.display : w >= 700 ? font.bold : w >= 600 ? font.semibold : font.regular;
  const color = {
    default: t.text,
    dim: t.textDim,
    faint: t.textFaint,
    accent: t.accent,
    good: t.good,
    warn: t.warn,
    bad: t.bad,
  }[tone];
  return <RNText {...rest} style={[{ color, fontSize: font.size[size], fontFamily: face }, style]} />;
}

/** Page wrapper: themed background, safe area, optional scroll. */
export function Screen({
  children,
  scroll = true,
  padded = true,
  edges = ['top', 'left', 'right'],
  style,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const pad = padded ? { padding: spacing.lg, gap: spacing.lg } : null;
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: t.bg }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[pad, { paddingBottom: 48, width: '100%', maxWidth: 720, alignSelf: 'center' }, style]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, pad, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/** Large title at the top of a tab. */
export function ScreenTitle({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 }}>
      <Text accessibilityRole="header" size="xxl" weight="800" numberOfLines={1} style={{ flex: 1, lineHeight: 50 }}>
        {children}
      </Text>
      {right}
    </View>
  );
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const t = useTheme();
  const [down, setDown] = useState(false);
  const base: ViewStyle = {
    backgroundColor: t.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    padding: spacing.lg,
    gap: spacing.md,
  };
  const body = <InCard.Provider value={true}>{children}</InCard.Provider>;
  if (onPress) {
    return (
      <AnimatedPressable
        accessibilityRole="button"
        onPress={onPress}
        onPressIn={() => setDown(true)}
        onPressOut={() => setDown(false)}
        style={[base, { opacity: down ? 0.75 : 1, transform: [{ scale: down ? 0.985 : 1 }], transitionProperty: ['opacity', 'transform'], ...PRESS_TRANSITION }, style]}>
        {body}
      </AnimatedPressable>
    );
  }
  return <View style={[base, style]}>{body}</View>;
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  const inCard = useContext(InCard);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginTop: inCard ? 0 : spacing.md, marginBottom: inCard ? 0 : -spacing.sm }}>
      <Text accessibilityRole="header" size="lg" weight="700" style={{ flexShrink: 1 }}>
        {children}
      </Text>
      {right}
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  small,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const [down, setDown] = useState(false);
  const bg = { primary: t.accent, secondary: t.surfaceAlt, ghost: 'transparent', danger: t.bad }[variant];
  const fg = { primary: t.accentText, secondary: t.text, ghost: t.accent, danger: t.bg }[variant];
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      style={[
        {
          backgroundColor: bg,
          borderRadius: radius.md,
          borderCurve: 'continuous',
          paddingVertical: small ? spacing.sm : spacing.md,
          paddingHorizontal: small ? spacing.md : spacing.lg,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: spacing.sm,
          opacity: disabled ? 0.45 : down ? 0.8 : 1,
          transform: [{ scale: down && !disabled ? 0.97 : 1 }],
          transitionProperty: ['opacity', 'transform'],
          ...PRESS_TRANSITION,
          minHeight: small ? 44 : 52,
        },
        style,
      ]}>
      {loading ? <ActivityIndicator color={fg} /> : null}
      <RNText numberOfLines={2} style={{ color: fg, fontFamily: font.bold, fontSize: small ? font.size.sm : font.size.md, textAlign: 'center', flexShrink: 1 }}>{title}</RNText>
    </AnimatedPressable>
  );
}

/** Label + big tabular number + optional unit. The basic metric tile. */
export function Stat({
  label,
  value,
  unit,
  size = 'xl',
  tone = 'default',
  align = 'left',
  style,
}: {
  label: string;
  value: string;
  unit?: string;
  size?: keyof typeof font.size;
  tone?: Tone;
  align?: 'left' | 'center';
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ alignItems: align === 'center' ? 'center' : 'flex-start' }, style]}>
      <Text size="xs" tone="dim" numberOfLines={1}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
        <Text size={size} tone={tone} weight="800" style={font.metric} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        {unit ? (
          <Text size="xs" tone="dim">
            {unit}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** An on/off choice that stands alone, such as a filter. For one-of-several, use Segmented. */
export function Chip({ label, selected, onPress, color }: { label: string; selected?: boolean; onPress?: () => void; color?: string }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => ({
        minHeight: 44,
        justifyContent: 'center',
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        borderCurve: 'continuous',
        backgroundColor: selected ? (color ?? t.accent) : t.surfaceAlt,
        opacity: pressed ? 0.8 : 1,
      })}>
      <Text size="sm" weight="600" style={{ color: selected ? (color ? t.bg : t.accentText) : t.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** One of several. A single joined control; it scrolls sideways when the choices do not fit. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const t = useTheme();
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // Inside a card the choice is a detail, so it stays quieter than the page's main action.
  const quiet = useContext(InCard);
  // Keeps the chosen option on screen, both at first and when it changes.
  const left = useRef(new Map<T, number>());
  const reveal = (v: T, animated: boolean) => {
    const x = left.current.get(v);
    if (x != null) scroller.current?.scrollTo({ x: Math.max(0, x - 48), animated });
  };
  const reduceMotion = useReducedMotion();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => reveal(value, !reduceMotion), [value]);
  return (
    <View style={{ backgroundColor: t.surfaceAlt, borderRadius: radius.md, borderCurve: 'continuous', overflow: 'hidden' }}>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 4 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => onChange(o.value)}
              onLayout={(e) => {
                left.current.set(o.value, e.nativeEvent.layout.x);
                if (on) reveal(o.value, false);
              }}
              style={({ pressed }) => ({
                flexGrow: 1,
                minHeight: 40,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: spacing.md,
                borderRadius: radius.md - 3,
                backgroundColor: on ? (quiet ? t.text : t.accent) : 'transparent',
                opacity: pressed && !on ? 0.6 : 1,
              })}>
              <Text size="sm" weight={on ? '700' : '600'} numberOfLines={1} style={{ color: on ? (quiet ? t.bg : t.accentText) : t.text }}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Settings-style row: label (+ hint) on the left, control/value on the right. */
export function Row({
  label,
  hint,
  right,
  onPress,
}: {
  label: string;
  hint?: string;
  right?: React.ReactNode;
  onPress?: () => void;
}) {
  const [down, setDown] = useState(false);
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 }}>
      <View style={{ flex: 1 }}>
        <Text>{label}</Text>
        {hint ? (
          <Text size="sm" tone="dim">
            {hint}
          </Text>
        ) : null}
      </View>
      <RowLabel.Provider value={label}>{right}</RowLabel.Provider>
    </View>
  );
  if (!onPress) return body;
  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      style={{ opacity: down ? 0.7 : 1, transform: [{ scale: down ? 0.99 : 1 }], transitionProperty: ['opacity', 'transform'], ...PRESS_TRANSITION }}>
      {body}
    </AnimatedPressable>
  );
}

export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  const label = useContext(RowLabel);
  // react-native-web paints the 'on' thumb its own teal unless told otherwise.
  const web = { activeThumbColor: t.accentText } as object;
  return <Switch {...web} accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: t.accent, false: t.border }} thumbColor={value ? t.accentText : t.text} ios_backgroundColor={t.border} />;
}

export function Divider() {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.border }} />;
}

export function EmptyState({ title, detail, action }: { title: string; detail?: string; action?: React.ReactNode }) {
  return (
    <View style={{ paddingVertical: spacing.xxl, gap: spacing.md, alignItems: 'flex-start' }}>
      <Blade pattern="plain" width={112} />
      <Text size="xl" weight="800">
        {title}
      </Text>
      {detail ? <Text tone="dim">{detail}</Text> : null}
      {action}
    </View>
  );
}
