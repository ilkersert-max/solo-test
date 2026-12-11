/**
 * Cloud account + sync client (Google sign-in, state sync, score submit).
 *
 * The backend is the small server in `server/` (see its README for deploy
 * steps). Until VITE_BACKEND_URL + VITE_GOOGLE_WEB_CLIENT_ID are configured
 * this module stays in honest local-only mode and every call is a no-op —
 * the same pattern as the demo ad provider.
 *
 * Web sign-in uses Google Identity Services (id_token). Native uses the
 * Authorization-Code + PKCE flow in the system browser with the
 * com.solotest.game://oauth2redirect deep link, so the client secret only
 * ever lives on the server.
 */

import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import type { Position } from '../core/board';
import {
  buildSyncBlob,
  isTokenExpired,
  parseSyncBlob,
  shouldApplyRemote,
  type SyncBlob,
  type SyncMeta,
} from '../core/sync';
import { DATA_STORAGE_KEYS } from '../core/settings';

export interface CloudUser {
  id: string;
  email?: string;
  name?: string;
  picture?: string;
}

export interface CloudScorePayload {
  mode: 'chapter' | 'daily';
  chapter: number | null;
  date: string | null;
  score: number;
  moves: Array<{ from: Position; jumpOver: Position; to: Position }>;
  jokerEvents: string[];
  chaosSeen: boolean;
  solutionWatched: boolean;
}

export class CloudError extends Error {
  constructor(
    public code: 'not_configured' | 'cancelled' | 'failed' | 'network',
    message?: string
  ) {
    super(message ?? code);
  }
}

const SESSION_KEY = 'solo-test-auth-v1';
const META_KEY = 'solo-test-cloud-meta-v1';
const PKCE_KEY = 'solo-test-pkce-v1';
const NATIVE_REDIRECT_URI = 'com.solotest.game://oauth2redirect';

const env = (import.meta as any).env as Record<string, string | undefined> | undefined;
const BACKEND_URL = env?.VITE_BACKEND_URL?.replace(/\/$/, '');
const GOOGLE_CLIENT_ID = env?.VITE_GOOGLE_WEB_CLIENT_ID;

export function isCloudConfigured(): boolean {
  return Boolean(BACKEND_URL && GOOGLE_CLIENT_ID);
}

interface CloudSession {
  token: string;
  user: CloudUser;
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable: cloud stays best-effort.
  }
}

function loadSession(): CloudSession | null {
  return readJson<CloudSession>(SESSION_KEY);
}

export function getCloudUser(): CloudUser | null {
  const session = loadSession();
  if (!session) return null;
  if (isTokenExpired(session.token)) {
    clearSession();
    return null;
  }
  return session.user;
}

function saveSession(session: CloudSession): void {
  writeJson(SESSION_KEY, session);
}

function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(PKCE_KEY);
    localStorage.removeItem(META_KEY);
  } catch {
    // Ignore.
  }
}

export function signOutCloud(): void {
  clearSession();
}

function getMeta(): SyncMeta {
  return readJson<SyncMeta>(META_KEY) ?? { serverVersion: 0, lastSyncedAt: 0 };
}

function saveMeta(meta: SyncMeta): void {
  writeJson(META_KEY, meta);
}

export function getCloudStatus(): {
  configured: boolean;
  signedIn: boolean;
  email: string | null;
  lastSyncedAt: number;
} {
  const user = getCloudUser();
  return {
    configured: isCloudConfigured(),
    signedIn: Boolean(user),
    email: user?.email ?? null,
    lastSyncedAt: getMeta().lastSyncedAt,
  };
}

function readLocalBlob(): SyncBlob {
  const storage: Record<string, string> = {};
  for (const key of DATA_STORAGE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) storage[key] = raw;
    } catch {
      // Ignore unavailable keys.
    }
  }
  return buildSyncBlob(storage);
}

function applyBlob(blob: SyncBlob): void {
  for (const key of DATA_STORAGE_KEYS) {
    try {
      if (key in blob.storage) localStorage.setItem(key, blob.storage[key]);
      else localStorage.removeItem(key);
    } catch {
      // Ignore.
    }
  }
}

async function api(path: string, init: RequestInit = {}): Promise<{ status: number; json: any }> {
  const session = loadSession();
  const response = await fetch(`${BACKEND_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  const json = await response.json().catch(() => null);
  return { status: response.status, json };
}

/** Pull server state. `applied` means local storage was overwritten (reload needed). */
export async function pullCloudState(): Promise<'applied' | 'current' | 'signed-out' | 'error'> {
  if (!getCloudUser()) return 'signed-out';
  try {
    const { status, json } = await api('/sync');
    if (status === 401) {
      clearSession();
      return 'signed-out';
    }
    if (status !== 200 || !json) return 'error';
    const serverVersion = typeof json.version === 'number' ? json.version : 0;
    saveMeta({ serverVersion, lastSyncedAt: getMeta().lastSyncedAt });
    const remote = parseSyncBlob(json.data);
    if (!remote) return 'current';
    if (shouldApplyRemote(readLocalBlob(), remote)) {
      applyBlob(remote);
      return 'applied';
    }
    return 'current';
  } catch {
    return 'error';
  }
}

export async function pushCloudState(): Promise<boolean> {
  if (!getCloudUser()) return false;
  try {
    let { status, json } = await api('/sync', {
      method: 'PUT',
      body: JSON.stringify({ baseVersion: getMeta().serverVersion, data: readLocalBlob() }),
    });
    if (status === 409) {
      const pulled = await pullCloudState();
      if (pulled === 'applied') return false; // caller reloads; pushes wait for next launch
      ({ status, json } = await api('/sync', {
        method: 'PUT',
        body: JSON.stringify({ baseVersion: getMeta().serverVersion, data: readLocalBlob() }),
      }));
    }
    if (status === 401) {
      clearSession();
      return false;
    }
    if (status !== 200 || typeof json?.version !== 'number') return false;
    saveMeta({ serverVersion: json.version, lastSyncedAt: Date.now() });
    return true;
  } catch {
    return false;
  }
}

let pushTimer: ReturnType<typeof setTimeout> | null = null;

export function scheduleCloudPush(): void {
  if (!isCloudConfigured() || !getCloudUser()) return;
  if (pushTimer !== null) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void pushCloudState();
  }, 1200);
}

let hooksInstalled = false;

/** On launch: pull (and reload when remote is newer). Also push on hide/unload. */
export async function initCloudSync(): Promise<void> {
  if (!hooksInstalled) {
    hooksInstalled = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') scheduleCloudPush();
    });
    window.addEventListener('beforeunload', () => {
      if (isCloudConfigured() && getCloudUser()) void pushCloudState();
    });
  }
  if (!isCloudConfigured() || !getCloudUser()) return;
  const pulled = await pullCloudState().catch(() => 'error' as const);
  if (pulled === 'applied') window.location.reload();
}

export async function submitCloudScore(payload: CloudScorePayload): Promise<void> {
  if (!isCloudConfigured() || !getCloudUser()) return;
  try {
    await api('/scores', { method: 'POST', body: JSON.stringify(payload) });
  } catch {
    // Best-effort: local leaderboard remains the source of truth offline.
  }
}

async function exchangeIdToken(idToken: string): Promise<CloudUser> {
  const { status, json } = await api('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
  if (status !== 200 || !json?.token || !json?.user) {
    throw new CloudError(status === 401 ? 'failed' : 'network', `auth failed (${status})`);
  }
  saveSession({ token: json.token, user: json.user as CloudUser });
  return json.user as CloudUser;
}

async function exchangeCode(code: string, codeVerifier: string, redirectUri: string): Promise<CloudUser> {
  const { status, json } = await api('/auth/google-code', {
    method: 'POST',
    body: JSON.stringify({ code, codeVerifier, redirectUri }),
  });
  if (status !== 200 || !json?.token || !json?.user) {
    throw new CloudError(status === 401 ? 'failed' : 'network', `code exchange failed (${status})`);
  }
  saveSession({ token: json.token, user: json.user as CloudUser });
  return json.user as CloudUser;
}

function loadGisScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    const w = window as any;
    if (w.google?.accounts?.id) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new CloudError('network', 'GIS load failed'));
    document.head.appendChild(script);
  });
}

async function signInWeb(): Promise<CloudUser> {
  await loadGisScript();
  const google = (window as any).google;
  return new Promise<CloudUser>((resolve, reject) => {
    let settled = false;
    const finish = (user: CloudUser) => {
      if (!settled) {
        settled = true;
        resolve(user);
      }
    };
    const fail = (error: CloudError) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };
    google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (response: { credential?: string }) => {
        if (!response.credential) {
          fail(new CloudError('failed'));
          return;
        }
        exchangeIdToken(response.credential).then(finish, () => fail(new CloudError('failed')));
      },
    });
    google.accounts.id.prompt((notification: any) => {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        // One-tap moment unavailable: render a real Google button overlay.
        const host = document.createElement('div');
        host.style.cssText =
          'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,5,12,0.72);z-index:90;';
        host.addEventListener('click', event => {
          if (event.target === host) {
            host.remove();
            fail(new CloudError('cancelled'));
          }
        });
        document.body.appendChild(host);
        google.accounts.id.renderButton(host, { theme: 'filled_blue', size: 'large', text: 'signin_with' });
        window.setTimeout(() => {
          if (!settled) {
            host.remove();
            fail(new CloudError('cancelled'));
          }
        }, 120_000);
      }
    });
  });
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function randomToken(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

async function signInNative(): Promise<CloudUser> {
  const verifier = randomToken(32);
  const state = randomToken(16);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64Url(new Uint8Array(digest));
  writeJson(PKCE_KEY, { verifier, state });

  const authUrl =
    'https://accounts.google.com/o/oauth2/v2/auth?' +
    new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID ?? '',
      redirect_uri: NATIVE_REDIRECT_URI,
      response_type: 'code',
      scope: 'openid email profile',
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state,
      access_type: 'offline',
      prompt: 'select_account',
    }).toString();

  return new Promise<CloudUser>((resolve, reject) => {
    let listener: { remove: () => Promise<void> } | null = null;
    let settled = false;
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      void listener?.remove().catch(() => undefined);
      try {
        localStorage.removeItem(PKCE_KEY);
      } catch {
        // Ignore.
      }
      fn();
    };
    const timer = window.setTimeout(() => done(() => reject(new CloudError('cancelled'))), 300_000);
    void App.addListener('appUrlOpen', async ({ url }) => {
      try {
        const parsed = new URL(url);
        const code = parsed.searchParams.get('code');
        const returnedState = parsed.searchParams.get('state');
        const error = parsed.searchParams.get('error');
        await Browser.close().catch(() => undefined);
        if (error || !code || returnedState !== state) {
          done(() => reject(new CloudError(error ? 'failed' : 'cancelled')));
          return;
        }
        const user = await exchangeCode(code, verifier, NATIVE_REDIRECT_URI);
        done(() => resolve(user));
      } catch {
        done(() => reject(new CloudError('failed')));
      }
    }).then(handle => {
      listener = handle;
    });
    void Browser.open({ url: authUrl, windowName: '_blank' }).catch(() => {
      done(() => reject(new CloudError('failed')));
    });
  });
}

export async function signInWithGoogle(): Promise<CloudUser> {
  if (!isCloudConfigured()) throw new CloudError('not_configured');
  const user = Capacitor.isNativePlatform() ? await signInNative() : await signInWeb();
  // First merge: pull remote (may apply + reload), otherwise push local progress up.
  const pulled = await pullCloudState().catch(() => 'error' as const);
  if (pulled === 'applied') {
    window.setTimeout(() => window.location.reload(), 700);
  } else if (pulled === 'current') {
    void pushCloudState();
  }
  return user;
}
