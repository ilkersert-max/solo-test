/**
 * Cloud sync data model (pure logic, unit-tested).
 *
 * The sync blob is the raw localStorage snapshot of DATA_STORAGE_KEYS plus a
 * `savedAt` timestamp. Conflict rule is deliberately simple (see the Faz 2
 * notes in docs/PLAYSTORE.md): the side with the newer `savedAt` wins; the
 * server additionally guards writes with a version CAS so two devices cannot
 * silently overwrite each other's in-flight save.
 */

export interface SyncBlob {
  savedAt: number;
  storage: Record<string, string>;
}

export interface SyncMeta {
  serverVersion: number;
  lastSyncedAt: number;
}

export function buildSyncBlob(storage: Record<string, string>, now = Date.now()): SyncBlob {
  return { savedAt: now, storage: { ...storage } };
}

/** Parse an untrusted JSON value into a SyncBlob, or null when malformed. */
export function parseSyncBlob(value: unknown): SyncBlob | null {
  if (!value || typeof value !== 'object') return null;
  const blob = value as { savedAt?: unknown; storage?: unknown };
  if (typeof blob.savedAt !== 'number' || !Number.isFinite(blob.savedAt)) return null;
  if (!blob.storage || typeof blob.storage !== 'object' || Array.isArray(blob.storage)) return null;
  const storage: Record<string, string> = {};
  for (const [key, raw] of Object.entries(blob.storage as Record<string, unknown>)) {
    if (typeof raw === 'string') storage[key] = raw;
  }
  return { savedAt: blob.savedAt, storage };
}

export function shouldApplyRemote(local: SyncBlob | null, remote: SyncBlob): boolean {
  if (!local) return true;
  return remote.savedAt > local.savedAt;
}

/** Decode a JWT `exp` claim for UX expiry checks only (never for trust). */
export function decodeJwtExp(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const parsed = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof parsed.exp === 'number' ? parsed.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function isTokenExpired(token: string, now = Date.now()): boolean {
  const exp = decodeJwtExp(token);
  return exp !== null && exp <= now;
}
