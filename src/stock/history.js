// Stock history kept in this browser, and refill estimates worked out from it. Pure.
//
// YATA only publishes the stock as it is now (and refreshes that about hourly), so there is no history to fetch.
// Instead every new YATA update is recorded here as it arrives. A restock shows up as the quantity going up between
// two updates; the gaps between restocks give a rough cycle. The longer the script has been running, the better the
// estimates, and they are only ever as precise as YATA's updates, which is about an hour.

const KEEP_S = 4 * 24 * 3600; // how long a point is kept
const MAX_POINTS = 200; // per item and country
const RESTOCK_CLUSTER_S = 2 * 3600; // rises this close together are one restock

/** history: { [country]: { [itemId]: [[unixTime, quantity], ...] } }. Returns a new history with this update added. */
export function recordObservations(history, countries) {
  const out = { ...history };
  for (const [key, c] of Object.entries(countries ?? {})) {
    if (!c?.update) continue; // no data for this country yet
    const t = c.update;
    const country = { ...(out[key] ?? {}) };
    const present = new Set();
    for (const s of c.stocks ?? []) {
      present.add(String(s.id));
      country[s.id] = append(country[s.id], t, s.quantity);
    }
    // An item we have seen before that is missing now is out of stock.
    for (const id of Object.keys(country)) if (!present.has(id)) country[id] = append(country[id], t, 0);
    out[key] = country;
  }
  return out;
}

function append(series = [], t, q) {
  const last = series[series.length - 1];
  if (last && t <= last[0]) return series; // not newer than what we hold
  const next = [...series, [t, q]];
  const cutoff = t - KEEP_S;
  return next.filter((p) => p[0] >= cutoff).slice(-MAX_POINTS);
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * What the series says about one item in one country, at `nowS`:
 *   current, peak (highest seen), lastRestockAt, restocks (how many seen), cycleS (median gap between restocks) with
 *   `cycles` gaps behind it, nextRestockAt (last restock + cycle), depletionPerHour and emptiesAt (at the pace the
 *   stock has been falling since the last restock), outSince (when it was last seen hit zero).
 * Anything that cannot be worked out from the data so far is null.
 */
export function analyseItem(series, nowS) {
  const empty = { current: null, peak: null, observations: series?.length ?? 0, spanS: 0, lastRestockAt: null, restocks: 0, cycleS: null, cycles: 0, nextRestockAt: null, depletionPerHour: null, emptiesAt: null, outSince: null };
  if (!series || series.length === 0) return empty;
  const current = series[series.length - 1][1];
  const peak = Math.max(...series.map((p) => p[1]));
  const res = { ...empty, current, peak, spanS: series[series.length - 1][0] - series[0][0] };

  // Restocks: the quantity rises between two updates. Rises close together are one restock, dated at the first.
  const times = [];
  for (let i = 1; i < series.length; i += 1) {
    if (series[i][1] > series[i - 1][1]) {
      if (times.length === 0 || series[i][0] - times[times.length - 1] > RESTOCK_CLUSTER_S) times.push(series[i][0]);
    }
  }
  res.restocks = times.length;
  res.lastRestockAt = times.length ? times[times.length - 1] : null;
  if (times.length >= 2) {
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    res.cycleS = median(gaps);
    res.cycles = gaps.length;
    res.nextRestockAt = res.lastRestockAt + res.cycleS;
  }

  // Pace since the last restock: from the highest point after it down to now.
  const from = res.lastRestockAt ?? series[0][0];
  const since = series.filter((p) => p[0] >= from);
  if (since.length >= 2) {
    const top = since.reduce((a, b) => (b[1] > a[1] ? b : a));
    const last = since[since.length - 1];
    const hours = (last[0] - top[0]) / 3600;
    if (hours > 0 && top[1] > last[1]) {
      res.depletionPerHour = (top[1] - last[1]) / hours;
      res.emptiesAt = last[1] > 0 ? last[0] + (last[1] / res.depletionPerHour) * 3600 : last[0];
    }
  }

  if (current === 0) {
    let i = series.length - 1;
    while (i > 0 && series[i - 1][1] === 0) i -= 1;
    res.outSince = series[i][0];
  }
  return res;
}
