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
