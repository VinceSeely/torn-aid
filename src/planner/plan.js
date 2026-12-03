// Flight route planning from the money and time the player has. Pure.
import { COUNTRIES } from '../data/countries.js';
import { roundTripMinutes, ticketCost } from '../data/flights.js';
import { categoryOf } from './categories.js';

/** The item market's cut when you sell. Flowers and plushies are left out of it (they go to the shop). */
export const SELL_FEE = 0.05;
export const ANON_FEE = 0.1; // listing anonymously costs a further 10%
/** The total cut taken off a sale: the market's 5% and/or the anonymous listing's 10%, which add up (15% with both). */
export const sellFee = ({ market = false, anon = false } = {}) => (market ? SELL_FEE : 0) + (anon ? ANON_FEE : 0);
const FEE_FREE = new Set(['plushie', 'flower']);


/**
 * The best basket to bring back from one country: maximise profit with at most `capacity` items, spending at most
 * `money`, and no more of an item than is in stock. Two limits at once is a hard problem to solve exactly, so this
 * fills the basket greedily in several orders (by profit per item, by profit per dollar spent, and mixes of the two)
 * and keeps the best result. It is an estimate, and it is exact when only one of the two limits bites.
 * items: [{ id, name, cost, quantity, market }]
 */
export function bestBasket(items, { capacity, money }) {
  const sellable = items.filter((i) => i.quantity > 0 && i.cost > 0 && i.market > i.cost);
  const orders = [0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1, 1.5].map((lambda) => (a, b) => score(b, lambda) - score(a, lambda));
  orders.push((a, b) => (b.market - b.cost) / b.cost - (a.market - a.cost) / a.cost); // profit per dollar

  let best = { picks: [], spend: 0, profit: 0, units: 0 };
  for (const order of orders) {
    const basket = fill([...sellable].sort(order), capacity, money);
    if (basket.profit > best.profit) best = basket;
  }
  return best;
}

const score = (item, lambda) => item.market - item.cost - lambda * item.cost;

function fill(sorted, capacity, money) {
  let room = capacity;
  let cash = money;
  const basket = { picks: [], spend: 0, profit: 0, units: 0 };
  for (const item of sorted) {
    const count = Math.min(item.quantity, room, Math.floor(cash / item.cost));
    if (count <= 0) continue;
    basket.picks.push({ id: item.id, name: item.name, count, cost: item.cost, market: item.market });
    basket.spend += count * item.cost;
    basket.profit += count * (item.market - item.cost);
    basket.units += count;
    room -= count;
    cash -= count * item.cost;
  }
  return basket;
}

const MAX_TRIPS = 80;
const WAIT_STEP_MIN = 15; // how finely departure delays are tried when a forecast is in use

/**
 * Chooses trips one after another until the time runs out. Each time it takes the destination with the most profit
 * per minute of flying that still fits, and the profit from a trip is cash for the next one.
 * The ticket to get there comes out of the cash first and out of the profit, so a trip must pay for its own flight
 * (the way home is taken to be free). Pass `tickets: false` to leave flight costs out.
 * With `full: true` every shelf is taken to be full enough to fill the whole carry, so the plan shows what the best
 * trips could earn rather than what today's stock allows.
 * With a `forecast` function (see stock/forecast.js) each trip is planned against the stock expected when it lands, not
 * today's shelf: trips are back to back from `nowS`, so every trip gets a departure and a landing time, and stock bought
 * on earlier trips is taken off what the forecast says. Unless `restock` is true, stock bought on one trip is gone for the next trip to the same country, because YATA
 * only tells us the stock now, not when it refills.
 * countries: YATA's { key: { stocks: [{ id, name, quantity, cost }] } }; prices: { itemId: marketValue }.
 * `fallback` is the same map without the category filter: when the chosen categories cannot fill the carry, the room left
 * is filled with the best of the rest (only ever at a profit, so never a loss). `fee` (for example SELL_FEE) is taken off
 * what everything but flowers and plushies sells for, using `types` ({ itemId: type }).
 * `start` says the player is already travelling: { phase: 'outbound' | 'return' | 'abroad', key, arriveAt (seconds) }.
 * Outbound means on the way to `key` (the first trip is that one, already paid for, and shopping starts when it lands),
 * abroad means already in `key`, and return means flying home (nothing to buy; the plan starts when they land).
 */
export function planRoute({ countries, prices, capacity, money, minutes, plane = 'standard', restock = false, tickets = true, full = false, forecast = null, rehab = null, fallback = null, types = {}, fee = 0, start = null, nowS = Math.floor(Date.now() / 1000) }) {
  const preferred = {}; // preferred[country] = Set of item ids from the chosen categories
  for (const [key, c] of Object.entries(countries ?? {})) preferred[key] = new Set((c.stocks ?? []).map((s) => s.id));
  const universe = fallback ?? countries ?? {};
  const left = {}; // remaining stock: left[country][itemId] = quantity
  for (const [key, c] of Object.entries(universe)) {
    left[key] = Object.fromEntries((c.stocks ?? []).map((s) => [s.id, s.quantity]));
  }
  const names = Object.fromEntries(Object.values(universe).flatMap((c) => (c.stocks ?? []).map((s) => [s.id, s.name])));
  const costs = {};
  for (const [key, c] of Object.entries(universe)) costs[key] = (c.stocks ?? []).map((s) => ({ id: s.id, name: s.name, cost: s.cost, quantity: s.quantity }));
  // what an item really sells for after the item market's cut
  const sellsFor = (id) => (fee > 0 && !FEE_FREE.has(categoryOf(types[id])) ? prices[id] * (1 - fee) : prices[id]);

  const bought = {}; // stock taken on earlier trips, for use with a forecast: bought[country][itemId]
  const trips = [];
  let cash = money;
  let elapsed = 0; // minutes used so far, flying and waiting
  // With a forecast, leaving later can land after a restock, so each destination is tried at several departure delays.
  const delays = forecast && !full ? Array.from({ length: Math.floor(minutes / WAIT_STEP_MIN) + 1 }, (_, i) => i * WAIT_STEP_MIN) : [0];

  // The best basket for flying to `key` after waiting `wait` minutes, or null if it does not fit or cannot be paid for.
  // `extra` is a fixed cost of the visit on top of the ticket (rehab).
  // `lead` is a flight already under way: { toLand, back } minutes until it lands and the way home after; its ticket is paid.
  function candidate(key, wait, extra = 0, lead = null) {
    const flight = lead ? lead.toLand + lead.back : roundTripMinutes(key, plane);
    if (!flight || !costs[key] || (!lead && elapsed + wait + flight > minutes)) return null;
    const ticket = !lead && tickets ? ticketCost(key, plane) ?? 0 : 0;
    if (cash <= ticket + extra && !(lead && extra === 0)) return null;
    const departAt = lead ? nowS : nowS + (elapsed + wait) * 60;
    const landAt = lead ? nowS + lead.toLand * 60 : departAt + (flight / 2) * 60; // the flight there is half the round trip
    const expected = (s) => {
      if (full) return Infinity;
      if (forecast) return Math.max(0, Math.floor(forecast(key, s.id, landAt)) - (restock ? 0 : bought[key]?.[s.id] ?? 0));
      return restock ? s.quantity : left[key][s.id];
    };
    const items = costs[key].map((s) => ({ ...s, quantity: expected(s), market: prices[s.id] == null ? null : sellsFor(s.id), preferred: preferred[key]?.has(s.id) ?? false })).filter((i) => i.market != null);
    const budget = Math.max(0, cash - ticket - extra);
    let basket = bestBasket(items.filter((i) => i.preferred), { capacity, money: budget });
    if (fallback && basket.units < capacity) { // the chosen categories could not fill the carry: add the best of the rest
      const more = bestBasket(items.filter((i) => !i.preferred), { capacity: capacity - basket.units, money: budget - basket.spend });
      basket = {
        picks: [...basket.picks, ...more.picks.map((p) => ({ ...p, fallback: true }))],
        spend: basket.spend + more.spend, profit: basket.profit + more.profit, units: basket.units + more.units,
      };
    }
    const net = basket.profit - ticket - extra;
    return { key, flight, wait, basket, ticket, extra, net, perMinute: net / (wait + flight), departAt, landAt, items };
  }

  function take(best, rehabTrip = false, inFlight = false) {
    if (!restock) for (const p of best.basket.picks) left[best.key][p.id] -= p.count;
    if (forecast) {
      bought[best.key] ??= {};
      for (const p of best.basket.picks) bought[best.key][p.id] = (bought[best.key][p.id] ?? 0) + p.count;
    }
    cash += best.net;
    elapsed += best.wait + best.flight;
    trips.push({
      key: best.key,
      country: COUNTRIES[best.key],
      rehab: rehabTrip,
      inFlight, // the flight was already under way (or landed) when the plan was made
      minutes: best.flight,
      waitMinutes: best.wait, // time spent waiting at home before this trip left (0 without a forecast)
      departAt: best.departAt,
      landAt: best.landAt,
      returnAt: best.departAt + best.flight * 60,
      ticket: best.ticket,
      rehabCost: best.extra,
      spend: best.basket.spend + best.ticket + best.extra,
      profit: best.net,
      units: best.basket.units,
      // `expected` is how many were predicted to be on the shelf when you land (null when no forecast was used)
      picks: best.basket.picks.map((p) => {
        const q = best.items.find((i) => i.id === p.id)?.quantity;
        return { ...p, name: p.name ?? names[p.id], expected: forecast && Number.isFinite(q) ? q : null };
      }),
      moneyAfter: cash,
    });
  }

  // Rehab is only in one country, so a plan for someone who needs it starts with that trip, leaving straight away, and
  // keeps whatever profit its shopping makes. If there is no time or cash for it, the plan says so and carries on without.
  const rehabState = { requested: Boolean(rehab), done: false, unmet: null };
  // A trip already under way comes first. The ticket is paid, so it costs nothing more; if it is to the rehab country
  // the rehab happens on it.
  let startInfo = null;
  if (start && (start.phase === 'return' || COUNTRIES[start.key])) {
    const toLand = Math.max(0, ((Number(start.arriveAt) || nowS) - nowS) / 60);
    const back = start.key ? (roundTripMinutes(start.key, plane) ?? 0) / 2 : 0;
    if (start.phase === 'return') {
      elapsed = toLand;
    } else if (costs[start.key] && back > 0) {
      const extra = rehab && rehab.key === start.key ? Math.max(0, Number(rehab.cost) || 0) : 0;
      const lead = candidate(start.key, 0, extra, { toLand, back });
      if (lead) {
        take(lead, Boolean(rehab && rehab.key === start.key), true);
        if (rehab && rehab.key === start.key) rehabState.done = true;
      } else {
        elapsed = toLand + back;
      }
    }
    startInfo = { phase: start.phase, key: start.key ?? null, country: COUNTRIES[start.key] ?? null, minutesToLand: toLand };
  }
  if (rehab && !rehabState.done) {
    const first = candidate(rehab.key, 0, Math.max(0, Number(rehab.cost) || 0));
    if (!first) {
      const flight = roundTripMinutes(rehab.key, plane);
      rehabState.unmet = !flight || elapsed + flight > minutes ? 'time' : 'cash';
    } else {
      take(first, true);
      rehabState.done = true;
    }
  }

  while (trips.length < MAX_TRIPS) {
    let best = null;
    for (const key of Object.keys(COUNTRIES)) {
      for (const wait of delays) {
        const c = candidate(key, wait);
        if (!c) {
          if (elapsed + wait + (roundTripMinutes(key, plane) ?? Infinity) > minutes) break;
          continue;
        }
        if (c.net <= 0) continue;
        // waiting counts against the trip, so a long wait must be worth it
        if (!best || c.perMinute > best.perMinute) best = c;
      }
    }
    if (!best) break;
    take(best);
  }
  return {
    trips,
    startMoney: money,
    endMoney: cash,
    totalProfit: cash - money,
    minutesUsed: elapsed,
    minutesLeft: Math.max(0, minutes - elapsed),
    overrun: Math.max(0, elapsed - minutes), // minutes the flight already under way goes past the time set aside
    start: startInfo,
    rehab: rehabState,
  };
}

/** Folds back-to-back trips to the same country into one row, keeping the first trip's basket as the example. */
export function groupTrips(trips) {
  const rows = [];
  for (const t of trips) {
    const last = rows[rows.length - 1];
    if (last && last.key === t.key && !last.rehab && !t.rehab && !last.inFlight && !t.inFlight) { // a rehab trip is its own row
      last.count += 1;
      last.minutes += t.minutes;
      last.spend += t.spend;
      last.profit += t.profit;
      last.moneyAfter = t.moneyAfter;
      last.returnAt = t.returnAt; // the group runs from the first departure to the last return
    } else {
      rows.push({ ...t, count: 1 });
    }
  }
  return rows;
}
