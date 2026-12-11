/**
 * Solo Test sync backend (small, dependency-light Node server).
 *
 * Endpoints:
 *   GET  /health
 *   POST /auth/google        { idToken }                 -> { token, user }
 *   POST /auth/google-code   { code, codeVerifier, redirectUri } -> { token, user }
 *   GET  /sync               (Bearer) -> { version, data }
 *   PUT  /sync               (Bearer) { baseVersion, data }  (409 on CAS conflict)
 *   POST /scores             (Bearer) { mode, chapter|date, score, moves,
 *                                       jokerEvents, chaosSeen, solutionWatched }
 *   GET  /leaderboard        (Bearer) ?mode=chapter&chapter=1&limit=20
 *
 * Score verification replays the submitted jumps on the deterministic board
 * (same generators as the client). A score is `verified` only when the run
 * was pure (no jokers, no chaos, no solution playback) and the replay reaches
 * the pass target — everything else is stored flagged unverified.
 */

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { OAuth2Client } from 'google-auth-library';
import { SignJWT, jwtVerify } from 'jose';
import { createBoardForLevel, createDailyClassicBoard, getLevelConfig } from '../../src/content/levels.js';
import { dailySeed, getDailyScenario } from '../../src/core/daily.js';

const PORT = Number(process.env.PORT ?? 8787);
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? '';

if (!process.env.JWT_SECRET) {
  console.warn('[warn] JWT_SECRET not set — using an ephemeral secret; tokens reset on restart.');
}
const JWT_KEY = new TextEncoder().encode(process.env.JWT_SECRET ?? randomBytes(32).toString('hex'));

const db = new DatabaseSync(process.env.SQLITE_PATH ?? './data.db');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    google_sub TEXT UNIQUE NOT NULL,
    email TEXT,
    name TEXT,
    picture TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS player_state (
    user_id INTEGER PRIMARY KEY REFERENCES users(id),
    version INTEGER NOT NULL,
    data TEXT,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    mode TEXT NOT NULL,
    chapter INTEGER,
    date TEXT,
    score INTEGER NOT NULL,
    verified INTEGER NOT NULL,
    moves_count INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_scores_rank ON scores(mode, chapter, date, verified, score DESC);
`);

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(text),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  });
  res.end(text);
}

async function readJson(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    total += (chunk as Buffer).length;
    if (total > 2_000_000) throw new Error('body too large');
    chunks.push(chunk as Buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

interface AuthUser {
  id: number;
  email?: string;
  name?: string;
  picture?: string;
}

async function signToken(userId: number): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(JWT_KEY);
}

async function requireUserId(req: IncomingMessage): Promise<number | null> {
  const header = req.headers.authorization ?? '';
  const match = /^Bearer (.+)$/.exec(header);
  if (!match) return null;
  try {
    const { payload } = await jwtVerify(match[1], JWT_KEY);
    const id = Number(payload.sub);
    if (!Number.isInteger(id) || id <= 0) return null;
    // Tokens are only minted after upsert, so this is a safety net for
    // rows deleted out-of-band (and for local smoke tokens).
    const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!existing) {
      db.prepare('INSERT OR IGNORE INTO users (id, google_sub, created_at) VALUES (?, ?, ?)').run(id, `token:${id}`, Date.now());
    }
    return id;
  } catch {
    return null;
  }
}

function upsertUser(profile: { sub: string; email?: string; name?: string; picture?: string }): AuthUser {
  const existing = db
    .prepare('SELECT id, email, name, picture FROM users WHERE google_sub = ?')
    .get(profile.sub) as any;
  if (existing) {
    return { id: existing.id, email: existing.email ?? undefined, name: existing.name ?? undefined, picture: existing.picture ?? undefined };
  }
  const info = db
    .prepare('INSERT INTO users (google_sub, email, name, picture, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(profile.sub, profile.email ?? null, profile.name ?? null, profile.picture ?? null, Date.now());
  return {
    id: Number(info.lastInsertRowid),
    email: profile.email,
    name: profile.name,
    picture: profile.picture,
  };
}

async function issueSession(res: ServerResponse, profile: { sub: string; email?: string; name?: string; picture?: string }): Promise<void> {
  const user = upsertUser(profile);
  const token = await signToken(user.id);
  sendJson(res, 200, { token, user });
}

const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID || 'unconfigured');

async function handleAuthGoogle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!GOOGLE_CLIENT_ID) return sendJson(res, 501, { error: 'google_not_configured' });
  const body = await readJson(req).catch(() => null);
  if (!body?.idToken || typeof body.idToken !== 'string') return sendJson(res, 400, { error: 'idToken required' });
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: body.idToken, audience: GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (!payload?.sub) return sendJson(res, 401, { error: 'invalid token' });
    await issueSession(res, { sub: payload.sub, email: payload.email, name: payload.name, picture: payload.picture });
  } catch {
    sendJson(res, 401, { error: 'invalid token' });
  }
}

async function handleAuthGoogleCode(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) return sendJson(res, 501, { error: 'google_not_configured' });
  const body = await readJson(req).catch(() => null);
  const { code, codeVerifier, redirectUri } = body ?? {};
  if (typeof code !== 'string' || typeof codeVerifier !== 'string' || typeof redirectUri !== 'string') {
    return sendJson(res, 400, { error: 'code, codeVerifier and redirectUri required' });
  }
  try {
    const oauth = new OAuth2Client(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, redirectUri);
    const { tokens } = await oauth.getToken({ code, codeVerifier });
    if (!tokens.id_token) return sendJson(res, 401, { error: 'no id_token' });
    const ticket = await oauth.verifyIdToken({ idToken: tokens.id_token, audience: GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (!payload?.sub) return sendJson(res, 401, { error: 'invalid token' });
    await issueSession(res, { sub: payload.sub, email: payload.email, name: payload.name, picture: payload.picture });
  } catch {
    sendJson(res, 401, { error: 'code exchange failed' });
  }
}

function getState(userId: number): { version: number; data: unknown } {
  const row = db.prepare('SELECT version, data FROM player_state WHERE user_id = ?').get(userId) as any;
  if (!row) return { version: 0, data: null };
  return { version: row.version, data: row.data ? JSON.parse(row.data) : null };
}

async function handleScores(req: IncomingMessage, res: ServerResponse, userId: number): Promise<void> {
  const body = await readJson(req).catch(() => null);
  const mode = body?.mode;
  const moves = body?.moves;
  if ((mode !== 'chapter' && mode !== 'daily') || !Array.isArray(moves) || moves.length > 500) {
    return sendJson(res, 400, { error: 'mode and moves[] required' });
  }
  const claimedScore = Number.isFinite(body.score) ? Math.floor(body.score) : 0;

  let board;
  let passLimit: number;
  let chapter: number | null = null;
  let date: string | null = null;
  try {
    if (mode === 'chapter') {
      chapter = Number(body.chapter);
      if (!Number.isInteger(chapter) || chapter < 1 || chapter > 84) {
        return sendJson(res, 400, { error: 'chapter must be 1..84' });
      }
      board = createBoardForLevel(chapter);
      passLimit = getLevelConfig(chapter).passLimit;
    } else {
      date = String(body.date ?? '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return sendJson(res, 400, { error: 'date must be YYYY-MM-DD' });
      const scenario = getDailyScenario(date);
      board = createDailyClassicBoard(dailySeed(date, scenario.id), {
        removePegs: scenario.removePegs,
        mirror: scenario.mirror,
      });
      passLimit = scenario.passLimit;
    }
  } catch {
    return sendJson(res, 400, { error: 'could not build board for submission' });
  }

  const sim = board.clone();
  let replayOk = true;
  for (const move of moves) {
    const f = move?.from ? sim.getTileAt(move.from.x, move.from.y) : undefined;
    const j = move?.jumpOver ? sim.getTileAt(move.jumpOver.x, move.jumpOver.y) : undefined;
    const t = move?.to ? sim.getTileAt(move.to.x, move.to.y) : undefined;
    if (!f || !j || !t || !sim.makeMove({ from: f, jumpOver: j, to: t })) {
      replayOk = false;
      break;
    }
  }
  const pure = !(Array.isArray(body.jokerEvents) && body.jokerEvents.length > 0) && !body.chaosSeen && !body.solutionWatched;
  const verified = replayOk && pure && sim.getRemainingPegs() <= passLimit;
  const info = db
    .prepare(
      'INSERT INTO scores (user_id, mode, chapter, date, score, verified, moves_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(userId, mode, chapter, date, claimedScore, verified ? 1 : 0, moves.length, Date.now());
  sendJson(res, 201, { id: Number(info.lastInsertRowid), verified });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname;
  try {
    if (req.method === 'OPTIONS') {
      return sendJson(res, 204, {});
    }
    if (req.method === 'GET' && path === '/health') {
      return sendJson(res, 200, { ok: true, googleConfigured: Boolean(GOOGLE_CLIENT_ID) });
    }
    if (req.method === 'POST' && path === '/auth/google') return void (await handleAuthGoogle(req, res));
    if (req.method === 'POST' && path === '/auth/google-code') return void (await handleAuthGoogleCode(req, res));

    const userId = await requireUserId(req);
    if (!userId) return sendJson(res, 401, { error: 'unauthorized' });

    if (req.method === 'GET' && path === '/sync') {
      return sendJson(res, 200, getState(userId));
    }
    if (req.method === 'PUT' && path === '/sync') {
      const body = await readJson(req).catch(() => null);
      if (!body || typeof body.baseVersion !== 'number' || !('data' in body)) {
        return sendJson(res, 400, { error: 'baseVersion and data required' });
      }
      const current = getState(userId);
      if (body.baseVersion !== current.version) {
        return sendJson(res, 409, { version: current.version, data: current.data });
      }
      const nextVersion = current.version + 1;
      db.prepare(
        `INSERT INTO player_state (user_id, version, data, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET version = excluded.version, data = excluded.data, updated_at = excluded.updated_at`
      ).run(userId, nextVersion, JSON.stringify(body.data), Date.now());
      return sendJson(res, 200, { version: nextVersion });
    }
    if (req.method === 'POST' && path === '/scores') return void (await handleScores(req, res, userId));
    if (req.method === 'GET' && path === '/leaderboard') {
      const mode = url.searchParams.get('mode') ?? 'chapter';
      const chapter = Number(url.searchParams.get('chapter') ?? '1');
      const date = url.searchParams.get('date') ?? '';
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') ?? '20') || 20));
      const rows = db
        .prepare(
          `SELECT u.name AS name, s.score AS score, s.verified AS verified, s.created_at AS createdAt
           FROM scores s JOIN users u ON u.id = s.user_id
           WHERE s.mode = ? AND (s.chapter = ? OR s.date = ?)
           ORDER BY s.verified DESC, s.score DESC, s.created_at ASC LIMIT ?`
        )
        .all(mode, chapter, date, limit) as any[];
      return sendJson(res, 200, { entries: rows });
    }
    return sendJson(res, 404, { error: 'not found' });
  } catch (error) {
    console.error('[error]', error);
    if (!res.headersSent) sendJson(res, 500, { error: 'internal error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[solo-test-server] listening on :${PORT} (google configured: ${Boolean(GOOGLE_CLIENT_ID)})`);
});
