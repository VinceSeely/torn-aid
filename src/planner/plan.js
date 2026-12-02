// Flight route planning from the money and time the player has. Pure.
import { COUNTRIES } from '../data/countries.js';
import { roundTripMinutes, ticketCost } from '../data/flights.js';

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

/**
 * Chooses trips one after another until the time runs out. Each time it takes the destination with the most profit
 * per minute of flying that still fits, and the profit from a trip is cash for the next one.
 * The ticket to get there comes out of the cash first and out of the profit, so a trip must pay for its own flight
 * (the way home is taken to be free). Pass `tickets: false` to leave flight costs out.
 * With `full: true` every shelf is taken to be full enough to fill the whole carry, so the plan shows what the best
 * trips could earn rather than what today's stock allows. Unless `restock` is true, stock bought on one trip is gone for the next trip to the same country, because YATA
 * only tells us the stock now, not when it refills.
 * countries: YATA's { key: { stocks: [{ id, name, quantity, cost }] } }; prices: { itemId: marketValue }.
 */
export function planRoute({ countries, prices, capacity, money, minutes, plane = 'standard', restock = false, tickets = true, full = false }) {
  const left = {}; // remaining stock: left[country][itemId] = quantity
  for (const [key, c] of Object.entries(countries ?? {})) {
    left[key] = Object.fromEntries((c.stocks ?? []).map((s) => [s.id, s.quantity]));
  }
  const names = Object.fromEntries(Object.values(countries ?? {}).flatMap((c) => (c.stocks ?? []).map((s) => [s.id, s.name])));
  const costs = {};
  for (const [key, c] of Object.entries(countries ?? {})) costs[key] = (c.stocks ?? []).map((s) => ({ id: s.id, name: s.name, cost: s.cost, quantity: s.quantity }));

  const trips = [];
  let cash = money;
  let timeLeft = minutes;
  while (trips.length < MAX_TRIPS) {
    let best = null;
    for (const key of Object.keys(COUNTRIES)) {
      const flight = roundTripMinutes(key, plane);
      if (!flight || flight > timeLeft || !costs[key]) continue;
      const ticket = tickets ? ticketCost(key, plane) ?? 0 : 0;
      if (cash <= ticket) continue;
      const items = costs[key].map((s) => ({ ...s, quantity: full ? Infinity : restock ? s.quantity : left[key][s.id], market: prices[s.id] }));
      const basket = bestBasket(items.filter((i) => i.market != null), { capacity, money: cash - ticket });
      const net = basket.profit - ticket;
      if (net <= 0) continue;
      const perMinute = net / flight;
      if (!best || perMinute > best.perMinute) best = { key, flight, basket, ticket, net, perMinute };
    }
    if (!best) break;
    if (!restock) for (const p of best.basket.picks) left[best.key][p.id] -= p.count;
    cash += best.net;
    timeLeft -= best.flight;
    trips.push({
      key: best.key,
      country: COUNTRIES[best.key],
      minutes: best.flight,
      ticket: best.ticket,
      spend: best.basket.spend + best.ticket,
      profit: best.net,
      units: best.basket.units,
      picks: best.basket.picks.map((p) => ({ ...p, name: p.name ?? names[p.id] })),
      moneyAfter: cash,
    });
  }
  return {
    trips,
    startMoney: money,
    endMoney: cash,
    totalProfit: cash - money,
    minutesUsed: minutes - timeLeft,
    minutesLeft: timeLeft,
  };
}

/** Folds back-to-back trips to the same country into one row, keeping the first trip's basket as the example. */
export function groupTrips(trips) {
  const rows = [];
  for (const t of trips) {
    const last = rows[rows.length - 1];
    if (last && last.key === t.key) {
      last.count += 1;
      last.minutes += t.minutes;
      last.spend += t.spend;
      last.profit += t.profit;
      last.moneyAfter = t.moneyAfter;
    } else {
      rows.push({ ...t, count: 1 });
    }
  }
  return rows;
}
