/** Connect / disconnect services and upload workouts. Native modules are required lazily so this stays testable. */
import type { UploadService, WorkoutRecord } from '@/core/types';
import { useSettings } from '@/storage/settings';
import { buildC2Result, c2AuthUrl, c2CheckToken, c2Exchange, c2Post, c2Refresh, UploadError, type C2Env } from './concept2';
import { checkCallback, freshTokens, newState, readCallback, TokenError, type Callback, type Tokens } from './oauth';
import { getSecret, setSecret } from './secrets';
import { setUploadStatus, useIntegrations } from './store';
import { stravaAuthUrl, stravaExchange, stravaFile, stravaRefresh, stravaRevoke, stravaUpload } from './strava';

export const SERVICE_NAME: Record<UploadService, string> = { strava: 'Strava', concept2: 'Concept2 Logbook' };

/** fetch() rejects with a TypeError when there is no connection. */
const errorText = (e: unknown) => (e instanceof TypeError ? 'No connection. The workout is saved here and can be sent later.' : e instanceof Error ? e.message : String(e));

export const isConnected = (s: UploadService) => !!useIntegrations.getState()[s].tokens;

function saveTokens(service: UploadService, tokens: Tokens | null) {
  const st = useIntegrations.getState();
  st.patch({ [service]: { ...st[service], tokens } });
}

/** Matches the callback with two slashes or three: the browser session only ends on a link that starts with this. */
const CALLBACK_PREFIX = 'openerg://';
const PENDING_KEY = 'openerg.signin.pending.v1';
const PENDING_MS = 15 * 60_000;
interface Pending {
  service: UploadService;
  state: string;
  env: C2Env;
  at: number;
}

let waiting = false;
let finishing: { key: string; result: Promise<void> } | null = null;

/** True while connectService() is running and will report the outcome itself. */
export const signInWaiting = () => waiting;

async function finish(service: UploadService, cb: Callback): Promise<void> {
  await useIntegrations.getState().load();
  const raw = await getSecret(PENDING_KEY);
  await setSecret(PENDING_KEY, null); // one try per sign-in
  const p = raw ? (JSON.parse(raw) as Pending) : null;
  if (!p && isConnected(service)) return; // Android replayed an old link when reopening the app
  if (!p || p.service !== service || Date.now() - p.at > PENDING_MS) throw new Error('This sign-in has expired. Start again from Settings, Uploads.');
  const code = checkCallback(cb, p.state, service === 'concept2');
  const { clientId, clientSecret } = useIntegrations.getState()[service];
  const tokens = service === 'strava' ? await stravaExchange(clientId.trim(), clientSecret.trim(), code) : await c2Exchange(p.env, clientId.trim(), clientSecret.trim(), code);
  connected(service, tokens);
}

/**
 * Finishes a sign-in from the link the service sent back. Android can deliver that link to the browser session, to the
 * /oauth screen, or to both, so a second call with the same answer shares the first result.
 */
export function finishSignIn(service: UploadService, cb: Callback): Promise<void> {
  const key = cb.code ?? `error:${cb.error ?? ''}`;
  if (finishing?.key === key) return finishing.result;
  const result = finish(service, cb);
  finishing = { key, result };
  return result;
}

function connected(service: UploadService, tokens: Tokens) {
  saveTokens(service, tokens);
  const st = useIntegrations.getState();
  if (st.alert?.service === service) st.dismissAlert();
}

export async function connectService(service: UploadService): Promise<void> {
  const st = useIntegrations.getState();
  const clientId = st[service].clientId.trim();
  if (!clientId || !st[service].clientSecret.trim()) throw new Error('Enter the client ID and client secret first.');
  const pending: Pending = { service, state: newState(), env: st.c2Env, at: Date.now() };
  const url = service === 'strava' ? stravaAuthUrl(clientId, pending.state) : c2AuthUrl(pending.env, clientId, pending.state);
  waiting = true;
  finishing = null;
  try {
    await setSecret(PENDING_KEY, JSON.stringify(pending));
    const WebBrowser = await import('expo-web-browser');
    const res = await WebBrowser.openAuthSessionAsync(url, CALLBACK_PREFIX);
    if (res.type === 'success') return await finishSignIn(service, readCallback(res.url));
    // The session can report "dismissed" just before the /oauth screen receives the link.
    await new Promise((r) => setTimeout(r, 1500));
    const late = finishing as { result: Promise<void> } | null;
    if (late) return await late.result;
    throw new Error('The sign-in page was closed before it finished. If it showed an error, check that the callback URL registered with the service matches the one shown here.');
  } finally {
    waiting = false;
  }
}

/** Connects with a token the user generated on their own Logbook profile page: no app registration or browser step. */
export async function connectC2Token(token: string): Promise<void> {
  const clean = token.trim().replace(/^Bearer\s+/i, '');
  if (!clean || /\s/.test(clean)) throw new Error('Paste the whole token, with no spaces.');
  await c2CheckToken(useIntegrations.getState().c2Env, clean);
  connected('concept2', { accessToken: clean, refreshToken: '', expiresAt: Number.MAX_SAFE_INTEGER });
}

export async function disconnectService(service: UploadService): Promise<void> {
  const { tokens, clientId, clientSecret } = useIntegrations.getState()[service];
  try {
    if (service === 'strava' && tokens) await stravaRevoke(clientId, clientSecret, tokens.accessToken);
  } catch (e) {
    useIntegrations.getState().raiseAlert({ service, kind: 'disconnect-failed', message: `Could not tell ${SERVICE_NAME[service]} to revoke access (${errorText(e)}). This phone is disconnected; you can revoke the app in the service\x27s settings.` });
  } finally {
    saveTokens(service, null); // always forget local tokens, even when the remote revoke fails
  }
}

const refreshing: Partial<Record<UploadService, Promise<string>>> = {};

/** A valid access token, refreshing (once, even if called concurrently) when about to expire. */
export function accessToken(service: UploadService): Promise<string> {
  return (refreshing[service] ??= (async () => {
    const st = useIntegrations.getState();
    const a = st[service];
    if (!a.tokens) throw new UploadError(`${SERVICE_NAME[service]} is not connected.`, 'auth');
    let t: Tokens;
    try {
      t = await freshTokens(a.tokens, (rt) =>
        service === 'strava' ? stravaRefresh(a.clientId, a.clientSecret, rt) : c2Refresh(st.c2Env, a.clientId, a.clientSecret, rt),
      );
    } catch (e) {
      if (e instanceof TypeError) throw e; // no connection: the sign-in itself may be fine
      if (e instanceof TokenError && (e.status >= 500 || e.status === 429)) throw new UploadError(`${SERVICE_NAME[service]} is busy. The workout is saved here and can be sent later.`, 'retry');
      throw new UploadError(`${SERVICE_NAME[service]} sign-in expired. Reconnect to keep uploading.`, 'auth');
    }
    if (t !== a.tokens) saveTokens(service, t);
    return t.accessToken;
  })().finally(() => {
    delete refreshing[service];
  }));
}

async function send(service: UploadService, record: WorkoutRecord): Promise<string | null> {
  const token = await accessToken(service);
  if (service === 'concept2') {
    let tz: string | undefined;
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      tz = undefined;
    }
    return c2Post(useIntegrations.getState().c2Env, token, buildC2Result(record, useSettings.getState().settings.profile, tz));
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const f = stravaFile(record);
  const file = new File(Paths.cache, f.name);
  if (file.exists) file.delete();
  file.create();
  await file.write(f.content);
  try {
    return await stravaUpload(token, record, { uri: file.uri, name: f.name, type: 'application/vnd.garmin.tcx+xml' });
  } finally {
    try {
      file.delete();
    } catch {
      // cache file, harmless
    }
  }
}

/**
 * Uploads once: no-op if already uploaded or an upload is running. Never throws; the outcome is recorded.
 * Resolves to true when other workouts would fail the same way right now (no connection, or signed out).
 */
export async function uploadWorkout(record: WorkoutRecord, service: UploadService): Promise<boolean> {
  const st = useIntegrations.getState();
  const key = `${record.id}:${service}`;
  if (st.uploads[record.id]?.[service]?.state === 'done' || st.busy[key]) return false;
  st.setBusy(key, true);
  try {
    const remoteId = await send(service, record);
    setUploadStatus(record.id, service, { state: 'done', at: Date.now(), remoteId: remoteId ?? undefined });
    return false;
  } catch (e) {
    const kind = e instanceof UploadError ? e.kind : e instanceof TypeError ? 'offline' : undefined;
    setUploadStatus(record.id, service, { state: 'failed', at: Date.now(), error: errorText(e), retry: kind === 'offline' || kind === 'retry' || kind === 'auth' });
    const st2 = useIntegrations.getState();
    if (kind === 'auth') st2.raiseAlert({ service, kind: 'reconnect', message: errorText(e) });
    if (kind !== 'auth' && (st2.alert?.kind !== 'reconnect' || st2.alert.service !== service)) {
      st2.raiseAlert({ service, kind: 'upload-failed', message: `Upload to ${SERVICE_NAME[service]} failed: ${errorText(e)}` });
    }
    return kind === 'offline' || kind === 'auth';
  } finally {
    useIntegrations.getState().setBusy(key, false);
  }
}

/** Called when a workout is saved: uploads to every connected service set to "Always". Simulator rows are skipped. */
export async function autoUpload(record: WorkoutRecord): Promise<void> {
  if (record.simulated) return;
  await useIntegrations.getState().load();
  const modes = useSettings.getState().settings.uploads;
  for (const s of ['strava', 'concept2'] as const) {
    if (modes[s] === 'always' && isConnected(s)) await uploadWorkout(record, s);
  }
}

/** Sends workouts that failed for a temporary reason, for services set to "Always". Call at launch and after connecting. */
export async function retryFailed(load: (id: string) => Promise<WorkoutRecord | null>): Promise<void> {
  await useIntegrations.getState().load();
  const modes = useSettings.getState().settings.uploads;
  for (const s of ['strava', 'concept2'] as const) {
    for (const [id, byService] of Object.entries(useIntegrations.getState().uploads)) {
      const st = byService[s];
      if (st?.state !== 'failed' || !st.retry || modes[s] !== 'always' || !isConnected(s)) continue;
      const record = await load(id);
      if (record && (await uploadWorkout(record, s))) break; // the rest would fail too
    }
  }
}
