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

// Torn may name a thing with a plain string or with an object, so take whichever is there.
const nameOf = (x) => (typeof x === 'string' ? x : String(x?.name ?? x?.title ?? x?.property ?? ''));
const AIRSTRIP = /air\s*strip|landing\s*strip|runway|airfield/i;

/** Property entries as [{ name, mods: [string] }], whether Torn sends a list or an object keyed by id. */
export function readProperties(payload) {
  const raw = payload?.properties;
  const list = Array.isArray(raw) ? raw : Object.values(raw ?? {});
  return list.map((p) => {
    const mods = p?.modifications ?? p?.upgrades;
    return { name: nameOf(p?.property ?? p?.name ?? p), mods: Array.isArray(mods) ? mods.map(nameOf) : Object.values(mods ?? {}).map(nameOf), seenMods: mods != null };
  });
}

/** true / false, or null when the properties list does not say. */
export function hasAirstrip(payload) {
  assertNoTornError(payload);
  const islands = readProperties(payload).filter((p) => /private\s*island/i.test(p.name));
  if (islands.length === 0) return false;
  if (islands.every((p) => !p.seenMods)) return null; // owns one but we cannot see its upgrades
  return islands.some((p) => p.mods.some((m) => AIRSTRIP.test(m)));
}

/** Perk lines that mention travel or carrying, as "source: text", from `user?selections=perks`. Shown, never summed. */
export function travelPerkLines(payload) {
  assertNoTornError(payload);
  const lines = [];
  for (const [source, perks] of Object.entries(payload ?? {})) {
    if (!Array.isArray(perks)) continue;
    for (const perk of perks) {
      const text = nameOf(perk);
      if (/travel|carry|capacity|suitcase|luggage|airstrip|flight/i.test(text)) lines.push(`${source.replace(/_perks?$/, '')}: ${text}`);
    }
  }
  return lines;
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

/**
 * Asks Torn for exactly what the detection reads and reports it in plain lines, so a wrong guess can be seen and
 * fixed. Nothing here is cached. It shows names and counts only: never the key.
 */
export async function getTravelDiagnostics(apiKey) {
  if (!apiKey) throw new Error('Add your Torn API key first');
  const key = encodeURIComponent(apiKey);
  const base = 'https://api.torn.com';
  const get = (path) => getJson(`${base}/${path}&comment=TornAid&key=${key}`, 'Torn API');
  const lines = [];
  const attempt = async (label, run) => {
    try {
      lines.push(...(await run()));
    } catch (err) {
      lines.push(`${label}: could not read (${err.message})`);
    }
  };
  await attempt('Properties', async () => {
    const payload = await get('user/?selections=properties');
    assertNoTornError(payload);
    const props = readProperties(payload);
    if (props.length === 0) return ['Properties: none listed'];
    return props.map((p) => `Property: ${p.name || '(no name)'}${p.seenMods ? ` — upgrades: ${p.mods.join(', ') || 'none'}` : ' — upgrades not shown'}`);
  });
  await attempt('Perks', async () => {
    const payload = await get('user/?selections=perks');
    const found = travelPerkLines(payload);
    return found.length ? found.map((l) => `Perk ${l}`) : [`Perks: none mention travel or carrying (sources seen: ${Object.keys(payload ?? {}).join(', ') || 'none'})`];
  });
  await attempt('Stocks', async () => {
    const [owned, stock] = await Promise.all([get('user/?selections=stocks').then(parseOwnedShares), get('torn/?selections=stocks').then(findPrivateJetStock)]);
    if (!stock) return ["Private jet stock: not found in Torn's stock list"];
    return [`Private jet stock: ${stock.name} needs ${stock.requirement ?? 'an unstated number of'} shares; you hold ${(owned[stock.id] ?? 0).toLocaleString()}`];
  });
  return lines;
}
