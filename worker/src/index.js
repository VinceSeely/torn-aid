// The war room Worker: a tiny HTTP API in front of one Durable Object per faction.
//   POST /auth           { key }          -> { token, user }     (the key is checked with Torn, then forgotten)
//   GET  /room                            -> the faction's claims and notes
//   POST /room/claim        { target }    -> claim an enemy member
//   POST /room/release      { target }    -> give a claim up
//   POST /room/claim-first  { candidates }-> claim the first free target in the list
//   POST /room/notes        { text }      -> replace the shared notes
// Everything except /auth and /health needs "Authorization: Bearer <token>". The faction comes from the token, never from
// the request, so a member can only ever reach their own faction's room.
import { AuthError, signToken, verifyKey, verifyToken } from './auth.js';

export { WarRoom } from './room.js';

const TOKEN_SECONDS = 7 * 24 * 3600;
const MAX_BODY = 20_000;

const headers = (env) => ({
  'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || 'https://www.torn.com',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  Vary: 'Origin',
  'Cache-Control': 'no-store',
});

const reply = (env, body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers(env), 'Content-Type': 'application/json' } });

async function readJson(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new AuthError('That request is too large', 413);
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new AuthError('That request is not valid JSON', 400);
  }
}

const ACTIONS = { claim: 'claim', release: 'release', 'claim-first': 'claim-first', notes: 'notes' };

/** `deps` is for tests: a clock and a stand-in for fetch (Torn). */
export async function handle(request, env, deps = {}) {
  const nowS = deps.nowS ?? Math.floor(Date.now() / 1000);
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: headers(env) });
  if (path === '/health') return reply(env, { ok: true });

  try {
    if (path === '/auth' && request.method === 'POST') {
      const { key } = await readJson(request);
      const who = await verifyKey(key, { base: env.TORN_API_BASE || undefined, fetchImpl: deps.fetchImpl });
      const exp = nowS + TOKEN_SECONDS;
      const token = await signToken({ pid: who.pid, name: who.name, fid: who.fid, fname: who.fname, exp }, env.SESSION_SECRET);
      return reply(env, { token, expires: exp, user: { id: who.pid, name: who.name, faction: { id: who.fid, name: who.fname } } });
    }

    if (path === '/room' || path.startsWith('/room/')) {
      const bearer = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '');
      const who = bearer ? await verifyToken(bearer[1], env.SESSION_SECRET, nowS) : null;
      if (!who) return reply(env, { error: 'Not signed in, or the sign-in has expired' }, 401);

      let action;
      let body = {};
      if (path === '/room' && request.method === 'GET') action = 'state';
      else if (request.method === 'POST' && ACTIONS[path.slice('/room/'.length)]) {
        action = ACTIONS[path.slice('/room/'.length)];
        body = await readJson(request);
      } else return reply(env, { error: 'Not found' }, 404);

      const stub = env.ROOM.get(env.ROOM.idFromName(`faction:${who.fid}`));
      const res = await stub.fetch(
        new Request(`https://room/${action}`, {
          method: 'POST',
          body: JSON.stringify({ user: { id: who.pid, name: who.name }, nowS, target: body.target, candidates: body.candidates, ttl: body.ttl, text: body.text }),
        }),
      );
      return new Response(res.body, { status: res.status, headers: { ...headers(env), 'Content-Type': 'application/json' } });
    }

    return reply(env, { error: 'Not found' }, 404);
  } catch (err) {
    if (err instanceof AuthError) return reply(env, { error: err.message }, err.status);
    return reply(env, { error: 'Something went wrong' }, 500); // nothing from the request is echoed back
  }
}

export default { fetch: (request, env) => handle(request, env) };
