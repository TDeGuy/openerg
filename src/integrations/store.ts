/**
 * API credentials, OAuth tokens and per-workout upload status.
 * Client secrets and tokens live in the OS keystore (secrets.ts). Everything else lives in the SQLite kv store.
 * Kept out of AppSettings so backups never contain secrets.
 */
import { create } from 'zustand';

import type { UploadService } from '@/core/types';
import { kv } from '@/storage/kv';
import type { C2Env } from './concept2';
import { getSecret, setSecret } from './secrets';
import type { Tokens } from './oauth';

const KEY = 'openerg.integrations.v1';
const SERVICES: UploadService[] = ['strava', 'concept2'];
const secretKey = (s: UploadService) => `openerg.${s}.auth.v1`;

export interface ServiceAuth {
  clientId: string;
  clientSecret: string;
  tokens: Tokens | null;
}
export interface UploadStatus {
  state: 'done' | 'failed';
  at: number;
  error?: string;
  /** The failure was temporary (no signal, server down, signed out), so sending again can work. */
  retry?: boolean;
  /** Strava activity id / Concept2 result id when known. */
  remoteId?: string;
}
/** A problem the user should see on the home screen. In memory only; dismissed or cleared on a successful reconnect. */
export interface IntegrationAlert {
  service: UploadService;
  kind: 'upload-failed' | 'reconnect' | 'disconnect-failed';
  message: string;
}
interface Persisted {
  strava: ServiceAuth;
  concept2: ServiceAuth;
  c2Env: C2Env;
  uploads: Record<string, Partial<Record<UploadService, UploadStatus>>>;
}
interface Store extends Persisted {
  loaded: boolean;
  /** In-memory only: `${workoutId}:${service}` while an upload runs. */
  busy: Record<string, true>;
  alert: IntegrationAlert | null;
  raiseAlert(a: IntegrationAlert): void;
  dismissAlert(): void;
  load(): Promise<void>;
  patch(p: Partial<Persisted>): void;
  setBusy(key: string, on: boolean): void;
}

type Secret = Pick<ServiceAuth, 'clientSecret' | 'tokens'>;
const emptySecret = (): Secret => ({ clientSecret: '', tokens: null });
const empty = (): ServiceAuth => ({ clientId: '', ...emptySecret() });
let loading: Promise<void> | null = null;

async function readSecret(s: UploadService): Promise<Secret> {
  try {
    const raw = await getSecret(secretKey(s));
    return raw ? { ...emptySecret(), ...(JSON.parse(raw) as Partial<Secret>) } : emptySecret();
  } catch {
    return emptySecret();
  }
}

/** Only the non-secret part goes to SQLite (and so into nothing else). */
const publicState = (s: Persisted) => ({
  strava: { clientId: s.strava.clientId },
  concept2: { clientId: s.concept2.clientId },
  c2Env: s.c2Env,
  uploads: s.uploads,
});

export const useIntegrations = create<Store>()((set, get) => ({
  strava: empty(),
  concept2: empty(),
  c2Env: 'dev',
  uploads: {},
  loaded: false,
  busy: {},
  alert: null,
  raiseAlert: (alert) => set({ alert }),
  dismissAlert: () => set({ alert: null }),
  load() {
    loading ??= (async () => {
      try {
        const raw = await kv.getItem(KEY);
        if (raw) {
          const p = JSON.parse(raw) as Partial<Persisted & Record<UploadService, Partial<Secret>>>;
          // Older builds kept secrets in SQLite. Move them to the keystore, then remove them from SQLite.
          const legacy = SERVICES.filter((s) => p[s] && ('clientSecret' in p[s] || 'tokens' in p[s]));
          let moveFailed = false;
          if (legacy.length) {
            try {
              for (const s of legacy) {
                const old = p[s] as Partial<Secret>;
                await setSecret(secretKey(s), JSON.stringify({ clientSecret: old.clientSecret ?? '', tokens: old.tokens ?? null }));
              }
              await kv.setItem(KEY, JSON.stringify(publicState({ ...get(), ...p } as Persisted)));
            } catch {
              moveFailed = true; // keep the secrets in SQLite for the next launch
            }
          }
          const secrets = {} as Record<UploadService, Secret>;
          for (const s of SERVICES) {
            const old = p[s] as Partial<Secret> | undefined;
            secrets[s] = moveFailed && legacy.includes(s) ? { ...emptySecret(), ...old } : await readSecret(s);
          }
          set({
            strava: { clientId: p.strava?.clientId ?? '', ...secrets.strava },
            concept2: { clientId: p.concept2?.clientId ?? '', ...secrets.concept2 },
            c2Env: p.c2Env === 'production' ? 'production' : 'dev',
            uploads: p.uploads ?? {},
          });
        }
      } catch {
        // corrupt storage: start empty
      }
      set({ loaded: true });
    })();
    return loading;
  },
  patch(p) {
    set(p);
    const s = get();
    void kv.setItem(KEY, JSON.stringify(publicState(s)));
    for (const sv of SERVICES) {
      if (!p[sv]) continue;
      const secret: Secret = { clientSecret: s[sv].clientSecret, tokens: s[sv].tokens };
      void setSecret(secretKey(sv), JSON.stringify(secret)).catch(() => undefined);
    }
  },
  setBusy(key, on) {
    const busy = { ...get().busy };
    if (on) busy[key] = true;
    else delete busy[key];
    set({ busy });
  },
}));

/** Drops upload history for deleted workouts (all of it when no ids are given) so backups don't carry it. */
export async function forgetUploads(ids?: readonly string[]): Promise<void> {
  const s = useIntegrations.getState();
  await s.load(); // patching before the persisted ledger is loaded would overwrite it
  const { uploads, patch } = useIntegrations.getState();
  if (!ids) {
    if (Object.keys(uploads).length) patch({ uploads: {} });
    return;
  }
  if (!ids.some((id) => id in uploads)) return;
  const next = { ...uploads };
  for (const id of ids) delete next[id];
  patch({ uploads: next });
}

/** Forgets which workouts were sent to a service, for when its account changes. */
export function forgetService(service: UploadService): void {
  const { uploads, patch } = useIntegrations.getState();
  patch({ uploads: Object.fromEntries(Object.entries(uploads).map(([id, by]) => [id, { ...by, [service]: undefined }])) });
}

export function setUploadStatus(workoutId: string, service: UploadService, status: UploadStatus): void {
  const { uploads, patch } = useIntegrations.getState();
  patch({ uploads: { ...uploads, [workoutId]: { ...uploads[workoutId], [service]: status } } });
}
