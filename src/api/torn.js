// Torn API client. Uses only the player's own API key, stored locally in GM storage
// and sent only to api.torn.com. Never pool or forward keys: that breaks Torn's API rules.
import { cached, getJson, setStored } from '../core/gm.js';
import { setSetting } from '../core/settings.js';
import { toText } from '../core/text.js';

export const TORN_ITEMS_URL = 'https://api.torn.com/torn/?selections=items&comment=TornAid';
const PRICES_CACHE_KEY = 'market_prices_v3'; // v3 also holds item types and medical items
// Torn recalculates market_value periodically; half an hour keeps us well under the API rate limit.
const PRICES_TTL_MS = 30 * 60 * 1000;

/** Torn reports most errors as HTTP 200 with { error: { code, error } }. */
export function assertNoTornError(payload) {
  if (payload && payload.error) {
    throw new Error(`Torn API error ${payload.error.code}: ${payload.error.error}`);
  }
}

/**
 * Turns a v1 `torn?selections=items` payload into { [itemId]: marketValue }.
 * Items with no market value (0 or missing) are left out, so the planner skips them.
 */
export function parseMarketPrices(payload) {
  assertNoTornError(payload);
  if (!payload || typeof payload.items !== 'object' || payload.items === null) {
    throw new Error('Unexpected Torn items payload');
  }
  const prices = {};
  for (const [id, item] of Object.entries(payload.items)) {
    const value = Number(item?.market_value);
    if (Number.isFinite(value) && value > 0) prices[id] = value;
  }
  return prices;
}

/** Torn's item types as { [itemId]: type }, for example "Plushie", "Flower", "Drug", "Defensive". */
export function parseItemTypes(payload) {
  assertNoTornError(payload);
  if (!payload || typeof payload.items !== 'object' || payload.items === null) {
    throw new Error('Unexpected Torn items payload');
  }
  const types = {};
  for (const [id, item] of Object.entries(payload.items)) if (item?.type) types[id] = String(item.type);
  return types;
}

/** Medical items as { [itemId]: { name, effect } }, so the app can quote Torn's own wording for them. */
export function parseMedical(payload) {
  assertNoTornError(payload);
  const meds = {};
  for (const [id, item] of Object.entries(payload?.items ?? {})) {
    if (String(item?.type).toLowerCase() === 'medical') meds[id] = { name: toText(item.name) ?? `Item ${id}`, effect: toText(item.effect) ?? toText(item.description) ?? '' };
  }
  return meds;
}

/** Returns { prices, types, meds, fetchedAt, stale }. Throws if no key is set and nothing is cached. */
export function getMarketPrices(apiKey) {
  return cached(PRICES_CACHE_KEY, PRICES_TTL_MS, async () => {
    if (!apiKey) throw new Error('Add your Torn API key to load market prices');
    const payload = await getJson(`${TORN_ITEMS_URL}&key=${encodeURIComponent(apiKey)}`, 'Torn API');
    return { prices: parseMarketPrices(payload), types: parseItemTypes(payload), meds: parseMedical(payload) };
  });
}

// ---- Torn API v2 ----
// v2 takes the key in an Authorization header, which keeps it out of URLs and logs.
const TORN_V2 = 'https://api.torn.com/v2';
const MEMBERS_TTL_MS = 20 * 1000; // Torn allows 100 calls/min per key; this stays far below it.

export async function tornV2Get(path, apiKey, params = {}) {
  if (!apiKey) throw new Error('Add your Torn API key first');
  const query = new URLSearchParams({ comment: 'TornAid', ...params }).toString();
  const payload = await getJson(`${TORN_V2}${path}?${query}`, 'Torn API', {
    headers: { Authorization: `ApiKey ${apiKey}` },
  });
  assertNoTornError(payload);
  return payload;
}

/** Returns { members, fetchedAt, stale } for a faction. `members` is the raw v2 list, see war/targets.js. */
export function getFactionMembers(factionId, apiKey) {
  const id = String(factionId).replace(/\D/g, '');
  if (!id) return Promise.reject(new Error('Enter an enemy faction ID'));
  return cached(`faction_members_${id}`, MEMBERS_TTL_MS, async () => {
    const payload = await tornV2Get(`/faction/${id}`, apiKey, { selections: 'members', striptags: 'true' });
    return { members: payload.members ?? null };
  });
}

/** The key owner's faction as { id, name }, or null if they have none. Cached for a day. */
export function getMyFaction(apiKey) {
  return cached('my_faction_v1', 24 * 60 * 60 * 1000, async () => {
    const payload = await tornV2Get('/user/faction', apiKey);
    return { faction: payload.faction ? { id: payload.faction.id, name: payload.faction.name } : null };
  });
}

/** The faction's ranked war as { war }, see war/war.js. Cached for a minute. */
export function getRankedWar(factionId, apiKey) {
  return cached(`ranked_war_${factionId}`, 60 * 1000, async () => {
    const payload = await tornV2Get(`/faction/${factionId}/wars`, apiKey);
    return { ranked: payload.wars?.ranked ?? payload.ranked ?? null };
  });
}

/** Your faction's chain as { chain, fetchedAt }. Raw v2 fields: current, max, timeout, end, cooldown. Cached 3 s. */
export function getChain(factionId, apiKey) {
  return cached(`chain_${factionId}`, 3 * 1000, async () => {
    const payload = await tornV2Get(`/faction/${factionId}`, apiKey, { selections: 'chain' });
    return { chain: payload.chain ?? null };
  });
}

/** Saves the player's Torn key. Clears what was looked up with the old one (the faction is cached for a day). */
export function saveApiKey(key) {
  setSetting('api_key', key.trim());
  setStored('my_faction_v1', null);
}
