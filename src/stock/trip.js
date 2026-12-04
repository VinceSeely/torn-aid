// For one item: which country to fly to, when to leave, and whether to bring medical supplies. Pure.
import { COUNTRIES } from '../data/countries.js';
import { FLIGHT_MINUTES, PLANES, ticketCost } from '../data/flights.js';
import { forecastStock } from './forecast.js';
import { analyseItem } from './history.js';

const LAND_AFTER_RESTOCK_S = 10 * 60; // aim to land this long after a predicted restock, not on it
export const DEFAULT_WAIT_LIMIT_MIN = 15; // waiting abroad longer than this is worth bringing supplies for

export function oneWayMinutes(key, plane = 'standard') {
  const base = FLIGHT_MINUTES[key];
  return base ? Math.round(base * (PLANES[plane]?.factor ?? 1)) : null;
}

/**
 * Every country that sells the item, best first (most profit per minute of flying, after the ticket).
 * countries: YATA's map; history: see stock/history.js; prices: { itemId: marketValue }.
 */
export function itemOptions({ itemId, countries, prices, history, plane = 'standard', capacity, money = Infinity, nowS }) {
  const market = prices?.[itemId] ?? null;
  const options = [];
  for (const key of Object.keys(COUNTRIES)) {
    const stock = countries?.[key]?.stocks?.find((s) => s.id === itemId);
    const oneWay = oneWayMinutes(key, plane);
    if (!stock || !oneWay) continue;

    const analysis = analyseItem(history?.[key]?.[itemId], nowS);
    const affordable = stock.cost > 0 ? Math.floor(money / stock.cost) : capacity;
    const wanted = Math.max(0, Math.min(capacity, affordable));
    // Stock on arrival: what is there now, selling down at the pace seen and refilled at the usual restock times.
    const expected = Math.max(0, Math.floor(forecastStock({ analysis, current: stock.quantity, nowS, atS: nowS + oneWay * 60 }).quantity));
    const units = Math.min(wanted, expected);
    const profitPerUnit = market == null ? null : market - stock.cost;
    const roundTrip = oneWay * 2;
    const ticket = ticketCost(key, plane) ?? 0;
    const profit = profitPerUnit == null ? null : units * profitPerUnit - ticket; // net of the flight there
    const fullCost = capacity * stock.cost + ticket; // cash to bring for a full carry of it, ticket included
    const profitFull = profitPerUnit == null ? null : wanted * profitPerUnit - ticket; // the same with a full shelf
    options.push({
      key, country: COUNTRIES[key], cost: stock.cost, quantity: stock.quantity, expected, wanted, units, fullCost,
      market, profitPerUnit, oneWay, roundTrip, ticket, profit, profitFull, perMinute: profit == null ? null : profit / roundTrip,
      analysis, leave: leavePlan({ analysis, oneWay, expected, wanted, nowS }),
    });
  }
  return options.sort((a, b) => (b.perMinute ?? -Infinity) - (a.perMinute ?? -Infinity));
}

/**
 * When to set off. 'now': there should be enough on arrival. 'later': stock is short, but a restock is due, so leave in
 * `leaveInMin` minutes to land just after it (`waitIfNowMin` is how long you would sit abroad if you left now).
 * 'overdue': a restock was due and has not been seen, so it could come at any moment. 'unknown': no cycle seen yet.
 */
export function leavePlan({ analysis, oneWay, expected, wanted, nowS }) {
  if (expected >= wanted) return { action: 'now', leaveInMin: 0, waitIfNowMin: 0 };
  const next = analysis.nextRestockAt;
  if (next == null) return { action: 'unknown', leaveInMin: null, waitIfNowMin: null };
  if (next <= nowS) return { action: 'overdue', leaveInMin: 0, waitIfNowMin: null };
  const landIfNow = nowS + oneWay * 60;
  const target = next + LAND_AFTER_RESTOCK_S;
  if (landIfNow >= target) return { action: 'now', leaveInMin: 0, waitIfNowMin: 0 };
  return { action: 'later', leaveInMin: Math.ceil((target - landIfNow) / 60), waitIfNowMin: Math.ceil((target - landIfNow) / 60) };
}

/**
 * Whether to bring medical supplies. Flying is safe; the risk is the time spent standing in the country, so it
 * comes down to how long you will wait there. `waitMin` null means that is not known.
 */
export function bringAdvice(waitMin, limitMin = DEFAULT_WAIT_LIMIT_MIN) {
  if (waitMin == null) return { bring: null, reason: 'The restock time is not known yet, so the wait abroad cannot be worked out. Bring them if you expect to wait.' };
  if (waitMin > limitMin) return { bring: true, reason: `You would wait about ${waitMin} min abroad, which is over your ${limitMin} min limit.` };
  return { bring: false, reason: waitMin > 0 ? `Only about ${waitMin} min abroad, under your ${limitMin} min limit.` : 'You land with stock available and can leave straight away.' };
}
