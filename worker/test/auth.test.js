import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AuthError, identityFrom, signToken, verifyKey, verifyToken } from '../src/auth.js';

const NOW = 1_700_000_000;
const SECRET = 'a-long-random-test-secret';
const KEY = 'AbCdEfGh12345678';

test('a signed token verifies, and carries its payload', async () => {
  const token = await signToken({ pid: 7, fid: 9, exp: NOW + 60 }, SECRET);
  const payload = await verifyToken(token, SECRET, NOW);
  assert.deepEqual([payload.pid, payload.fid], [7, 9]);
});

test('a tampered, expired, foreign or malformed token is refused', async () => {
  const token = await signToken({ pid: 7, fid: 9, exp: NOW + 60 }, SECRET);
  const [body, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ pid: 7, fid: 1234, exp: NOW + 60 })).toString('base64url');
  assert.equal(await verifyToken(`${forged}.${sig}`, SECRET, NOW), null); // someone else's faction, same signature
  assert.equal(await verifyToken(token, 'a-different-secret', NOW), null);
  assert.equal(await verifyToken(token, SECRET, NOW + 61), null); // expired
  for (const bad of ['', 'abc', `${body}.`, `.${sig}`, `${token}.x`, null, undefined, 42]) assert.equal(await verifyToken(bad, SECRET, NOW), null);
  assert.equal(await verifyToken(token, '', NOW), null);
});

test('identity needs a player and a faction', () => {
  const ok = identityFrom({ profile: { id: 5, name: 'Ann' } }, { faction: { id: 9, name: 'Crew' } });
  assert.deepEqual(ok, { pid: 5, name: 'Ann', fid: 9, fname: 'Crew' });
  assert.throws(() => identityFrom({}, { faction: { id: 9 } }), /who this key belongs to/);
  assert.throws(() => identityFrom({ profile: { id: 5, name: 'Ann' } }, { faction: null }), (e) => e instanceof AuthError && e.status === 403);
});

const tornStub = (answers) => async (url) => {
  const hit = Object.entries(answers).find(([path]) => url.endsWith(path));
  const [status, body] = hit ? hit[1] : [404, {}];
  return { ok: status < 400, status, json: async () => body };
};

test('a good key becomes an identity, and the key goes only in a header', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push({ url, auth: init.headers.Authorization });
    return tornStub({ '/user/basic': [200, { profile: { id: 5, name: 'Ann' } }], '/user/faction': [200, { faction: { id: 9, name: 'Crew' } }] })(url);
  };
  const who = await verifyKey(KEY, { base: 'https://torn.test/v2', fetchImpl });
  assert.equal(who.pid, 5);
  assert.equal(seen.length, 2);
  assert.ok(seen.every((s) => s.auth === `ApiKey ${KEY}` && !s.url.includes(KEY)));
});

test('Torn refusing the key gives a clear message that never contains the key', async () => {
  const fetchImpl = tornStub({ '/user/basic': [200, { error: { code: 2, error: 'Incorrect key' } }], '/user/faction': [200, { error: { code: 2, error: 'Incorrect key' } }] });
  await assert.rejects(() => verifyKey(KEY, { fetchImpl }), (e) => e.status === 401 && /error 2/.test(e.message) && !e.message.includes(KEY));
});

test('a key that is the wrong shape is rejected before Torn is asked', async () => {
  let asked = false;
  const fetchImpl = async () => { asked = true; return { ok: true, status: 200, json: async () => ({}) }; };
  for (const bad of ['', 'short', 'has spaces in it!!', 12345, null, 'x'.repeat(64)]) await assert.rejects(() => verifyKey(bad, { fetchImpl }), (e) => e.status === 400);
  assert.equal(asked, false);
});

test('Torn being unreachable is reported without detail from the request', async () => {
  const fetchImpl = async () => { throw new Error(`boom ${KEY}`); };
  await assert.rejects(() => verifyKey(KEY, { fetchImpl }), (e) => e.status === 502 && !e.message.includes(KEY));
});
