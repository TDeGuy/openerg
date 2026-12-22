import { router, Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';

import { TOOLS } from '@/components/tools/calculators';
import { Button, EmptyState, Screen } from '@/ui/kit';

export default function ToolScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tool = TOOLS.find((x) => x.id === id);
  return (
    <Screen edges={['left', 'right']}>
      <Stack.Screen options={{ title: tool?.title ?? 'Tools' }} />
      {tool ? <tool.Body /> : <EmptyState title="No such tool" action={<Button title="All tools" onPress={() => router.replace('/tools')} />} />}
    </Screen>
  );
}
