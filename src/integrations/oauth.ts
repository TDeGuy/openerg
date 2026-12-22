/** Shared OAuth bits for Strava and Concept2. Pure (fetch only), unit tested. */

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms. */
  expiresAt: number;
}

export const REFRESH_SKEW_MS = 5 * 60_000;

export function formBody(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

/**
 * A random value sent with each sign-in link; the service must send it back unchanged.
 * Phones have no `crypto` global (Hermes), so Expo's native UUID (a secure random source) comes first.
 */
export function newState(): string {
  const native = (globalThis as { expo?: { uuidv4?: () => string } }).expo?.uuidv4;
  return (native ? native() : globalThis.crypto.randomUUID()).replace(/-/g, '');
}

export interface Callback {
  code?: string | null;
  state?: string | null;
  error?: string | null;
}

export function readCallback(url: string): Callback {
  const p = new URLSearchParams(url.split('#')[0].split('?')[1] ?? '');
  return { code: p.get('code'), state: p.get('state'), error: p.get('error') };
}

/**
 * The authorisation code, or a readable error. `state` is the value sent with the link.
 * Concept2 does not document `state`, so its callback may leave it out; a different value is always refused.
 */
export function checkCallback(cb: Callback, state: string, stateOptional = false): string {
  if (cb.error) throw new Error(cb.error === 'access_denied' ? 'Access was denied.' : `Authorisation failed: ${cb.error}`);
  if (cb.state ? cb.state !== state : !stateOptional) throw new Error('The sign-in did not match this request. Try again.');
  if (!cb.code) throw new Error('The service did not return an authorisation code.');
  return cb.code;
}

/** Returns the tokens untouched while still valid, otherwise refreshes them. */
export async function freshTokens(
  tokens: Tokens,
  refresh: (refreshToken: string) => Promise<Tokens>,
  now = Date.now(),
): Promise<Tokens> {
  return tokens.expiresAt - now > REFRESH_SKEW_MS ? tokens : refresh(tokens.refreshToken);
}

/** A token request the service answered with an error. */
export class TokenError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function postForm(url: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: formBody(params),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // non-JSON error page
  }
  if (res.status === 401) throw new TokenError('The client ID or client secret was not accepted. Copy both again from the developer page.', 401);
  if (!res.ok) throw new TokenError(`Token request failed (${res.status}). ${String(json.message ?? json.error_description ?? json.error ?? '').slice(0, 200)}`.trim(), res.status);
  return json;
}
