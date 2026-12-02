// The rules of the faction war room: who has claimed which enemy member, and the shared war notes. Pure, so it is
// tested without Cloudflare. A room is { v, claims: { [targetId]: { by: { id, name }, at, until } }, notes }.
// Every change returns a new room with v raised by one, so clients can tell when something changed.

export const LIMITS = {
  ttl: 300, // a claim lasts 5 minutes unless renewed
  maxTtl: 900, // and never more than 15
  perUser: 3, // one person may hold at most this many claims at once, so claims cannot be hoarded
  maxClaims: 500,
  maxNotes: 2000,
  maxCandidates: 200,
};

export const emptyRoom = () => ({ v: 0, claims: {}, notes: { text: '', by: null, at: 0 } });

const isId = (n) => Number.isInteger(n) && n > 0 && n < 1e10;
const clampTtl = (ttl) => Math.min(LIMITS.maxTtl, Math.max(30, Math.floor(Number(ttl)) || LIMITS.ttl));

/** The room without expired claims. */
export function prune(room, nowS) {
  const claims = {};
  for (const [id, c] of Object.entries(room.claims)) if (c.until > nowS) claims[id] = c;
  return Object.keys(claims).length === Object.keys(room.claims).length ? room : { ...room, claims };
}

const bump = (room, claims) => ({ ...room, v: room.v + 1, claims });
const mine = (claims, user) => Object.entries(claims).filter(([, c]) => c.by.id === user.id);

/** Claim an enemy member for yourself (or renew your own claim). Fails if someone else holds it. */
export function claim(room, user, target, nowS, ttl = LIMITS.ttl) {
  if (!isId(target)) return { ok: false, error: 'bad-target' };
  const live = prune(room, nowS);
  const existing = live.claims[target];
  if (existing && existing.by.id !== user.id) return { ok: false, error: 'claimed', claim: existing };
  if (!existing) {
    if (mine(live.claims, user).length >= LIMITS.perUser) return { ok: false, error: 'limit' };
    if (Object.keys(live.claims).length >= LIMITS.maxClaims) return { ok: false, error: 'full' };
  }
  const made = { by: { id: user.id, name: user.name }, at: existing ? existing.at : nowS, until: nowS + clampTtl(ttl) };
  return { ok: true, claim: made, target, room: bump(live, { ...live.claims, [target]: made }) };
}

/** Give a claim up. Only its owner can. Releasing something nobody holds is fine and changes nothing. */
export function release(room, user, target, nowS) {
  if (!isId(target)) return { ok: false, error: 'bad-target' };
  const live = prune(room, nowS);
  const existing = live.claims[target];
  if (!existing) return { ok: true, room: live };
  if (existing.by.id !== user.id) return { ok: false, error: 'not-yours', claim: existing };
  const { [target]: _gone, ...rest } = live.claims;
  return { ok: true, room: bump(live, rest) };
}

/**
 * Claim the first target in `candidates` (best first) that nobody else holds, in one step, so two members pressing
 * "claim next" at the same moment get different targets. A target you already hold counts as free.
 */
export function claimFirst(room, user, candidates, nowS, ttl = LIMITS.ttl) {
  const live = prune(room, nowS);
  const list = (Array.isArray(candidates) ? candidates : []).filter(isId).slice(0, LIMITS.maxCandidates);
  for (const target of list) {
    const held = live.claims[target];
    if (held && held.by.id !== user.id) continue;
    return claim(live, user, target, nowS, ttl);
  }
  return { ok: false, error: 'none-free' };
}

/** Replace the shared war notes. */
export function setNotes(room, user, text, nowS) {
  const clean = String(text ?? '').slice(0, LIMITS.maxNotes);
  return { ok: true, room: { ...room, v: room.v + 1, notes: { text: clean, by: { id: user.id, name: user.name }, at: nowS } } };
}

/** What a client is sent: only live claims, with the server's clock so a client's own clock does not matter. */
export function view(room, nowS) {
  const live = prune(room, nowS);
  return { v: live.v, now: nowS, claims: live.claims, notes: live.notes };
}
