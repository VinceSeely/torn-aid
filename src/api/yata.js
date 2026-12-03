// Client for YATA's public foreign-stock export.
// Endpoint verified from YATA source: api/urls.py maps v1/travel/export/ to travel.exportStocks,
// which returns { stocks: { <country_key>: { update, stocks: [{ id, name, quantity, cost }] } }, timestamp }.
// The server caches this payload for one hour, so polling faster gains nothing.
import { cached, getJson, getStored, setStored } from '../core/gm.js';
import { toText } from '../core/text.js';
import { mergeHistory, recordObservations } from '../stock/history.js';

export const YATA_EXPORT_URL = 'https://yata.yt/api/v1/travel/export/';
const CACHE_KEY = 'foreign_stock_v1';
const CLIENT_TTL_MS = 5 * 60 * 1000;

export function parseForeignStock(payload) {
  if (!payload || typeof payload.stocks !== 'object' || payload.stocks === null) {
    throw new Error('Unexpected YATA payload');
  }
  // Item names are drawn on screen, so make sure each one is text (an object would crash the widget when drawn).
  return Object.fromEntries(
    Object.entries(payload.stocks).map(([key, c]) => [
      key,
      c && Array.isArray(c.stocks) ? { ...c, stocks: c.stocks.map((s) => ({ ...s, name: toText(s?.name) ?? `Item ${s?.id}` })) } : c,
    ]),
  );
}

const HISTORY_KEY = 'stock_history_v1';

// Set at build time (see vite.config.js): where the hourly collector publishes the shared history. Empty means none.
const SHARED_URL = typeof __TORN_AID_HISTORY_URL__ === 'string' ? __TORN_AID_HISTORY_URL__ : '';
const SYNC_KEY = 'shared_history_synced_at';
const SYNC_EVERY_MS = 30 * 60 * 1000;

/** The stock history this browser has recorded: { country: { itemId: [[time, quantity], ...] } }. */
export const getStockHistory = () => getStored(HISTORY_KEY, {});

/**
 * Returns { countries, serverTimestamp, fetchedAt, stale }.
 * stale: true means YATA failed and this is the last cached copy.
 */
export function getForeignStock() {
  return cached(CACHE_KEY, CLIENT_TTL_MS, async () => {
    const payload = await getJson(YATA_EXPORT_URL, 'YATA');
    const countries = parseForeignStock(payload);
    // Every update is kept, so refills can be spotted later. A failure to save must never lose the stock itself.
    try {
      setStored(HISTORY_KEY, recordObservations(getStockHistory(), countries));
    } catch {}
    return { countries, serverTimestamp: payload.timestamp ?? null };
  });
}

/**
 * Brings in the shared history the collector keeps in the gist, so refill estimates have data from day one. Looked at
 * every 30 minutes at most; any failure just waits for the next time. Resolves true when new history was merged in.
 */
export async function syncSharedHistory() {
  if (!SHARED_URL || Date.now() - getStored(SYNC_KEY, 0) < SYNC_EVERY_MS) return false;
  setStored(SYNC_KEY, Date.now()); // before the request, so a failure also waits
  try {
    const shared = await getJson(SHARED_URL, 'Shared stock history');
    if (!shared || typeof shared !== 'object' || Array.isArray(shared)) return false;
    setStored(HISTORY_KEY, mergeHistory(getStockHistory(), shared));
    return true;
  } catch {
    return false;
  }
}
