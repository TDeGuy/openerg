/** Concept2 Logbook: OAuth + result upload (https://log.concept2.com/developers/documentation). */
import type { AthleteProfile, PmWorkoutType, SplitSummary, WorkoutRecord } from '@/core/types';
import { pad2 } from '@/core/units';
import { formBody, postForm, type Tokens } from './oauth';

export type C2Env = 'dev' | 'production';
/**
 * Must equal the callback registered with Concept2, character for character.
 * Concept2 sends people back to `openerg:///oauth/concept2` (three slashes) whatever was registered; asking for that
 * spelling is refused. So send this one and accept either on the way back (see CALLBACK_PREFIX in upload.ts).
 */
export const C2_REDIRECT = 'openerg://oauth/concept2';
const SCOPE = 'results:write';
export const C2_HOST: Record<C2Env, string> = { production: 'https://log.concept2.com', dev: 'https://log-dev.concept2.com' };

export function c2AuthUrl(env: C2Env, clientId: string, state: string): string {
  return `${C2_HOST[env]}/oauth/authorize?${formBody({ client_id: clientId, scope: SCOPE, response_type: 'code', redirect_uri: C2_REDIRECT, state })}`;
}

function toTokens(j: Record<string, unknown>, now: number): Tokens {
  if (typeof j.access_token !== 'string' || typeof j.refresh_token !== 'string') throw new Error('Concept2 returned no tokens.');
  return { accessToken: j.access_token, refreshToken: j.refresh_token, expiresAt: now + Number(j.expires_in) * 1000 };
}

export async function c2Exchange(env: C2Env, id: string, secret: string, code: string, now = Date.now()): Promise<Tokens> {
  const j = await postForm(`${C2_HOST[env]}/oauth/access_token`, {
    client_id: id, client_secret: secret, grant_type: 'authorization_code', scope: SCOPE, code, redirect_uri: C2_REDIRECT,
  });
  return toTokens(j, now);
}

/** Refresh tokens are single-use: each refresh returns a new pair. */
export async function c2Refresh(env: C2Env, id: string, secret: string, refreshToken: string, now = Date.now()): Promise<Tokens> {
  const j = await postForm(`${C2_HOST[env]}/oauth/access_token`, {
    client_id: id, client_secret: secret, grant_type: 'refresh_token', scope: SCOPE, refresh_token: refreshToken,
  });
  return toTokens(j, now);
}

const WORKOUT_TYPE: Record<PmWorkoutType, string> = {
  'just-row-no-splits': 'JustRow',
  'just-row-splits': 'JustRow',
  'fixed-distance-no-splits': 'FixedDistanceSplits',
  'fixed-distance-splits': 'FixedDistanceSplits',
  'fixed-time-no-splits': 'FixedTimeSplits',
  'fixed-time-splits': 'FixedTimeSplits',
  'fixed-time-interval': 'FixedTimeInterval',
  'fixed-distance-interval': 'FixedDistanceInterval',
  'variable-interval': 'VariableInterval',
  'variable-undefined-rest-interval': 'VariableIntervalUndefinedRest',
  'fixed-calorie': 'FixedCalorie',
  'fixed-watt-minutes': 'FixedWattMinute',
  'fixed-calorie-interval': 'FixedCalorieInterval',
  unknown: 'unknown',
};

const MACHINE = { rower: 'rower', skierg: 'skierg', bikeerg: 'bike' } as const;
// One decimal, string or null where an integer belongs makes Concept2 refuse the whole workout.
const whole = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0);
const tenths = (ms: number) => whole(ms / 100);
const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0);

/** "yyyy-mm-dd hh:mm:ss" in the phone's local time (sent together with `timezone`). */
export function c2Date(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/** Concept2 lightweight limits: men 75 kg, women 61.5 kg. Unknown profile defaults to heavyweight. */
export function weightClass(profile: Pick<AthleteProfile, 'sex' | 'weightKg'>): 'H' | 'L' {
  if (!profile.weightKg) return 'H';
  return profile.weightKg <= (profile.sex === 'female' ? 61.5 : 75) ? 'L' : 'H';
}

function intervalType(s: SplitSummary, wt: PmWorkoutType): 'time' | 'distance' | 'calorie' | 'wattminute' {
  if (s.type.startsWith('time')) return 'time';
  if (s.type.startsWith('distance')) return 'distance';
  if (s.type.startsWith('calorie')) return 'calorie';
  if (s.type.startsWith('watt')) return 'wattminute';
  return wt.includes('time') ? 'time' : wt.includes('calorie') ? 'calorie' : 'distance';
}

const isRest = (s: SplitSummary) => s.type === 'rest' || s.type === 'rest-undefined';
const hr = (avg: number | null | undefined) => (avg && avg > 0 ? { average: Math.round(avg) } : undefined);

/** Pure: WorkoutRecord -> body for POST /api/users/me/results. Undefined fields drop out in JSON. */
export function buildC2Result(record: WorkoutRecord, profile: Pick<AthleteProfile, 'sex' | 'weightKg'>, timezone?: string) {
  const interval = record.workoutType.includes('interval') || record.splits.some((s) => s.restTimeMs > 0);
  const work = record.splits.filter((s) => !isRest(s)).sort((a, b) => a.index - b.index);
  const variable = record.workoutType.startsWith('variable');
  const bike = record.machineType === 'bikeerg';
  const heartRate = {
    ...hr(record.avgHeartRate),
    ...(record.maxHeartRate ? { max: Math.round(record.maxHeartRate) } : {}),
  };

  const body: Record<string, unknown> = {
    type: MACHINE[record.machineType],
    date: c2Date(record.endedAt),
    timezone,
    distance: interval && work.length ? sum(work.map((s) => whole(s.splitDistanceM))) : whole(record.distanceM),
    time: interval && work.length ? sum(work.map((s) => tenths(s.splitTimeMs))) : tenths(record.elapsedMs),
    workout_type: WORKOUT_TYPE[record.workoutType] ?? 'unknown',
    comments: record.notes ? record.notes.replace(/\r?\n/g, '\r\n') : undefined,
    stroke_rate: record.avgStrokeRate > 0 ? Math.round(record.avgStrokeRate) : undefined,
    stroke_count: record.strokeCount > 0 ? record.strokeCount : undefined,
    calories_total: record.calories > 0 ? Math.round(record.calories) : undefined,
    drag_factor: record.avgDragFactor > 0 ? Math.round(record.avgDragFactor) : undefined,
    heart_rate: Object.keys(heartRate).length ? heartRate : undefined,
    // The erg serial number is not sent: it identifies the device and Concept2 does not need it.
    metadata: record.ergName ? { device: record.ergName } : undefined,
  };
  if (record.machineType === 'rower') body.weight_class = weightClass(profile);

  if (interval && work.length) {
    body.rest_time = tenths(record.totalRestMs);
    body.rest_distance = sum(work.map((s) => whole(s.restDistanceM)));
    body.workout = {
      intervals: work.map((s) => ({
        type: intervalType(s, record.workoutType),
        distance: whole(s.splitDistanceM),
        time: tenths(s.splitTimeMs),
        rest_time: tenths(s.restTimeMs),
        rest_distance: variable && s.restDistanceM > 0 ? Math.round(s.restDistanceM) : undefined,
        stroke_rate: s.avgStrokeRate > 0 ? Math.round(s.avgStrokeRate) : undefined,
        calories_total: s.calories > 0 ? Math.round(s.calories) : undefined,
        heart_rate: hr(s.avgHeartRate),
      })),
    };
  } else if (work.length > 1) {
    body.workout = {
      splits: work.map((s) => ({
        distance: whole(s.splitDistanceM),
        time: tenths(s.splitTimeMs),
        stroke_rate: s.avgStrokeRate > 0 ? Math.round(s.avgStrokeRate) : undefined,
        calories_total: s.calories > 0 ? Math.round(s.calories) : undefined,
        heart_rate: hr(s.avgHeartRate),
      })),
    };
  }

  // The PM restarts stroke time/distance at 0 for each interval, which is what the API expects.
  const strokes = record.strokes.filter((s) => s.paceMsPer500 > 0);
  if (strokes.length) {
    body.stroke_data = strokes.map((s) => ({
      t: tenths(s.elapsedMs),
      d: whole(s.distanceM * 10),
      p: tenths(s.paceMsPer500 * (bike ? 2 : 1)), // API: per 1000 m for BikeErg
      spm: whole(s.strokeRate),
      hr: s.heartRate && s.heartRate > 0 ? Math.round(s.heartRate) : undefined,
    }));
  }
  return body;
}

/** `retry`: sending the same workout again later can work. `auth`: the sign-in is no longer valid. */
export class UploadError extends Error {
  constructor(message: string, readonly kind: 'offline' | 'retry' | 'auth' | 'rejected') {
    super(message);
  }
}

async function call(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new UploadError('No connection to Concept2. The workout is saved here and can be sent later.', 'offline');
  }
}

const headers = (token: string) => ({ Authorization: `Bearer ${token}`, Accept: 'application/vnd.c2logbook.v1+json' });

/** Checks a token pasted from the Logbook. Only 401 means it is wrong: it may lack permission to read the profile. */
export async function c2CheckToken(env: C2Env, token: string): Promise<void> {
  const res = await call(`${C2_HOST[env]}/api/users/me`, { headers: headers(token) });
  if (res.status === 401) throw new UploadError('Concept2 did not accept this token. Copy it again, and check that Server matches the site it came from.', 'auth');
  if (res.status >= 500) throw new UploadError(`Concept2 is having trouble (${res.status}). Try again later.`, 'retry');
}

/** Posts the result. 409 (same date/time/distance already logged) counts as success. Returns the result id if given. */
export async function c2Post(env: C2Env, accessToken: string, body: unknown): Promise<string | null> {
  const res = await call(`${C2_HOST[env]}/api/users/me/results`, {
    method: 'POST',
    headers: { ...headers(accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 409) return null;
  const j = (await res.json().catch(() => ({}))) as { data?: { id?: number | string }; message?: string; errors?: Record<string, string[]> };
  if (res.ok) return j.data?.id != null ? String(j.data.id) : null;
  if (res.status === 401) throw new UploadError('Concept2 sign-in is no longer valid. Connect again.', 'auth');
  if (res.status === 403) throw new UploadError('Concept2 refused permission to add workouts (403). On the real logbook, Concept2 must approve the app first.', 'rejected');
  if (res.status >= 500 || res.status === 429) throw new UploadError(`Concept2 is having trouble (${res.status}). The workout can be sent later.`, 'retry');
  const detail = j.errors ? Object.entries(j.errors).map(([k, v]) => `${k}: ${[v].flat().join(' ')}`).join('; ') : (j.message ?? '');
  throw new UploadError(`Concept2 rejected the workout (${res.status}). ${detail.slice(0, 240)}`.trim(), 'rejected');
}
