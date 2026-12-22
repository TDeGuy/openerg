import React from 'react';
import { Pressable, View } from 'react-native';

import { Text } from './kit';
import { Blade } from './Blade';
import { radius, resolveThemeId, spacing, ThemeId, THEMES, useTheme } from './theme';

/** The blade rack: each kit is a blade in its own colours on its own ground. */
export function ThemePicker({ value, onChange }: { value: string; onChange: (id: ThemeId) => void }) {
  const current = useTheme();
  const selected = resolveThemeId(value);
  return (
    <View accessibilityRole="radiogroup" style={{ gap: spacing.sm }}>
      {(Object.keys(THEMES) as ThemeId[]).map((id) => {
        const { name, palette: p } = THEMES[id];
        const on = id === selected;
        return (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${name} colours`}
            onPress={() => onChange(id)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              minHeight: 68,
              paddingRight: spacing.lg,
              backgroundColor: p.bg,
              borderRadius: radius.md,
              borderCurve: 'continuous',
              borderWidth: 2,
              borderColor: on ? current.text : p.border,
              overflow: 'hidden',
            }}>
            <Blade pattern="chevrons" count={2} width={128} palette={p} />
            <Text size="xl" weight="800" style={{ flex: 1, marginLeft: spacing.lg, color: p.text }}>
              {name}
            </Text>
            {on ? (
              <Text size="sm" weight="600" style={{ color: p.text }}>
                On
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
