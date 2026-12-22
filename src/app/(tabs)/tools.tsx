import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { NavRow } from '@/components/analysis/ui';
import { TOOLS } from '@/components/tools/calculators';
import { Divider, Screen, ScreenTitle } from '@/ui/kit';
import { spacing } from '@/ui/theme';

export default function ToolsScreen() {
  return (
    <Screen>
      <ScreenTitle>Tools</ScreenTitle>
      <View>
        {TOOLS.map((x, i) => (
          <React.Fragment key={x.id}>
            {i ? <Divider /> : null}
            <View style={{ paddingVertical: spacing.sm }}>
              <NavRow label={x.title} hint={x.hint} onPress={() => router.push(`/tool/${x.id}`)} />
            </View>
          </React.Fragment>
        ))}
      </View>
    </Screen>
  );
}
