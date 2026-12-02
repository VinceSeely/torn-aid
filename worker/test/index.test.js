import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/index.js';
import { WarRoom } from '../src/room.js';

const NOW = 1_700_000_000;
const SECRET = 'a-long-random-test-secret';

// A stand-in for Cloudflare's Durable Object namespace: one WarRoom per name, each with its own storage.
function fakeEnv() {
  const rooms = new Map();
  const ROOM = {
    idFromName: (name) => name,
    get(name) {
      if (!rooms.has(name)) {
        const store = new Map();
        rooms.set(name, new WarRoom({ storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, v) } }));
      }
      return rooms.get(name);
    },
  };
  return { ROOM, SESSION_SECRET: SECRET, ALLOWED_ORIGIN: 'https://www.torn.com', TORN_API_BASE: 'https://torn.test/v2' };
}

// Torn stand-in: each key belongs to a player in a faction.
const PEOPLE = { AAAAAAAAAAAAAAAA: [1, 'Ann', 100, 'Crew'], BBBBBBBBBBBBBBBB: [2, 'Bob', 100, 'Crew'], CCCCCCCCCCCCCCCC: [3, 'Cy', 200, 'Rivals'], DDDDDDDDDDDDDDDD: [4, 'Di', null, null] };
const fetchImpl = async (url, init) => {
  const person = PEOPLE[String(init.headers.Authorization).replace('ApiKey ', '')];
  if (!person) return { ok: true, status: 200, json: async () => ({ error: { code: 2, error: 'Incorrect key' } }) };
  const body = url.endsWith('/user/basic') ? { profile: { id: person[0], name: person[1] } } : { faction: person[2] ? { id: person[2], name: person[3] } : null };
  return { ok: true, status: 200, json: async () => body };
};

const call = (env, method, path, { token, body, nowS = NOW } = {}) =>
  handle(new Request(`https://war.test${path}`, { method, headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body ? JSON.stringify(body) : undefined }), env, { nowS, fetchImpl });
const login = async (env, key) => (await (await call(env, 'POST', '/auth', { body: { key } })).json());

test('signing in checks the key and returns a token, never the key', async () => {
  const env = fakeEnv();
  const res = await call(env, 'POST', '/auth', { body: { key: 'AAAAAAAAAAAAAAAA' } });
  const text = await res.text();
  assert.equal(res.status, 200);
  assert.ok(!text.includes('AAAAAAAAAAAAAAAA'));
  const out = JSON.parse(text);
  assert.deepEqual([out.user.id, out.user.name, out.user.faction.id], [1, 'Ann', 100]);
  assert.ok(out.token.includes('.'));
});

test('bad keys, no faction and bad requests are refused with clear errors', async () => {
  const env = fakeEnv();
  assert.equal((await call(env, 'POST', '/auth', { body: { key: 'ZZZZZZZZZZZZZZZZ' } })).status, 401);
  assert.equal((await call(env, 'POST', '/auth', { body: { key: 'DDDDDDDDDDDDDDDD' } })).status, 403);
  assert.equal((await call(env, 'POST', '/auth', { body: { key: 'short' } })).status, 400);
  assert.equal((await call(env, 'POST', '/auth', { body: {} })).status, 400);
});

test('the room needs a valid token', async () => {
  const env = fakeEnv();
  assert.equal((await call(env, 'GET', '/room')).status, 401);
  assert.equal((await call(env, 'GET', '/room', { token: 'nonsense' })).status, 401);
  const { token } = await login(env, 'AAAAAAAAAAAAAAAA');
  assert.equal((await call(env, 'GET', '/room', { token })).status, 200);
  assert.equal((await call(env, 'GET', '/room', { token, nowS: NOW + 8 * 24 * 3600 })).status, 401); // a week later
});

test('two members of a faction share claims, and the second to ask is told who has it', async () => {
  const env = fakeEnv();
  const ann = (await login(env, 'AAAAAAAAAAAAAAAA')).token;
  const bob = (await login(env, 'BBBBBBBBBBBBBBBB')).token;
  assert.equal((await call(env, 'POST', '/room/claim', { token: ann, body: { target: 555 } })).status, 200);
  const clash = await call(env, 'POST', '/room/claim', { token: bob, body: { target: 555 } });
  assert.equal(clash.status, 409);
  assert.equal((await clash.json()).claim.by.name, 'Ann');
  const seenByBob = await (await call(env, 'GET', '/room', { token: bob })).json();
  assert.equal(seenByBob.claims[555].by.name, 'Ann');
  assert.equal((await call(env, 'POST', '/room/release', { token: bob, body: { target: 555 } })).status, 403);
  assert.equal((await call(env, 'POST', '/room/release', { token: ann, body: { target: 555 } })).status, 200);
  assert.deepEqual((await (await call(env, 'GET', '/room', { token: bob })).json()).claims, {});
});

test('another faction never sees or touches the room', async () => {
  const env = fakeEnv();
  const ann = (await login(env, 'AAAAAAAAAAAAAAAA')).token;
  const cy = (await login(env, 'CCCCCCCCCCCCCCCC')).token;
  await call(env, 'POST', '/room/claim', { token: ann, body: { target: 555 } });
  assert.deepEqual((await (await call(env, 'GET', '/room', { token: cy })).json()).claims, {});
  assert.equal((await call(env, 'POST', '/room/claim', { token: cy, body: { target: 555 } })).status, 200); // their own room
});

test('claim first hands two members different targets', async () => {
  const env = fakeEnv();
  const ann = (await login(env, 'AAAAAAAAAAAAAAAA')).token;
  const bob = (await login(env, 'BBBBBBBBBBBBBBBB')).token;
  const a = await (await call(env, 'POST', '/room/claim-first', { token: ann, body: { candidates: [10, 20, 30] } })).json();
  const b = await (await call(env, 'POST', '/room/claim-first', { token: bob, body: { candidates: [10, 20, 30] } })).json();
  assert.deepEqual([a.target, b.target], [10, 20]);
});

test('notes are shared across the faction', async () => {
  const env = fakeEnv();
  const ann = (await login(env, 'AAAAAAAAAAAAAAAA')).token;
  const bob = (await login(env, 'BBBBBBBBBBBBBBBB')).token;
  await call(env, 'POST', '/room/notes', { token: ann, body: { text: 'Hit the big ones first' } });
  const room = await (await call(env, 'GET', '/room', { token: bob })).json();
  assert.deepEqual([room.notes.text, room.notes.by.name], ['Hit the big ones first', 'Ann']);
});

test('unknown routes, wrong methods and oversized or invalid bodies fail safely', async () => {
  const env = fakeEnv();
  const { token } = await login(env, 'AAAAAAAAAAAAAAAA');
  assert.equal((await call(env, 'GET', '/nope', { token })).status, 404);
  assert.equal((await call(env, 'POST', '/room/nope', { token, body: {} })).status, 404);
  assert.equal((await call(env, 'GET', '/room/claim', { token })).status, 404);
  const huge = await handle(new Request('https://war.test/room/notes', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: 'x'.repeat(30_000) }), env, { nowS: NOW });
  assert.equal(huge.status, 413);
  const bad = await handle(new Request('https://war.test/room/claim', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: '{not json' }), env, { nowS: NOW });
  assert.equal(bad.status, 400);
  assert.equal((await handle(new Request('https://war.test/health'), env)).status, 200);
});

test('a member flooding the room is slowed down', async () => {
  const env = fakeEnv();
  const { token } = await login(env, 'AAAAAAAAAAAAAAAA');
  let last;
  for (let i = 0; i < 125; i += 1) last = await call(env, 'GET', '/room', { token });
  assert.equal(last.status, 429);
});

test('replies carry the right cross-origin headers, and preflight is answered', async () => {
  const env = fakeEnv();
  const pre = await call(env, 'OPTIONS', '/room');
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), 'https://www.torn.com');
  assert.equal((await call(env, 'GET', '/health')).headers.get('Cache-Control'), 'no-store');
});
