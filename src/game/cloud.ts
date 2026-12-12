/**
 * Cloud account + sync client on Firebase (Spark free tier).
 *
 * - Auth: Google sign-in. Web uses the Firebase JS SDK popup/redirect;
 *   native uses the Capawesome Firebase Authentication plugin (system
 *   Google sign-in) bridged into the JS SDK via signInWithCredential.
 * - Sync: Firestore `users/{uid}/state/main` holds the same blob shape as
 *   core/sync (savedAt + raw localStorage map), CAS by savedAt compare in a
 *   transaction.
 * - Scores: Firestore `users/{uid}/scores` (rules-constrained shape; server
 *   replay verification can be layered later via a Cloud Function).
 *
 * Until the VITE_FIREBASE_* env vars are set this module stays in honest
 * local-only mode and every call is a no-op (same pattern as demo ads).
 * Setup steps live in docs/FIREBASE_SETUP.md.
 */

import { Capacitor } from '@capacitor/core';
import { FirebaseAppCheck } from '@capacitor-firebase/app-check';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getFirestore,
  getDocs,
  runTransaction,
  writeBatch,
  serverTimestamp,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import type { Position } from '../core/board';
import { DATA_STORAGE_KEYS } from '../core/settings';
import {
  buildSyncBlob,
  parseSyncBlob,
  shouldApplyRemote,
  type SyncBlob,
} from '../core/sync';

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

const MIRROR_KEY = 'solo-test-auth-v1';
const META_KEY = 'solo-test-cloud-meta-v1';
const PENDING_MERGE_KEY = 'solo-test-pending-merge-v1';
/** Local-only keys that must never be synced to Firestore. */
const SYNC_EXCLUDED_KEYS = new Set(['solo-test-analytics-v1']);

const env = (import.meta as any).env as Record<string, string | undefined> | undefined;
const FIREBASE_CONFIG = {
  apiKey: env?.VITE_FIREBASE_API_KEY ?? '',
  authDomain: env?.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: env?.VITE_FIREBASE_PROJECT_ID ?? '',
  storageBucket: env?.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: env?.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: env?.VITE_FIREBASE_APP_ID ?? '',
};
const RECAPTCHA_SITE_KEY = env?.VITE_FIREBASE_RECAPTCHA_SITE_KEY ?? '';

export function isCloudConfigured(): boolean {
  return Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.appId);
}

let fbApp: FirebaseApp | null = null;
let fbAuth: Auth | null = null;
let fbDb: Firestore | null = null;

function ensureFirebase(): { auth: Auth; db: Firestore } {
  if (!isCloudConfigured()) throw new CloudError('not_configured');
  if (!fbApp) {
    fbApp = initializeApp(FIREBASE_CONFIG);
    initAppCheck(fbApp);
  }
  if (!fbAuth) fbAuth = getAuth(fbApp);
  if (!fbDb) fbDb = getFirestore(fbApp);
  return { auth: fbAuth, db: fbDb };
}

/**
 * App Check init (best-effort): native uses the plugin (Play Integrity on
 * Android); web uses reCAPTCHA v3 when a site key is configured. Enforcement
 * is switched on in the Firebase console after registering the providers —
 * until then tokens are issued but not required.
 */
function initAppCheck(app: FirebaseApp): void {
  try {
    if (Capacitor.isNativePlatform()) {
      void FirebaseAppCheck.initialize({ isTokenAutoRefreshEnabled: true }).catch(() => undefined);
    } else if (RECAPTCHA_SITE_KEY) {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(RECAPTCHA_SITE_KEY),
        isTokenAutoRefreshEnabled: true,
      });
    }
  } catch {
    // Already initialized (HMR / repeat call) — harmless.
  }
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

function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore.
  }
}

function toCloudUser(user: User): CloudUser {
  return {
    id: user.uid,
    email: user.email ?? undefined,
    name: user.displayName ?? undefined,
    picture: user.photoURL ?? undefined,
  };
}

export function getCloudUser(): CloudUser | null {
  return readJson<CloudUser>(MIRROR_KEY);
}

interface CloudMeta {
  baseSavedAt: number;
  lastSyncedAt: number;
}

function getMeta(): CloudMeta {
  const raw = readJson<Partial<CloudMeta>>(META_KEY);
  return {
    baseSavedAt: typeof raw?.baseSavedAt === 'number' ? raw.baseSavedAt : 0,
    lastSyncedAt: typeof raw?.lastSyncedAt === 'number' ? raw.lastSyncedAt : 0,
  };
}

function saveMeta(meta: CloudMeta): void {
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

let authListenerRegistered = false;

function ensureAuthListener(): void {
  if (authListenerRegistered || !isCloudConfigured()) return;
  authListenerRegistered = true;
  const { auth } = ensureFirebase();
  onAuthStateChanged(auth, user => {
    if (user) {
      writeJson(MIRROR_KEY, toCloudUser(user));
    } else {
      removeKey(MIRROR_KEY);
    }
  });
}

function stateRef(db: Firestore, uid: string) {
  return doc(db, 'users', uid, 'state', 'main');
}

function readLocalBlob(): SyncBlob {
  const storage: Record<string, string> = {};
  for (const key of DATA_STORAGE_KEYS) {
    if (SYNC_EXCLUDED_KEYS.has(key)) continue;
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
    if (SYNC_EXCLUDED_KEYS.has(key)) continue;
    try {
      if (key in blob.storage) localStorage.setItem(key, blob.storage[key]);
      else localStorage.removeItem(key);
    } catch {
      // Ignore.
    }
  }
}

/** Pull the remote blob. `applied` means local storage changed (reload needed). */
export async function pullCloudState(): Promise<'applied' | 'current' | 'signed-out' | 'error'> {
  if (!isCloudConfigured()) return 'signed-out';
  try {
    const { auth, db } = ensureFirebase();
    const user = auth.currentUser;
    if (!user) return 'signed-out';
    const snap = await getDoc(stateRef(db, user.uid));
    const remote = snap.exists() ? parseSyncBlob(snap.data()) : null;
    if (!remote) {
      saveMeta({ baseSavedAt: 0, lastSyncedAt: getMeta().lastSyncedAt });
      return 'current';
    }
    saveMeta({ baseSavedAt: remote.savedAt, lastSyncedAt: getMeta().lastSyncedAt });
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
  if (!isCloudConfigured()) return false;
  try {
    const { auth, db } = ensureFirebase();
    const user = auth.currentUser;
    if (!user) return false;
    const baseSavedAt = getMeta().baseSavedAt;
    const blob = readLocalBlob();
    const ref = stateRef(db, user.uid);
    const conflict = await runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      const remoteSavedAt = snap.exists() ? Number(snap.data()?.savedAt ?? 0) : 0;
      if (remoteSavedAt > baseSavedAt && remoteSavedAt !== blob.savedAt) return true;
      tx.set(ref, { savedAt: blob.savedAt, storage: blob.storage, updatedAt: serverTimestamp() });
      return false;
    });
    if (conflict) {
      const pulled = await pullCloudState();
      return pulled !== 'applied';
    }
    saveMeta({ baseSavedAt: blob.savedAt, lastSyncedAt: Date.now() });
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

async function finishMerge(): Promise<void> {
  const pulled = await pullCloudState().catch(() => 'error' as const);
  if (pulled === 'applied') {
    window.location.reload();
  } else if (pulled === 'current') {
    void pushCloudState();
  }
}

/** On launch: mirror auth state, complete redirects, pull (reload when applied). */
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
  if (!isCloudConfigured()) return;
  const pending = readJson<{ pending: boolean }>(PENDING_MERGE_KEY)?.pending;
  // Signed-out launches stay fully local: Firebase (and its device-id
  // generating App Check init) only initializes on the first cloud action
  // or when a previous session exists.
  if (!getCloudUser() && !pending) return;
  ensureAuthListener();
  const { auth } = ensureFirebase();
  if (!Capacitor.isNativePlatform()) {
    await getRedirectResult(auth).catch(() => null);
  }
  if (!auth.currentUser) return;
  removeKey(PENDING_MERGE_KEY);
  if (pending || !getMeta().lastSyncedAt) {
    await finishMerge();
  } else {
    const pulled = await pullCloudState().catch(() => 'error' as const);
    if (pulled === 'applied') window.location.reload();
  }
}

export function signOutCloud(): void {
  removeKey(MIRROR_KEY);
  removeKey(META_KEY);
  removeKey(PENDING_MERGE_KEY);
  if (!isCloudConfigured()) return;
  const { auth } = ensureFirebase();
  void signOut(auth).catch(() => undefined);
  if (Capacitor.isNativePlatform()) {
    void FirebaseAuthentication.signOut().catch(() => undefined);
  }
}

/**
 * Delete the cloud account and all of its Firestore data (Play policy:
 * in-app account deletion). Requires a fresh authentication for the
 * sensitive deleteUser operation; docs are removed first while the auth
 * token is still valid, then the Auth user itself.
 */
export async function deleteCloudAccount(): Promise<void> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user) throw new CloudError('failed', 'not signed in');

  if (Capacitor.isNativePlatform()) {
    const result = await FirebaseAuthentication.signInWithGoogle();
    const idToken = result.credential?.idToken;
    if (!idToken) throw new CloudError('failed', 'reauthentication returned no credential');
    await reauthenticateWithCredential(user, GoogleAuthProvider.credential(idToken));
  } else {
    await reauthenticateWithPopup(user, new GoogleAuthProvider());
  }

  const uid = user.uid;
  const scores = await getDocs(collection(db, 'users', uid, 'scores'));
  for (let i = 0; i < scores.docs.length; i += 400) {
    const batch = writeBatch(db);
    for (const scoreDoc of scores.docs.slice(i, i + 400)) batch.delete(scoreDoc.ref);
    await batch.commit();
  }
  const cleanup = writeBatch(db);
  cleanup.delete(doc(db, 'users', uid, 'state', 'main'));
  cleanup.delete(doc(db, 'users', uid));
  await cleanup.commit();

  await deleteUser(user);
  signOutCloud();
}

export async function submitCloudScore(payload: CloudScorePayload): Promise<void> {
  if (!isCloudConfigured()) return;
  try {
    const { auth, db } = ensureFirebase();
    const user = auth.currentUser;
    if (!user) return;
    await addDoc(collection(db, 'users', user.uid, 'scores'), {
      mode: payload.mode,
      chapter: payload.chapter,
      date: payload.date,
      score: Math.floor(payload.score),
      movesCount: payload.moves.length,
      moves: payload.moves.map(m => [
        m.from.x,
        m.from.y,
        m.jumpOver.x,
        m.jumpOver.y,
        m.to.x,
        m.to.y,
      ]),
      jokerEvents: payload.jokerEvents,
      chaosSeen: payload.chaosSeen,
      solutionWatched: payload.solutionWatched,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Best-effort: the local leaderboard remains the source of truth offline.
  }
}

async function publishProfile(user: User): Promise<void> {
  try {
    const { db } = ensureFirebase();
    const displayName = user.displayName ?? user.email?.split('@')[0] ?? 'Oyuncu';
    await setDoc(
      doc(db, 'users', user.uid),
      { displayName, updatedAt: serverTimestamp() },
      { merge: true }
    );
  } catch {
    // Profile publication is best-effort.
  }
}

async function signInNativeGoogle(): Promise<User> {
  const result = await FirebaseAuthentication.signInWithGoogle();
  const idToken = result.credential?.idToken;
  if (!result.user || !idToken) throw new CloudError('failed', 'native sign-in returned no credential');
  const { auth } = ensureFirebase();
  const credential = GoogleAuthProvider.credential(idToken);
  const signed = await signInWithCredential(auth, credential);
  return signed.user;
}

async function signInWebGoogle(): Promise<User> {
  const { auth } = ensureFirebase();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (error: any) {
    const code = String(error?.code ?? '');
    console.warn('[cloud] popup sign-in failed, falling back to redirect if applicable:', code || error);
    if (
      code.includes('popup-blocked') ||
      code.includes('cancelled-popup-request') ||
      code.includes('popup-closed-by-user') ||
      code.includes('network-request-failed')
    ) {
      writeJson(PENDING_MERGE_KEY, { pending: true });
      await signInWithRedirect(auth, provider);
      throw new CloudError('cancelled', 'redirecting to Google sign-in');
    }
    throw error;
  }
}

export async function signInWithGoogle(): Promise<CloudUser> {
  if (!isCloudConfigured()) throw new CloudError('not_configured');
  ensureAuthListener();
  let user: User;
  try {
    user = Capacitor.isNativePlatform() ? await signInNativeGoogle() : await signInWebGoogle();
  } catch (error) {
    if (error instanceof CloudError) throw error;
    const code = String((error as any)?.code ?? '');
    console.warn('[cloud] sign-in failed:', code || error);
    if (code.includes('cancelled') || code.includes('canceled')) throw new CloudError('cancelled');
    throw new CloudError('failed', code || undefined);
  }
  writeJson(MIRROR_KEY, toCloudUser(user));
  await publishProfile(user);
  await finishMerge();
  return toCloudUser(user);
}
