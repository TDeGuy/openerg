/**
 * Client secrets and OAuth tokens, kept in the OS keystore via expo-secure-store.
 * shortcut: web and tests use memory (web has no keystore; tokens are lost on reload there), fine for the browser simulator.
 */
type SecureMod = typeof import('expo-secure-store');

let mod: SecureMod | null | undefined;
function secure(): SecureMod | null {
  if (mod !== undefined) return mod;
  try {
    mod = typeof document === 'undefined' ? (require('expo-secure-store') as SecureMod) : null;
  } catch {
    mod = null; // dev build without the native module
  }
  return mod;
}

const memory = new Map<string, string>();

export async function getSecret(key: string): Promise<string | null> {
  const s = secure();
  return s ? s.getItemAsync(key) : (memory.get(key) ?? null);
}

export async function setSecret(key: string, value: string | null): Promise<void> {
  const s = secure();
  if (!s) {
    if (value == null) memory.delete(key);
    else memory.set(key, value);
    return;
  }
  if (value == null) await s.deleteItemAsync(key);
  else await s.setItemAsync(key, value);
}
