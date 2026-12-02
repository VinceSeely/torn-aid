// Predicts how much of an item will be on the shelf at a future time, from what the history says: the pace it sells
// at and when it tends to refill. Pure. Everything is an estimate, and only as good as the history behind it.
import { analyseItem } from './history.js';

const OVERDUE_SOON_S = 10 * 60; // a restock only a little overdue is taken to be about to happen
const UNCERTAIN_S = 45 * 60; // YATA updates about hourly, so a restock this close to a landing could fall either side
const MAX_RESTOCKS = 60;

/** Predicted restock times in (nowS, untilS], one cycle apart, starting from the next expected one. */
export function restockTimes(analysis, nowS, untilS) {
  if (!analysis || analysis.cycleS == null || analysis.nextRestockAt == null) return [];
  const cycle = analysis.cycleS;
  let next = analysis.nextRestockAt;
  if (next <= nowS) {
    // Overdue. Just a little late means it is about to come; very late means a whole cycle was missed, so the next one
    // follows the same rhythm.
    next = nowS - next < cycle / 2 ? nowS + OVERDUE_SOON_S : next + Math.ceil((nowS - next) / cycle) * cycle;
    while (next <= nowS) next += cycle;
  }
  const out = [];
  while (next <= untilS && out.length < MAX_RESTOCKS) {
    out.push(next);
    next += cycle;
  }
  return out;
}

/**
 * Expected quantity at `atS`, starting from `current` at `nowS`. It falls at the selling pace and jumps up to the usual
 * refill level at each predicted restock. With no pace known it assumes nothing sells, and with no cycle known it
 * assumes no refill, so a thin history gives a cautious answer rather than an invented one.
 * Returns { quantity, restocks, uncertain, basis }: `uncertain` when a restock falls near `atS`, `basis` says what it
 * rested on ('cycle', 'pace' or 'none').
 */
export function forecastStock({ analysis, current, nowS, atS }) {
  if (atS <= nowS) return { quantity: current, restocks: 0, uncertain: false, basis: 'none' };
  const perHour = analysis?.depletionPerHour ?? analysis?.typicalPerHour ?? 0;
  const level = analysis?.restockLevel ?? analysis?.peak ?? current;
  const times = restockTimes(analysis, nowS, atS);
  let q = current;
  let t = nowS;
  for (const r of times) {
    q = Math.max(0, q - (perHour * (r - t)) / 3600);
    q = Math.max(q, level);
    t = r;
  }
  q = Math.max(0, q - (perHour * (atS - t)) / 3600);
  const near = restockTimes(analysis, nowS, atS + UNCERTAIN_S).some((r) => Math.abs(r - atS) <= UNCERTAIN_S);
  return { quantity: q, restocks: times.length, uncertain: near, basis: times.length ? 'cycle' : perHour > 0 ? 'pace' : 'none' };
}

/**
 * A forecast function for a whole set of countries: forecast(country, itemId, atS) -> expected quantity (a number).
 * `countries` is YATA's map (the current quantities), `history` the recorded history.
 */
export function makeForecast(countries, history, nowS) {
  const cache = new Map();
  return (key, itemId, atS) => {
    const stock = countries?.[key]?.stocks?.find((s) => s.id === itemId);
    if (!stock) return 0;
    const id = `${key}:${itemId}`;
    if (!cache.has(id)) cache.set(id, analyseItem(history?.[key]?.[itemId], nowS));
    return forecastStock({ analysis: cache.get(id), current: stock.quantity, nowS, atS }).quantity;
  };
}

/**
 * The same flight leaving at different times: for each candidate departure, the stock expected when you land, how many
 * you could buy and the profit. `option` is one entry from itemOptions. The best row is the most profit, earliest on a tie.
 */
export function departureOptions({ option, nowS, horizonS = 6 * 3600, stepS = 15 * 60 }) {
  const oneWayS = option.oneWay * 60;
  const rows = [];
  for (let d = nowS; d <= nowS + horizonS; d += stepS) {
    const landAt = d + oneWayS;
    const f = forecastStock({ analysis: option.analysis, current: option.quantity, nowS, atS: landAt });
    const units = Math.min(option.wanted, Math.floor(f.quantity));
    rows.push({
      departAt: d,
      landAt,
      expected: Math.floor(f.quantity),
      units,
      profit: option.profitPerUnit == null ? null : units * option.profitPerUnit - option.ticket,
      uncertain: f.uncertain,
      basis: f.basis,
    });
  }
  let best = 0;
  rows.forEach((r, i) => {
    if ((r.profit ?? -Infinity) > (rows[best].profit ?? -Infinity)) best = i;
  });
  return { rows, best };
}
