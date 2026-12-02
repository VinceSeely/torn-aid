// Shared Greasemonkey helpers. Every network call and stored value goes through here,
// so features don't each carry their own copy (the duplication this repo is meant to remove).

const PREFIX = 'torn_aid_';

export function getStored(key, fallback = null) {
  return GM_getValue(PREFIX + key, fallback);
}

export function setStored(key, value) {
  GM_setValue(PREFIX + key, value);
}

/**
 * GET a JSON document with GM_xmlhttpRequest, so the userscript's @connect rules apply.
 * `label` names the service in error messages, e.g. "YATA".
 */
export function getJson(url, label, { headers } = {}) {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      url,
      headers,
      timeout: 15000,
      onload: (res) => {
        if (res.status !== 200) return reject(new Error(`${label} HTTP ${res.status}`));
        try {
          resolve(JSON.parse(res.responseText));
        } catch (err) {
          reject(err);
        }
      },
      onerror: () => reject(new Error(`${label} network error`)),
      ontimeout: () => reject(new Error(`${label} request timed out`)),
    });
  });
}

/**
 * Returns a cached value if it is younger than ttlMs, otherwise calls load() and caches the result.
 * If load() fails and a cached copy exists, returns that copy with stale: true.
 */
export async function cached(key, ttlMs, load) {
  const entry = getStored(key, null);
  if (entry && Date.now() - entry.fetchedAt < ttlMs) return { ...entry, stale: false };
  try {
    const fresh = { ...(await load()), fetchedAt: Date.now() };
    setStored(key, fresh);
    return { ...fresh, stale: false };
  } catch (err) {
    if (entry) return { ...entry, stale: true, error: err.message };
    throw err;
  }
}
