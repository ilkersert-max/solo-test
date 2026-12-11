/**
 * Local smoke test for the sync backend (no Google credentials needed:
 * mints a dev JWT with the same secret the server was started with).
 *
 *   JWT_SECRET=smoke-secret npm --prefix server run dev   (terminal 1)
 *   JWT_SECRET=smoke-secret npm --prefix server run smoke (terminal 2)
 */
import { SignJWT } from 'jose';
import { createBoardForLevel, getLevelConfig } from '../../src/content/levels.js';
import { solveToTarget } from '../../src/core/solver.js';

const BASE = process.env.BASE_URL ?? 'http://localhost:8787';
const secret = new TextEncoder().encode(process.env.JWT_SECRET ?? 'smoke-secret');

function check(label: string, ok: boolean, extra?: unknown): void {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${extra !== undefined ? ' ' + JSON.stringify(extra) : ''}`);
  if (!ok) process.exitCode = 1;
}

const health = await fetch(`${BASE}/health`).then(r => r.json());
check('health', health.ok === true, health);

const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject('999001').setIssuedAt().setExpirationTime('1h').sign(secret);
const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

const put1 = await fetch(`${BASE}/sync`, {
  method: 'PUT',
  headers: auth,
  body: JSON.stringify({ baseVersion: 0, data: { savedAt: 1000, storage: { 'solo-test-progress-v1': '{"coins":3}' } } }),
});
const put1Json = await put1.json();
check('sync put v0->v1', put1.status === 200 && put1Json.version === 1, put1Json);

const putStale = await fetch(`${BASE}/sync`, {
  method: 'PUT',
  headers: auth,
  body: JSON.stringify({ baseVersion: 0, data: { savedAt: 2000, storage: {} } }),
});
check('sync stale baseVersion -> 409', putStale.status === 409);

const got = await fetch(`${BASE}/sync`, { headers: auth }).then(r => r.json());
check('sync get returns stored blob', got.version === 1 && got.data?.storage?.['solo-test-progress-v1'] === '{"coins":3}', got);

const solution = solveToTarget(createBoardForLevel(1), getLevelConfig(1).passLimit);
check('chapter 1 solution exists', solution.status === 'solved' && !!solution.moves);
const scoreRes = await fetch(`${BASE}/scores`, {
  method: 'POST',
  headers: auth,
  body: JSON.stringify({
    mode: 'chapter',
    chapter: 1,
    score: 1234,
    moves: solution.moves,
    jokerEvents: [],
    chaosSeen: false,
    solutionWatched: false,
  }),
});
const scoreJson = await scoreRes.json();
check('pure winning run verifies', scoreRes.status === 201 && scoreJson.verified === true, scoreJson);

const bogus = await fetch(`${BASE}/scores`, {
  method: 'POST',
  headers: auth,
  body: JSON.stringify({
    mode: 'chapter',
    chapter: 1,
    score: 9999,
    moves: [{ from: { x: 0, y: 0 }, jumpOver: { x: 0, y: 1 }, to: { x: 0, y: 2 } }],
    jokerEvents: [],
    chaosSeen: false,
    solutionWatched: false,
  }),
});
const bogusJson = await bogus.json();
check('bogus run stored unverified', bogus.status === 201 && bogusJson.verified === false, bogusJson);

const board = await fetch(`${BASE}/leaderboard?mode=chapter&chapter=1`, { headers: auth }).then(r => r.json());
check('leaderboard lists verified first', Array.isArray(board.entries) && board.entries[0]?.score === 1234, board.entries?.[0]);

const unauth = await fetch(`${BASE}/sync`);
check('unauthenticated sync -> 401', unauth.status === 401);

console.log(process.exitCode ? 'SMOKE FAILED' : 'SMOKE OK');
