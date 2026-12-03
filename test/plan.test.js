import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestBasket, groupTrips, planRoute } from '../src/planner/plan.js';
import { roundTripMinutes } from '../src/data/flights.js';

const item = (id, cost, market, quantity) => ({ id, name: `I${id}`, cost, market, quantity });

test('basket respects capacity, stock and money', () => {
  const items = [item(1, 100, 200, 5), item(2, 10, 15, 1000)];
  // capacity bites: take the 5 of item 1 (profit 100 each) then 5 of item 2
  const a = bestBasket(items, { capacity: 10, money: 1_000_000 });
  assert.deepEqual([a.units, a.profit, a.spend], [10, 5 * 100 + 5 * 5, 5 * 100 + 5 * 10]);
  // money bites: only 300 to spend
  const b = bestBasket(items, { capacity: 10, money: 300 });
  assert.ok(b.spend <= 300);
});

test('with little money it prefers the better return per dollar over per item', () => {
  // A: 1000 each, profit 100 (10% return). B: 100 each, profit 50 (50% return). Cash 1000, plenty of room.
  const items = [item(1, 1000, 1100, 10), item(2, 100, 150, 10)];
  const out = bestBasket(items, { capacity: 20, money: 1000 });
  assert.equal(out.profit, 500); // ten of B, not one of A (100)
});

test('items that would lose money or have no price are never bought', () => {
  assert.equal(bestBasket([item(1, 100, 90, 10), item(2, 5, 5, 10)], { capacity: 10, money: 1000 }).profit, 0);
});

const countries = {
  mex: { stocks: [{ id: 1, name: 'Plush', quantity: 50, cost: 100 }] },
  jap: { stocks: [{ id: 2, name: 'Flower', quantity: 500, cost: 100 }] },
};
const prices = { 1: 150, 2: 400 };

test('round trips use the plane type', () => {
  assert.equal(roundTripMinutes('mex', 'standard'), 52);
  assert.equal(roundTripMinutes('mex', 'business'), 16); // 26 * 0.3 = 7.8 -> 8 each way
  assert.equal(roundTripMinutes('nowhere'), null);
});

test('only trips that fit in the time are planned', () => {
  // 100 minutes: Mexico fits (52), Japan (450) does not.
  const plan = planRoute({ tickets: false, countries, prices, capacity: 10, money: 100_000, minutes: 100 });
  assert.ok(plan.trips.length >= 1);
  assert.ok(plan.trips.every((t) => t.key === 'mex'));
  assert.ok(plan.minutesUsed <= 100);
});

test('with enough time it goes where the profit per minute is best', () => {
  // Japan: 10 items x 300 = 3000 per 450 min (6.7/min). Mexico: 10 x 50 = 500 per 52 min (9.6/min). Mexico wins first.
  const plan = planRoute({ tickets: false, countries, prices, capacity: 10, money: 100_000, minutes: 500, restock: true });
  assert.equal(plan.trips[0].key, 'mex');
});

test('profits are reinvested, and cash limits the first trip', () => {
  const plan = planRoute({ tickets: false, countries, prices, capacity: 100, money: 1000, minutes: 200, restock: true });
  // 1000 cash buys 10 plushies, profit 500; the next trip has 1500 cash
  assert.equal(plan.trips[0].units, 10);
  assert.equal(plan.trips[0].moneyAfter, 1500);
  assert.equal(plan.trips[1].units, 15);
  assert.equal(plan.endMoney - plan.startMoney, plan.totalProfit);
});

test('without restock the same stock is not sold twice', () => {
  const plan = planRoute({ tickets: false, countries: { mex: countries.mex }, prices, capacity: 40, money: 100_000, minutes: 200 });
  const bought = plan.trips.reduce((n, t) => n + t.units, 0);
  assert.equal(bought, 50); // only 50 plushies exist
  const again = planRoute({ tickets: false, countries: { mex: countries.mex }, prices, capacity: 40, money: 100_000, minutes: 200, restock: true });
  assert.ok(again.trips.reduce((n, t) => n + t.units, 0) > 50);
});

test('no money or no time gives an empty plan', () => {
  assert.equal(planRoute({ tickets: false, countries, prices, capacity: 10, money: 0, minutes: 500 }).trips.length, 0);
  assert.equal(planRoute({ tickets: false, countries, prices, capacity: 10, money: 1000, minutes: 10 }).trips.length, 0);
});

test('back-to-back trips to one country fold into a row', () => {
  const rows = groupTrips([
    { key: 'mex', minutes: 52, spend: 1, profit: 2, moneyAfter: 5 },
    { key: 'mex', minutes: 52, spend: 1, profit: 2, moneyAfter: 7 },
    { key: 'jap', minutes: 450, spend: 1, profit: 9, moneyAfter: 16 },
  ]);
  assert.deepEqual(rows.map((r) => [r.key, r.count, r.minutes, r.profit, r.moneyAfter]), [['mex', 2, 104, 4, 7], ['jap', 1, 450, 9, 16]]);
});

test('the ticket comes out of cash and profit, and a trip has to pay for its own flight', () => {
  const only = { mex: countries.mex };
  const rich = { 1: 400 }; // 300 profit on each of the 50 plushies in stock = 15,000 before the ticket
  const free = planRoute({ tickets: false, countries: only, prices: rich, capacity: 50, money: 100_000, minutes: 60 });
  const paid = planRoute({ countries: only, prices: rich, capacity: 50, money: 100_000, minutes: 60 });
  assert.equal(paid.trips[0].ticket, 6500); // Mexico, standard
  assert.equal(paid.trips[0].profit, free.trips[0].profit - 6500);
  assert.equal(paid.trips[0].spend, free.trips[0].spend + 6500);
  // not enough profit to cover the ticket: no trip
  assert.equal(planRoute({ countries: only, prices, capacity: 10, money: 100_000, minutes: 60 }).trips.length, 0);
  // cash that cannot even buy the ticket
  assert.equal(planRoute({ countries: only, prices: rich, capacity: 50, money: 6000, minutes: 60 }).trips.length, 0);
});

test('assuming full shelves fills the whole carry instead of stopping at today\'s stock', () => {
  const only = { mex: { stocks: [{ id: 1, name: 'Plush', quantity: 5, cost: 100 }] } };
  const now = planRoute({ tickets: false, countries: only, prices: { 1: 200 }, capacity: 40, money: 1e6, minutes: 60 });
  const full = planRoute({ tickets: false, countries: only, prices: { 1: 200 }, capacity: 40, money: 1e6, minutes: 60, full: true });
  assert.equal(now.trips[0].units, 5);
  assert.equal(full.trips[0].units, 40);
  assert.equal(full.trips[0].profit, 4000);
});

test('with a forecast each trip is planned against the stock expected when it lands, and has times', () => {
  const only = { mex: { stocks: [{ id: 1, name: 'Plush', quantity: 100, cost: 100 }] } };
  const NOWS = 1_700_000_000;
  // empty at the first landing, 30 on the shelf from three hours in
  const forecast = (key, id, atS) => (atS < NOWS + 3 * 3600 ? 0 : 30);
  const plan = planRoute({ tickets: false, countries: only, prices: { 1: 200 }, capacity: 10, money: 1e6, minutes: 8 * 60, forecast, nowS: NOWS });
  assert.ok(plan.trips.length >= 1);
  // Mexico is 26 minutes each way: trips leave back to back from `now`, and nothing is bought while the forecast says empty
  assert.ok(plan.trips[0].landAt >= NOWS + 3 * 3600 - 1);
  assert.equal(plan.trips[0].landAt - plan.trips[0].departAt, 26 * 60);
  assert.equal(plan.trips[0].returnAt - plan.trips[0].departAt, 52 * 60);
  assert.equal(plan.trips[0].picks[0].expected, 30);
  // what an earlier trip bought comes off what the forecast says for the next one
  const bought = plan.trips.reduce((n, t) => n + t.units, 0);
  assert.equal(bought, 30); // 30 expected, and the forecast is not topped up by our own purchases
});

test('without a forecast the plan behaves as before, with times but no expected stock', () => {
  const only = { mex: { stocks: [{ id: 1, name: 'Plush', quantity: 100, cost: 100 }] } };
  const plan = planRoute({ tickets: false, countries: only, prices: { 1: 200 }, capacity: 10, money: 1e6, minutes: 60, nowS: 1_700_000_000 });
  assert.equal(plan.trips[0].departAt, 1_700_000_000);
  assert.equal(plan.trips[0].picks[0].expected, null);
});

test('a trip that has to wait for a restock says how long, and the wait counts as time used', () => {
  const only = { mex: { stocks: [{ id: 1, name: 'Plush', quantity: 100, cost: 100 }] } };
  const NOWS = 1_700_000_000;
  const forecast = (key, id, atS) => (atS < NOWS + 2 * 3600 ? 0 : 40); // nothing until two hours in
  const plan = planRoute({ tickets: false, countries: only, prices: { 1: 200 }, capacity: 10, money: 1e6, minutes: 4 * 60, forecast, nowS: NOWS });
  const first = plan.trips[0];
  assert.ok(first.waitMinutes > 0);
  assert.equal(first.departAt, NOWS + first.waitMinutes * 60);
  assert.ok(first.landAt >= NOWS + 2 * 3600); // it lands once the stock is back
  assert.ok(plan.minutesUsed >= first.waitMinutes + first.minutes);
  assert.ok(plan.minutesUsed <= 4 * 60);
});

// ---- rehab: the plan has to include a trip to Switzerland ----
const both = {
  mex: { stocks: [{ id: 1, name: 'Plush', quantity: 500, cost: 100 }] },
  swi: { stocks: [{ id: 2, name: 'Watch', quantity: 500, cost: 100 }] },
};
const richPrices = { 1: 400, 2: 110 }; // Mexico is very profitable, Switzerland barely

test('a plan for someone who needs rehab starts with the Switzerland trip even though it pays least', () => {
  const normal = planRoute({ tickets: false, countries: both, prices: richPrices, capacity: 10, money: 1e6, minutes: 12 * 60 });
  assert.ok(normal.trips.every((t) => t.key !== 'swi')); // left alone it never goes
  const plan = planRoute({ tickets: false, countries: both, prices: richPrices, capacity: 10, money: 1e6, minutes: 12 * 60, rehab: { key: 'swi', cost: 0 }, nowS: 1_700_000_000 });
  assert.equal(plan.trips[0].key, 'swi');
  assert.equal(plan.trips[0].rehab, true);
  assert.equal(plan.trips[0].departAt, 1_700_000_000); // straight away
  assert.deepEqual([plan.rehab.requested, plan.rehab.done, plan.rehab.unmet], [true, true, null]);
  assert.ok(plan.trips.length > 1); // and the rest of the time is still used
  assert.ok(plan.minutesUsed <= 12 * 60);
});

test('the rehab cost and the ticket come out of cash and profit, and the visit can lose money', () => {
  const plan = planRoute({ countries: both, prices: { 1: 400, 2: 100 }, capacity: 10, money: 1e6, minutes: 6 * 60, rehab: { key: 'swi', cost: 50_000 } });
  const trip = plan.trips[0];
  assert.equal(trip.rehabCost, 50_000);
  assert.equal(trip.ticket, 27_000); // Switzerland, standard
  assert.equal(trip.profit, -77_000); // nothing to earn from Watch at cost price: just the ticket and the rehab
  assert.equal(trip.spend, 77_000);
  assert.equal(trip.moneyAfter, 1e6 - 77_000);
});

test('with too little time or cash it says so and plans the rest without it', () => {
  // Switzerland is 350 minutes round trip on a standard airliner
  const noTime = planRoute({ tickets: false, countries: both, prices: richPrices, capacity: 10, money: 1e6, minutes: 200, rehab: { key: 'swi', cost: 0 } });
  assert.equal(noTime.rehab.unmet, 'time');
  assert.equal(noTime.rehab.done, false);
  assert.ok(noTime.trips.length > 0 && noTime.trips.every((t) => t.key !== 'swi'));
  const noCash = planRoute({ countries: both, prices: richPrices, capacity: 10, money: 20_000, minutes: 12 * 60, rehab: { key: 'swi', cost: 0 } });
  assert.equal(noCash.rehab.unmet, 'cash'); // the ticket alone is 27,000
  assert.ok(noCash.trips.every((t) => t.key !== 'swi'));
});

test('without rehab the result reports it was not asked for, and a rehab trip is never folded into a group', () => {
  assert.deepEqual(planRoute({ tickets: false, countries: both, prices: richPrices, capacity: 10, money: 1e6, minutes: 60 }).rehab, { requested: false, done: false, unmet: null });
  const rows = groupTrips([
    { key: 'swi', rehab: true, minutes: 350, spend: 1, profit: 1, moneyAfter: 1, returnAt: 1 },
    { key: 'swi', rehab: false, minutes: 350, spend: 1, profit: 1, moneyAfter: 1, returnAt: 2 },
  ]);
  assert.equal(rows.length, 2);
});

// ---- trips already under way, other-category fill, and the selling fee ----
const world = {
  mex: { stocks: [{ id: 1, name: 'Rose', quantity: 100, cost: 100 }, { id: 2, name: 'Xan', quantity: 100, cost: 100 }] },
  cay: { stocks: [{ id: 1, name: 'Rose', quantity: 100, cost: 100 }] },
};
const worldPrices = { 1: 200, 2: 200 };
const worldTypes = { 1: 'Flower', 2: 'Drug' };

test('the 5% fee comes off everything except flowers and plushies', () => {
  const base = { countries: world, prices: worldPrices, capacity: 10, money: 100000, minutes: 120, tickets: false, types: worldTypes };
  const none = planRoute({ ...base, fee: 0, countries: { mex: { stocks: [world.mex.stocks[1]] } } });
  const taxed = planRoute({ ...base, fee: 0.05, countries: { mex: { stocks: [world.mex.stocks[1]] } } });
  assert.equal(none.trips[0].profit, 1000); // 10 x (200 - 100)
  assert.equal(taxed.trips[0].profit, 900); // 10 x (190 - 100)
  const flowers = planRoute({ ...base, fee: 0.05, countries: { mex: { stocks: [world.mex.stocks[0]] } } });
  assert.equal(flowers.trips[0].profit, 1000); // flowers are not charged
});

test('when the chosen category runs short, the rest of the carry is filled from the others, never at a loss', () => {
  const only = { mex: { stocks: [{ id: 1, name: 'Rose', quantity: 3, cost: 100 }] } };
  const all = { mex: { stocks: [{ id: 1, name: 'Rose', quantity: 3, cost: 100 }, { id: 2, name: 'Xan', quantity: 100, cost: 100 }, { id: 3, name: 'Dud', quantity: 100, cost: 500 }] } };
  const base = { countries: only, prices: { 1: 200, 2: 200, 3: 300 }, capacity: 10, money: 100000, minutes: 60, tickets: false, types: { 1: 'Flower', 2: 'Drug', 3: 'Drug' } };
  const without = planRoute(base);
  assert.deepEqual(without.trips[0].picks.map((p) => p.name), ['Rose']);
  const withIt = planRoute({ ...base, fallback: all });
  const picks = withIt.trips[0].picks;
  assert.deepEqual(picks.map((p) => [p.name, p.count, Boolean(p.fallback)]), [['Rose', 3, false], ['Xan', 7, true]]); // Dud loses money, so it is left
  assert.ok(withIt.trips[0].profit > without.trips[0].profit);
});

test('a flight already under way: the first trip is that one, with no ticket, and shopping starts when it lands', () => {
  const nowS = 1_000_000;
  const base = { countries: world, prices: { 1: 2000, 2: 2000 }, capacity: 10, money: 100000, minutes: 240, nowS, types: worldTypes, tickets: true };
  const plan = planRoute({ ...base, start: { phase: 'outbound', key: 'mex', arriveAt: nowS + 10 * 60 } });
  const first = plan.trips[0];
  assert.equal(first.key, 'mex');
  assert.equal(first.inFlight, true);
  assert.equal(first.ticket, 0);
  assert.equal(first.landAt, nowS + 600);
  assert.equal(first.minutes, 10 + 26); // 10 minutes to land, then the standard flight home from Mexico is 26
  assert.ok(plan.trips.length > 1 && plan.trips[1].departAt >= nowS + 36 * 60); // the next trip leaves after getting home
  assert.equal(plan.start.country, 'Mexico');
});

test('already abroad: shop now, then fly home; flying home: nothing to buy and the plan starts when you land', () => {
  const nowS = 1_000_000;
  const base = { countries: world, prices: { 1: 2000, 2: 2000 }, capacity: 10, money: 100000, minutes: 240, nowS, types: worldTypes };
  const abroad = planRoute({ ...base, start: { phase: 'abroad', key: 'cay', arriveAt: null } });
  assert.equal(abroad.trips[0].key, 'cay');
  assert.equal(abroad.trips[0].landAt, nowS);
  assert.equal(abroad.trips[0].minutes, 35); // only the way home is left
  const home = planRoute({ ...base, start: { phase: 'return', key: null, arriveAt: nowS + 20 * 60 } });
  assert.ok(home.trips[0].departAt >= nowS + 20 * 60);
  assert.equal(home.trips.some((t) => t.inFlight), false);
  assert.equal(home.start.phase, 'return');
});

test('a flight that runs past the time set aside is reported, not hidden', () => {
  const nowS = 1_000_000;
  const plan = planRoute({ countries: world, prices: { 1: 2000, 2: 2000 }, capacity: 10, money: 100000, minutes: 30, nowS, types: worldTypes, start: { phase: 'outbound', key: 'mex', arriveAt: nowS + 20 * 60 } });
  assert.equal(plan.trips.length, 1);
  assert.equal(plan.overrun, 16); // 20 + 26 minutes against 30
  assert.equal(plan.minutesLeft, 0);
});

test('the market fee and the anonymous fee add up', async () => {
  const { sellFee } = await import('../src/planner/plan.js');
  assert.equal(sellFee({}), 0);
  assert.equal(sellFee({ market: true }), 0.05);
  assert.equal(sellFee({ anon: true }), 0.1);
  assert.ok(Math.abs(sellFee({ market: true, anon: true }) - 0.15) < 1e-9);
  const one = { mex: { stocks: [{ id: 2, name: 'Xan', quantity: 100, cost: 100 }] } };
  const plan = planRoute({ countries: one, prices: { 2: 200 }, capacity: 10, money: 100000, minutes: 120, tickets: false, types: { 2: 'Drug' }, fee: sellFee({ market: true, anon: true }) });
  assert.equal(plan.trips[0].profit, 700); // 10 x (170 - 100)
});
