// Shared Greasemonkey helpers. Every network call and stored value goes through here,
// so features don't each carry their own copy (the duplication this repo is meant to remove).

const PREFIX = 'torn_aid_';

/**
 * Makes a stored value safe to use, whatever the userscript manager handed back. Tampermonkey returns exactly what was
 * stored, but others (Torn PDA's, for one) may return JSON text, an empty string for a missing key, or numbers and
 * booleans as text. A value of the wrong type used to be able to crash a panel while it rendered, which takes the whole
 * widget down with it, so the fallback's type decides what is acceptable:
 *   - missing, '' or the wrong type -> the fallback
 *   - JSON text for an object, array, number, boolean or string -> parsed
 *   - fallback null (the type is not known) -> any object or array, anything else as it is
 */
export function coerce(raw, fallback) {
  if (raw === undefined || raw === null) return fallback;
  let v = raw;
  if (typeof v === 'string') {
    const t = v.trim();
    if ((t === '' && fallback !== '') || t === 'null') return fallback; // '' is a missing key; "null" is a stored null
    const wantsString = typeof fallback === 'string';
    // JSON text: "…" for a string, or {…} [...] numbers and booleans for the rest
    if (/^["{\[]/.test(t) || (!wantsString && /^(?:-?\d+(?:\.\d+)?|true|false|null)$/.test(t))) {
      try {
        v = JSON.parse(t);
      } catch {
        v = raw;
      }
    }
  }
  if (fallback === null || fallback === undefined) return v;
  if (Array.isArray(fallback)) return Array.isArray(v) ? v : fallback;
  if (typeof fallback === 'object') return v && typeof v === 'object' && !Array.isArray(v) ? v : fallback;
  if (typeof fallback === 'number') return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return typeof v === typeof fallback ? v : fallback;
}

export function getStored(key, fallback = null) {
  try {
    return coerce(GM_getValue(PREFIX + key, fallback), fallback);
  } catch {
    return fallback; // a broken storage layer must never stop the widget from drawing
  }
}

export function setStored(key, value) {
  try {
    GM_setValue(PREFIX + key, value);
  } catch {
    // nothing sensible to do; the value just is not kept
  }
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
