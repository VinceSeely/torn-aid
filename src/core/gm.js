// Shared Greasemonkey helpers. Every network call and stored value goes through here,
// so features don't each carry their own copy (the duplication this repo is meant to remove).

const PREFIX = 'torn_aid_';

export function getStored(key, fallback = null) {
  return GM_getValue(PREFIX + key, fallback);
}

export function setStored(key, value) {
  GM_setValue(PREFIX + key, value);
}

/** A request through GM_xmlhttpRequest (GET unless told otherwise), so the userscript's @connect rules apply. Resolves { status, text } for any HTTP status. */
export function request(url, label, { headers, method = 'GET', body } = {}) {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method,
      url,
      headers,
      data: body,
      timeout: 15000,
      onload: (res) => resolve({ status: res.status, text: res.responseText }),
      onerror: () => reject(new Error(`${label} network error`)),
      ontimeout: () => reject(new Error(`${label} request timed out`)),
    });
  });
}

/** GET a JSON document; rejects on a non-200 status or invalid JSON. `label` names the service in errors. */
export async function getJson(url, label, options) {
  const res = await request(url, label, options);
  if (res.status !== 200) throw new Error(`${label} HTTP ${res.status}`);
  try {
    return JSON.parse(res.text);
  } catch {
    throw new Error(`${label} sent invalid JSON`);
  }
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
