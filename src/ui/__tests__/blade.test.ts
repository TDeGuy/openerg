import { expect, it } from 'vitest';

import type { WorkoutPlan } from '@/core/types';
import { bladeFor } from '../bladePattern';

it('paints the blade from the kind of piece', () => {
  const plan = (p: Partial<WorkoutPlan>) => ({ plan: { id: 'x', name: '', ...p } as WorkoutPlan });
  expect(bladeFor(plan({ kind: 'just-row' })).pattern).toBe('plain');
  expect(bladeFor(plan({ kind: 'single-distance', value: 2000 })).pattern).toBe('tip');
  expect(bladeFor(plan({ kind: 'single-time' })).pattern).toBe('band');
  expect(bladeFor(plan({ kind: 'intervals', intervals: Array(8).fill({ type: 'time', value: 1 }) }))).toEqual({ pattern: 'chevrons', count: 4 });
  // Imported or set on the monitor: no plan, only the PM type and title.
  expect(bladeFor({ workoutType: 'fixed-distance-interval', title: '2 x 500m' })).toEqual({ pattern: 'chevrons', count: 2 });
  expect(bladeFor({ workoutType: 'fixed-time-splits' }).pattern).toBe('band');
  expect(bladeFor({ workoutType: 'just-row-splits' }).pattern).toBe('plain');
});
