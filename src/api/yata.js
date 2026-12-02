// Client for YATA's public foreign-stock export.
// Endpoint verified from YATA source: api/urls.py maps v1/travel/export/ to travel.exportStocks,
// which returns { stocks: { <country_key>: { update, stocks: [{ id, name, quantity, cost }] } }, timestamp }.
// The server caches this payload for one hour, so polling faster gains nothing.
import { cached, getJson, getStored, setStored } from '../core/gm.js';
import { recordObservations } from '../stock/history.js';

export const YATA_EXPORT_URL = 'https://yata.yt/api/v1/travel/export/';
const CACHE_KEY = 'foreign_stock_v1';
const CLIENT_TTL_MS = 5 * 60 * 1000;

export function parseForeignStock(payload) {
  if (!payload || typeof payload.stocks !== 'object' || payload.stocks === null) {
    throw new Error('Unexpected YATA payload');
  }
  return payload.stocks;
}

const HISTORY_KEY = 'stock_history_v1';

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
