// Works out which plane types the player can use from what they own, so the planner can assume the right flight
// times. Private jet comes with enough shares in the stock whose benefit is private jet access (Wind Lines Travel);
// an airstrip comes with a private island that has the airstrip modification. Business class can always be bought,
// so it is never assumed: pick it yourself if you want it.
import { cached, setStored, getJson } from '../core/gm.js';
import { assertNoTornError } from './torn.js';

const TTL_MS = 30 * 60 * 1000; // perks and properties change (a new faction perk), so this is looked at again every half hour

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

// Upgrades come as a list of names, a list of objects, or an object of flags ({ airstrip: 1 }); anything else has no names.
function modNames(mods) {
  if (Array.isArray(mods)) return mods.map(nameOf).filter(Boolean);
  if (mods && typeof mods === 'object') {
    return Object.entries(mods).filter(([, v]) => v).map(([k, v]) => (typeof v === 'string' ? v : nameOf(v) || k));
  }
  return [];
}

/** Property entries as [{ name, mods: [string], flags, raw }] (`flags` is how many on/off upgrades Torn listed, installed or not), whether Torn sends a list or an object keyed by id. */
export function readProperties(payload) {
  const raw = payload?.properties;
  const list = Array.isArray(raw) ? raw : Object.values(raw ?? {});
  return list.map((p) => {
    const mods = p?.modifications ?? p?.upgrades;
    return { name: nameOf(p?.property ?? p?.name ?? p), mods: modNames(mods), seenMods: mods != null, flags: mods && typeof mods === 'object' && !Array.isArray(mods) ? Object.keys(mods).length : 0, raw: mods == null ? '' : JSON.stringify(mods) };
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

// Torn's own base carry, worked out from a real account: 17 items with a Medium Suitcase (+2) is 15 plus 2.
export const BASE_CAPACITY = 15;

/**
 * Carry from perk lines such as "+ 2 travel items (Medium Suitcase)" (and "+ 9 travel items" from a faction).
 * Returns { extra, lines: [{ source, text, n }] } with each line counted once, or null when there are no perks to read.
 */
export function perkCapacity(payload) {
  assertNoTornError(payload);
  if (!payload || typeof payload !== 'object') return null;
  const lines = [];
  for (const [source, perks] of Object.entries(payload)) {
    if (!Array.isArray(perks)) continue;
    for (const perk of perks) {
      const text = nameOf(perk);
      const m = /\+\s*(\d+)\s*travel\s*items?/i.exec(text);
      if (m) lines.push({ source: source.replace(/_perks?$/, ''), text, n: Number(m[1]) });
    }
  }
  return { extra: lines.reduce((sum, l) => sum + l.n, 0), lines };
}

/** true when a property perk gives airstrip access ("+ Access to airstrip"), false when perks were read and none does. */
export function perkGivesAirstrip(payload) {
  assertNoTornError(payload);
  if (!payload || typeof payload !== 'object') return null;
  return Object.values(payload).some((perks) => Array.isArray(perks) && perks.some((p) => AIRSTRIP.test(nameOf(p))));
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
export function travelSetup({ shares, jetStock, airstrip, perkAirstrip = null, perks = null }) {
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
  // An airstrip shows up as a property upgrade or as a perk; either one is enough, and "no" needs a readable answer.
  const hasStrip = airstrip === true || perkAirstrip === true ? true : airstrip === null && perkAirstrip === null ? null : false;
  const best = privateJet ? 'private' : hasStrip ? 'airstrip' : 'standard';
  // Carry: the base plus every "+ N travel items" perk. Null when the perks could not be read.
  const capacity = perks ? { base: BASE_CAPACITY, extra: perks.extra, lines: perks.lines, total: BASE_CAPACITY + perks.extra } : null;
  return { privateJet, airstrip: hasStrip, jetNote, best, capacity };
}

/** Looks it all up. Each part fails on its own, so a key that cannot read properties still gets the stock check. */
export function getTravelSetup(apiKey, { force = false } = {}) {
  if (force) setStored('travel_setup_v2', null); // look again now, not at the next half hour
  return cached('travel_setup_v2', TTL_MS, async () => {
    if (!apiKey) throw new Error('Add your Torn API key to detect your travel setup');
    const key = encodeURIComponent(apiKey);
    const base = 'https://api.torn.com';
    const [owned, tornStocks, props, perks] = await Promise.allSettled([
      getJson(`${base}/user/?selections=stocks&comment=TornAid&key=${key}`, 'Torn API').then(parseOwnedShares),
      getJson(`${base}/torn/?selections=stocks&comment=TornAid&key=${key}`, 'Torn API').then(findPrivateJetStock),
      getJson(`${base}/user/?selections=properties&comment=TornAid&key=${key}`, 'Torn API').then(hasAirstrip),
      getJson(`${base}/user/?selections=perks&comment=TornAid&key=${key}`, 'Torn API').then((p) => ({ capacity: perkCapacity(p), airstrip: perkGivesAirstrip(p) })),
    ]);
    const problems = [owned, tornStocks, props, perks].filter((r) => r.status === 'rejected').map((r) => r.reason.message);
    const setup = travelSetup({
      shares: owned.status === 'fulfilled' ? owned.value : null,
      jetStock: tornStocks.status === 'fulfilled' ? tornStocks.value : null,
      airstrip: props.status === 'fulfilled' ? props.value : null,
      perkAirstrip: perks.status === 'fulfilled' ? perks.value.airstrip : null,
      perks: perks.status === 'fulfilled' ? perks.value.capacity : null,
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
    return props.map((p) => `Property: ${p.name || '(no name)'}${p.seenMods ? ` — upgrades: ${p.mods.join(', ') || (p.flags > 0 ? `none installed (${p.flags} possible)` : `none named (Torn sent ${p.raw.slice(0, 120)})`)}` : ' — upgrades not shown'}`);
  });
  await attempt('Perks', async () => {
    const payload = await get('user/?selections=perks');
    const found = travelPerkLines(payload);
    const cap = perkCapacity(payload);
    const out = found.length ? found.map((l) => `Perk ${l}`) : [`Perks: none mention travel or carrying (sources seen: ${Object.keys(payload ?? {}).join(', ') || 'none'})`];
    if (cap) out.push(`Carry from perks: base ${BASE_CAPACITY} + ${cap.extra} = ${BASE_CAPACITY + cap.extra}${cap.lines.length ? ` (${cap.lines.map((l) => `${l.source} +${l.n}`).join(', ')})` : ''}`);
    out.push(`Airstrip perk: ${perkGivesAirstrip(payload) ? 'yes' : 'no'}`);
    return out;
  });
  await attempt('Stocks', async () => {
    const [owned, stock] = await Promise.all([get('user/?selections=stocks').then(parseOwnedShares), get('torn/?selections=stocks').then(findPrivateJetStock)]);
    if (!stock) return ["Private jet stock: not found in Torn's stock list"];
    return [`Private jet stock: ${stock.name} needs ${stock.requirement ?? 'an unstated number of'} shares; you hold ${(owned[stock.id] ?? 0).toLocaleString()}`];
  });
  return lines;
}
