// FFScouter: fair fight and battle stat estimates, and a target search. Needs the player's own FFScouter key.
// FFScouter only accepts its key as a URL query parameter, so the key goes only to ffscouter.com.
import { getStored, request, setStored } from '../core/gm.js';

const BASE = 'https://ffscouter.com/api/v1';
const CACHE_KEY = 'ff_estimates_v1';
const TTL_MS = 60 * 60 * 1000; // an estimate is good for an hour
const BATCH = 100;

/** Body of get-stats -> { [playerId]: { ff, bs, bsHuman } }. Players FFScouter has no estimate for are left out. */
export function parseEstimates(body) {
  if (!Array.isArray(body)) throw new Error(body?.error || 'Unexpected FFScouter answer');
  const out = {};
  for (const e of body) {
    if (!e?.player_id || !Number.isFinite(e.fair_fight)) continue;
    out[e.player_id] = { ff: e.fair_fight, bs: e.bs_estimate ?? null, bsHuman: e.bs_estimate_human ?? null };
  }
  return out;
}

async function get(path, query, key) {
  const res = await request(`${BASE}/${path}?key=${encodeURIComponent(key)}&${query}`, 'FFScouter');
  let body = null;
  try {
    body = JSON.parse(res.text);
  } catch {}
  return { status: res.status, body };
}

/** Estimates for the given player ids, from cache where under an hour old. Returns { [id]: estimate }. */
export async function getEstimates(ids, key) {
  if (!key) return {};
  const now = Date.now();
  const cache = getStored(CACHE_KEY, {});
  const missing = ids.filter((id) => !(cache[id]?.expiry > now));
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    const { status, body } = await get('get-stats', `targets=${batch.join(',')}`, key);
    if (!Array.isArray(body)) throw new Error(body?.error || `FFScouter HTTP ${status}`);
    const found = parseEstimates(body);
    const expiry = now + TTL_MS;
    for (const id of batch) cache[id] = { expiry, ...(found[id] ?? { none: true }) };
  }
  if (missing.length) {
    for (const [id, e] of Object.entries(cache)) if (!(e.expiry > now)) delete cache[id];
    setStored(CACHE_KEY, cache);
  }
  const out = {};
  for (const id of ids) if (cache[id] && !cache[id].none) out[id] = cache[id];
  return out;
}

/** Body of get-targets -> [{ id, name, level, ff, bsHuman }]. */
export function parseTargets(body) {
  if (!Array.isArray(body?.targets)) throw new Error(body?.error || 'Unexpected FFScouter answer');
  return body.targets
    .filter((t) => Number.isInteger(t?.player_id) && t.player_id > 0)
    .map((t) => ({
      id: t.player_id,
      name: String(t.name ?? t.player_id),
      level: Number(t.level) || 1,
      ff: Number.isFinite(t.fair_fight) ? t.fair_fight : null,
      bsHuman: t.bs_estimate_human ?? null,
    }));
}

/** Players in a fair fight range against the key owner's own stats. At most 50, cached for 5 minutes. */
export async function getTargets({ minff, maxff, inactive = false }, key) {
  if (!key) throw new Error('Add your FFScouter key to search for targets');
  const cacheKey = `ff_targets_${minff}_${maxff}_${inactive ? 1 : 0}`;
  const saved = getStored(cacheKey, null);
  if (saved && Date.now() - saved.at < 5 * 60 * 1000) return saved.list;
  const { status, body } = await get('get-targets', `minff=${minff}&maxff=${maxff}&inactiveonly=${inactive ? 1 : 0}&limit=50`, key);
  // Code 17 is FFScouter's "no targets match", which is an empty list rather than a failure.
  const list = status === 404 && body?.code === 17 ? [] : parseTargets(body);
  setStored(cacheKey, { at: Date.now(), list });
  return list;
}
