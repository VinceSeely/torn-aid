// Client for YATA's public foreign-stock export.
// Endpoint verified from YATA source: api/urls.py maps v1/travel/export/ to travel.exportStocks,
// which returns { stocks: { <country_key>: { update, stocks: [{ id, name, quantity, cost }] } }, timestamp }.
// The server caches this payload for one hour, so polling faster gains nothing.

export const YATA_EXPORT_URL = 'https://yata.yt/api/v1/travel/export/';
const CACHE_KEY = 'torn_aid_foreign_stock_v1';
const CLIENT_TTL_MS = 5 * 60 * 1000;

function getJson(url) {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      url,
      timeout: 15000,
      onload: (res) => {
        if (res.status !== 200) return reject(new Error(`YATA HTTP ${res.status}`));
        try {
          resolve(JSON.parse(res.responseText));
        } catch (err) {
          reject(err);
        }
      },
      onerror: () => reject(new Error('YATA network error')),
      ontimeout: () => reject(new Error('YATA request timed out')),
    });
  });
}

export function parseForeignStock(payload) {
  if (!payload || typeof payload.stocks !== 'object' || payload.stocks === null) {
    throw new Error('Unexpected YATA payload');
  }
  return payload.stocks;
}

async function fetchForeignStock() {
  const payload = await getJson(YATA_EXPORT_URL);
  const entry = {
    fetchedAt: Date.now(),
    countries: parseForeignStock(payload),
    serverTimestamp: payload.timestamp ?? null,
  };
  GM_setValue(CACHE_KEY, entry);
  return entry;
}

/**
 * Returns foreign stock, using a short client-side cache.
 * If YATA fails and a cached copy exists, returns it with stale: true
 * so the UI can say the data is old instead of showing nothing.
 */
export async function getForeignStock() {
  const cached = GM_getValue(CACHE_KEY, null);
  if (cached && Date.now() - cached.fetchedAt < CLIENT_TTL_MS) {
    return { ...cached, stale: false };
  }
  try {
    return { ...(await fetchForeignStock()), stale: false };
  } catch (err) {
    if (cached) return { ...cached, stale: true, error: err.message };
    throw err;
  }
}
