import type { PmWorkoutType, WorkoutPlan } from '@/core/types';

export type BladePattern = 'plain' | 'tip' | 'band' | 'chevrons';
export interface BladeSpec {
  pattern: BladePattern;
  /** Chevrons, 1 to 4. */
  count?: number;
}

/** How a workout's blade is painted: plain = just row, tip = set distance or calories, band = set time, chevrons = intervals. */
export function bladeFor(w: { plan?: WorkoutPlan | null; workoutType?: PmWorkoutType; title?: string }): BladeSpec {
  const kind = w.plan?.kind;
  const type = w.workoutType ?? 'unknown';
  if (kind === 'intervals' || (!kind && type.includes('interval'))) {
    const reps = w.plan?.repeatForever ? 4 : (w.plan?.intervals?.length ?? Number(/^(\d+)\s*x/i.exec(w.title ?? '')?.[1] ?? 3));
    return { pattern: 'chevrons', count: Math.max(1, Math.min(4, reps)) };
  }
  if (kind === 'single-time' || (!kind && type.startsWith('fixed-time'))) return { pattern: 'band' };
  if (kind === 'single-distance' || kind === 'single-calorie' || (!kind && type.startsWith('fixed-'))) return { pattern: 'tip' };
  return { pattern: 'plain' };
}
