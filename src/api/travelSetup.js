// Works out which plane types the player can use from what they own, so the planner can assume the right flight
// times. Private jet comes with enough shares in the stock whose benefit is private jet access (Wind Lines Travel);
// an airstrip comes with a private island that has the airstrip modification. Business class can always be bought,
// so it is never assumed: pick it yourself if you want it.
import { cached, getJson } from '../core/gm.js';
import { assertNoTornError } from './torn.js';

const TTL_MS = 6 * 60 * 60 * 1000;

const entries = (x) => (Array.isArray(x) ? x.map((v, i) => [String(v?.stock_id ?? i), v]) : Object.entries(x ?? {}));

/** Shares owned, as { [stockId]: totalShares }, from `user?selections=stocks`. */
export function parseOwnedShares(payload) {
  assertNoTornError(payload);
  const owned = {};
  for (const [key, s] of entries(payload?.stocks)) {
    const id = String(s?.stock_id ?? key);
    owned[id] = Number(s?.total_shares) || 0;
  }
  return owned;
}

/**
 * The stock that gives private jet access, from `torn?selections=stocks`: { id, name, requirement } or null.
 * Found by its benefit text, falling back to the Wind Lines Travel acronym.
 */
export function findPrivateJetStock(payload) {
  assertNoTornError(payload);
  let fallback = null;
  for (const [key, s] of entries(payload?.stocks)) {
    const benefit = s?.benefit ?? {};
    const found = { id: String(s?.stock_id ?? key), name: s?.name ?? s?.acronym ?? 'Travel stock', requirement: Number(benefit.requirement) || null };
    if (/private\s*jet/i.test(String(benefit.description ?? ''))) return found;
    if (String(s?.acronym ?? '').toUpperCase() === 'WLT') fallback = found;
  }
  return fallback;
}

/** true / false, or null when the properties list does not say. */
export function hasAirstrip(payload) {
  assertNoTornError(payload);
  const props = Object.values(payload?.properties ?? {});
  const islands = props.filter((p) => /private\s*island/i.test(String(p?.property ?? p?.name ?? '')));
  if (islands.length === 0) return false;
  if (islands.every((p) => !Array.isArray(p?.modifications))) return null; // owns one but we cannot see its upgrades
  return islands.some((p) => (p.modifications ?? []).some((m) => /airstrip/i.test(String(m))));
}

/**
 * Combines the three answers. Each flag is true, false, or null for "could not tell".
 * `best` is the fastest plane that needs nothing bought.
 */
export function travelSetup({ shares, jetStock, airstrip }) {
  let privateJet = null;
  let jetNote = '';
  if (jetStock && shares) {
    const have = shares[jetStock.id] ?? 0;
    if (jetStock.requirement) {
      privateJet = have >= jetStock.requirement;
      jetNote = `${jetStock.name}: ${have.toLocaleString()} of ${jetStock.requirement.toLocaleString()} shares needed`;
    } else {
      jetNote = `${jetStock.name}: shares needed not stated`;
    }
  } else if (!jetStock) {
    jetNote = 'Could not find the private jet stock';
  }
  const best = privateJet ? 'private' : airstrip ? 'airstrip' : 'standard';
  return { privateJet, airstrip, jetNote, best };
}

/** Looks it all up. Each part fails on its own, so a key that cannot read properties still gets the stock check. */
export function getTravelSetup(apiKey) {
  return cached('travel_setup_v1', TTL_MS, async () => {
    if (!apiKey) throw new Error('Add your Torn API key to detect your travel setup');
    const key = encodeURIComponent(apiKey);
    const base = 'https://api.torn.com';
    const [owned, tornStocks, props] = await Promise.allSettled([
      getJson(`${base}/user/?selections=stocks&comment=TornAid&key=${key}`, 'Torn API').then(parseOwnedShares),
      getJson(`${base}/torn/?selections=stocks&comment=TornAid&key=${key}`, 'Torn API').then(findPrivateJetStock),
      getJson(`${base}/user/?selections=properties&comment=TornAid&key=${key}`, 'Torn API').then(hasAirstrip),
    ]);
    const problems = [owned, tornStocks, props].filter((r) => r.status === 'rejected').map((r) => r.reason.message);
    const setup = travelSetup({
      shares: owned.status === 'fulfilled' ? owned.value : null,
      jetStock: tornStocks.status === 'fulfilled' ? tornStocks.value : null,
      airstrip: props.status === 'fulfilled' ? props.value : null,
    });
    return { setup, problems };
  });
}
