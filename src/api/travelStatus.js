// Whether the player is travelling right now, from the Torn API (v2 `/user/travel`): at home, flying out, abroad, or
// flying home. The planner starts from there. The shape is read defensively; anything unclear reads as "at home".
import { cached } from '../core/gm.js';
import { toNumber, toText } from '../core/text.js';
import { COUNTRIES } from '../data/countries.js';
import { tornV2Get } from './torn.js';

const TTL_MS = 30 * 1000;

const ALIASES = { uk: 'uni', 'united kingdom': 'uni', 'united arab emirates': 'uae', 'south africa': 'sou' };

/** "Mexico" -> 'mex', or null (including for Torn itself). */
export function countryKey(name) {
  const n = String(name ?? '').trim().toLowerCase();
  if (!n) return null;
  if (ALIASES[n]) return ALIASES[n];
  return Object.entries(COUNTRIES).find(([, label]) => label.toLowerCase() === n)?.[0] ?? null;
}

/**
 * { phase: 'home' | 'outbound' | 'abroad' | 'return', key, arriveAt (seconds, when a flight is under way) }.
 * outbound: flying to `key`; abroad: landed in `key`; return: flying home.
 */
export function parseTravelStatus(payload, nowS = Math.floor(Date.now() / 1000)) {
  const t = payload?.travel;
  if (!t || typeof t !== 'object') return { phase: 'home', key: null, arriveAt: null };
  const destination = toText(t.destination);
  const key = countryKey(destination);
  const arrival = toNumber(t.arrival_at ?? t.timestamp);
  const timeLeft = toNumber(t.time_left);
  const arriveAt = arrival && arrival > nowS ? arrival : timeLeft > 0 ? nowS + timeLeft : null;
  if (arriveAt) return key ? { phase: 'outbound', key, arriveAt } : { phase: 'return', key: null, arriveAt };
  return key ? { phase: 'abroad', key, arriveAt: null } : { phase: 'home', key: null, arriveAt: null };
}

/** The current travel state, cached for half a minute. Resolves { status } (never rejects over a missing section). */
export function getTravelStatus(apiKey) {
  return cached('travel_status_v1', TTL_MS, async () => {
    const payload = await tornV2Get('/user/travel', apiKey);
    return { status: parseTravelStatus(payload) };
  });
}
