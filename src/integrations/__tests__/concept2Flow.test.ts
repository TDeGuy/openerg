/** The whole Concept2 path against a stand-in server that is as strict as the documented one. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const kvData = new Map<string, string>();
vi.mock('@/storage/kv', () => ({ kv: { getItem: async (k: string) => kvData.get(k) ?? null, setItem: async (k: string, v: string) => void kvData.set(k, v) } }));
const browser = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock('expo-web-browser', () => ({ openAuthSessionAsync: browser.open }));

import type { WorkoutRecord } from '@/core/types';
import { useSettings } from '@/storage/settings';
import { newState } from '../oauth';
import { useIntegrations } from '../store';
import { autoUpload, connectC2Token, connectService, finishSignIn, isConnected, retryFailed, uploadWorkout } from '../upload';

const REGISTERED = 'openerg://oauth/concept2';
let posted: Record<string, unknown>[] = [];
let mode: 'ok' | 'offline' | 'expired' = 'ok';

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const badNumbers = (v: unknown): boolean => (typeof v === 'number' ? !Number.isInteger(v) : v === null || (typeof v === 'object' && Object.values(v as object).some(badNumbers)));

/** The approve page: refuses any callback but the registered one, and returns with three slashes. */
function approve(url: string, extra = '') {
  const q = new URL(url).searchParams;
  if (q.get('redirect_uri') !== REGISTERED) return { type: 'cancel' };
  return { type: 'success', url: `openerg:///oauth/concept2?code=good${extra}` };
}

async function server(url: string, init: RequestInit = {}) {
  if (mode === 'offline') throw new TypeError('Network request failed');
  const auth = (init.headers as Record<string, string>)?.Authorization;
  if (url.endsWith('/oauth/access_token')) {
    const b = new URLSearchParams(String(init.body));
    if (b.get('client_secret') !== 'sec') return reply(401, { error: 'invalid_credentials' });
    if (b.get('code') !== 'good' || b.get('redirect_uri') !== REGISTERED) return reply(400, { error: 'invalid_request' });
    return reply(200, { access_token: 'tok', refresh_token: 'ref', expires_in: 604800, token_type: 'Bearer' });
  }
  if (mode === 'expired' || (auth !== 'Bearer tok' && auth !== 'Bearer personal')) return reply(401, { message: 'Invalid access token' });
  if (url.endsWith('/api/users/me')) return reply(200, { data: { id: 1 } });
  const body = JSON.parse(String(init.body)) as Record<string, unknown>;
  if (badNumbers(body)) return reply(422, { errors: { body: ['must be an integer'] } });
  posted.push(body);
  return reply(201, { data: { id: 42 } });
}

const record = (id: string) =>
  ({
    id, startedAt: 0, endedAt: Date.UTC(2026, 11, 22), machineType: 'rower', title: '', notes: '', workoutType: 'fixed-distance-interval', elapsedMs: 240_049, distanceM: 1000.4,
    avgStrokeRate: 24.4, avgHeartRate: null, maxHeartRate: null, calories: 60.2, strokeCount: 2, avgDragFactor: 120.6, totalRestMs: 60_000, plan: null, ergName: 'PM5', heartRate: [], coxCalls: [],
    splits: [0, 1].map((index) => ({ index, type: 'distance', splitTimeMs: 120_024.5, splitDistanceM: 500.3, restTimeMs: 30_000, restDistanceM: 3.4, avgStrokeRate: 24.2, avgHeartRate: null, calories: 30.1 })),
    strokes: [{ strokeNumber: 1, elapsedMs: 2_345, distanceM: 10.27, paceMsPer500: 120_123, watts: 200, strokeRate: NaN, heartRate: null, intervalCount: 0, forceCurve: [] }],
  }) as unknown as WorkoutRecord;

beforeEach(async () => {
  posted = [];
  mode = 'ok';
  vi.stubGlobal('fetch', vi.fn(server));
  await useIntegrations.getState().load();
  useIntegrations.setState({ uploads: {}, alert: null, c2Env: 'dev', concept2: { clientId: 'cid', clientSecret: 'sec', tokens: null } });
  const { settings } = useSettings.getState();
  useSettings.setState({ settings: { ...settings, uploads: { strava: 'never', concept2: 'always' } } });
});
afterEach(() => vi.unstubAllGlobals());

describe('concept2 sign-in', () => {
  it('works on a phone, which has no crypto global', () => {
    vi.stubGlobal('crypto', undefined);
    vi.stubGlobal('expo', { uuidv4: () => '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d' });
    expect(newState()).toBe('9b1deb4d3b7d4bad9bdd2b0d7b3dcb6d');
  });
  it('sends the registered callback and accepts the three-slash return, then uploads valid numbers', async () => {
    browser.open.mockImplementation(async (url: string) => approve(url));
    await connectService('concept2');
    expect('openerg:///oauth/concept2'.startsWith(browser.open.mock.lastCall![1])).toBe(true);
    await autoUpload(record('a'));
    expect(useIntegrations.getState().uploads.a.concept2).toMatchObject({ state: 'done', remoteId: '42' });
    expect(posted[0]).toMatchObject({ distance: 1000, time: 2400, rest_distance: 6 });
  });
  it('shares one result when the browser session and the /oauth screen both get the link', async () => {
    browser.open.mockImplementation(async (url: string) => {
      const res = approve(url);
      void finishSignIn('concept2', { code: 'good' });
      return res;
    });
    await connectService('concept2');
    expect(isConnected('concept2')).toBe(true);
  });
  it('still connects when the session reports dismissed first', async () => {
    browser.open.mockImplementation(async () => {
      setTimeout(() => void finishSignIn('concept2', { code: 'good' }), 200);
      return { type: 'dismiss' };
    });
    await connectService('concept2');
    expect(isConnected('concept2')).toBe(true);
  });
  it('ignores a callback nobody asked for', async () => {
    await expect(finishSignIn('concept2', { code: 'stranger' })).rejects.toThrow(/expired/);
    expect(isConnected('concept2')).toBe(false);
  });
  it('accepts a good pasted token and refuses a bad one', async () => {
    await expect(connectC2Token('nope')).rejects.toThrow(/did not accept/);
    await connectC2Token(' Bearer personal ');
    await uploadWorkout(record('p'), 'concept2');
    expect(posted).toHaveLength(1);
  });
});

describe('concept2 failures', () => {
  it('keeps an offline workout and sends it later', async () => {
    await connectC2Token('personal');
    mode = 'offline';
    await autoUpload(record('b'));
    expect(useIntegrations.getState().uploads.b.concept2).toMatchObject({ state: 'failed', retry: true });
    mode = 'ok';
    await retryFailed(async (id) => record(id));
    expect(useIntegrations.getState().uploads.b.concept2?.state).toBe('done');
  });
  it('does not ask to reconnect when a token refresh fails for lack of signal', async () => {
    useIntegrations.setState({ concept2: { clientId: 'cid', clientSecret: 'sec', tokens: { accessToken: 'old', refreshToken: 'ref', expiresAt: 0 } } });
    mode = 'offline';
    await uploadWorkout(record('d'), 'concept2');
    expect(useIntegrations.getState().uploads.d.concept2).toMatchObject({ state: 'failed', retry: true });
    expect(useIntegrations.getState().alert?.kind).toBe('upload-failed');
  });
  it('asks to reconnect when the sign-in is no longer valid', async () => {
    await connectC2Token('personal');
    mode = 'expired';
    await uploadWorkout(record('c'), 'concept2');
    expect(useIntegrations.getState().alert).toMatchObject({ service: 'concept2', kind: 'reconnect' });
  });
});
