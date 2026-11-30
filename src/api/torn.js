// Torn API client. Uses only the player's own API key, stored locally in GM storage
// and sent only to api.torn.com. Never pool or forward keys: that breaks Torn's API rules.
import { cached, getJson } from '../core/gm.js';

export const TORN_ITEMS_URL = 'https://api.torn.com/torn/?selections=items&comment=TornAid';
const PRICES_CACHE_KEY = 'market_prices_v1';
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

/** Returns { prices, fetchedAt, stale }. Throws if no key is set and nothing is cached. */
export function getMarketPrices(apiKey) {
  return cached(PRICES_CACHE_KEY, PRICES_TTL_MS, async () => {
    if (!apiKey) throw new Error('Add your Torn API key to load market prices');
    const payload = await getJson(`${TORN_ITEMS_URL}&key=${encodeURIComponent(apiKey)}`, 'Torn API');
    return { prices: parseMarketPrices(payload) };
  });
}
