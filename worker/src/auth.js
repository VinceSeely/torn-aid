// Proves who someone is without keeping their Torn key. The key is sent once, used for two Torn API calls, and
// forgotten. What comes back is a signed token (their player and faction, and an expiry) that the script uses from
// then on. A key is never stored, never put in a URL, and never appears in an error message.

const enc = new TextEncoder();
const dec = new TextDecoder();

export class AuthError extends Error {
  constructor(message, status = 401) {
    super(message);
    this.status = status;
  }
}

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const hmacKey = (secret, usage) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, usage);

/** payload -> "body.signature". */
export async function signToken(payload, secret) {
  const body = b64(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret, ['sign']), enc.encode(body));
  return `${body}.${b64(sig)}`;
}

/** The payload if the token is genuine and not expired, otherwise null. */
export async function verifyToken(token, secret, nowS) {
  if (typeof token !== 'string' || !secret) return null;
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret, ['verify']), unb64(sig), enc.encode(body));
    if (!ok) return null;
    const payload = JSON.parse(dec.decode(unb64(body)));
    return payload && payload.exp > nowS ? payload : null;
  } catch {
    return null;
  }
}

/** Torn's /user/basic and /user/faction answers -> who this is. Throws AuthError for anything unusable. */
export function identityFrom(basic, faction) {
  const id = Number(basic?.profile?.id);
  const name = basic?.profile?.name;
  if (!Number.isInteger(id) || id <= 0 || !name) throw new AuthError('Torn did not say who this key belongs to');
  const fid = Number(faction?.faction?.id);
  if (!Number.isInteger(fid) || fid <= 0) throw new AuthError('You are not in a faction, so there is no war room for you', 403);
  return { pid: id, name: String(name), fid, fname: String(faction.faction.name ?? `Faction ${fid}`) };
}

async function tornGet(path, key, base, fetchImpl) {
  let res;
  try {
    res = await fetchImpl(`${base}${path}`, { headers: { Authorization: `ApiKey ${key}`, Accept: 'application/json' } });
  } catch {
    throw new AuthError('Could not reach Torn to check the key', 502);
  }
  let body = null;
  try {
    body = await res.json();
  } catch {}
  if (body?.error) {
    // Torn's own code and text, never the key
    throw new AuthError(`Torn refused the key (error ${body.error.code}: ${body.error.error})`, 401);
  }
  if (!res.ok || !body) throw new AuthError(`Torn answered HTTP ${res.status}`, 502);
  return body;
}

/** Checks a key with Torn and returns the player's identity. `base` is Torn's v2 API; `fetchImpl` is for tests. */
export async function verifyKey(key, { base = 'https://api.torn.com/v2', fetchImpl = fetch } = {}) {
  if (typeof key !== 'string' || !/^[A-Za-z0-9]{16}$/.test(key.trim())) throw new AuthError('That does not look like a Torn API key', 400);
  const k = key.trim();
  const [basic, faction] = await Promise.all([tornGet('/user/basic', k, base, fetchImpl), tornGet('/user/faction', k, base, fetchImpl)]);
  return identityFrom(basic, faction);
}
