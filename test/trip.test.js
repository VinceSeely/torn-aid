import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bringAdvice, itemOptions, leavePlan, oneWayMinutes } from '../src/stock/trip.js';

const H = 3600;
const NOW = 1_700_000_000;
const countries = {
  mex: { update: NOW, stocks: [{ id: 1, name: 'Plush', quantity: 100, cost: 100 }] },
  jap: { update: NOW, stocks: [{ id: 1, name: 'Plush', quantity: 100, cost: 50 }] },
};
const prices = { 1: 200 };

test('options are ranked by profit per minute of flying and skip countries that do not sell it', () => {
  const opts = itemOptions({ itemId: 1, countries, prices, history: {}, capacity: 10, money: 1e9, nowS: NOW });
  assert.deepEqual(opts.map((o) => o.key), ['jap', 'mex']); // both lose money on a 10-item trip; Japan loses less per minute
  assert.equal(opts.find((o) => o.key === 'mex').profit, 1000 - 6500); // 10 items x 100, less the Mexico ticket
  assert.equal(itemOptions({ itemId: 99, countries, prices, history: {}, capacity: 10, nowS: NOW }).length, 0);
});

test('money limits what can be bought', () => {
  const mex = itemOptions({ itemId: 1, countries, prices, history: {}, capacity: 10, money: 350, nowS: NOW }).find((o) => o.key === 'mex');
  assert.equal(mex.wanted, 3);
  assert.equal(mex.profit, 300 - 6500);
});

test('stock expected on arrival falls at the pace seen', () => {
  // 100 left, falling 20 an hour (140 two hours ago); Japan is 225 min = 3.75 h away, so about 25 on arrival
  const history = { jap: { 1: [[NOW - 2 * H, 140], [NOW, 100]] } };
  const jap = itemOptions({ itemId: 1, countries, prices, history, capacity: 10, nowS: NOW }).find((o) => o.key === 'jap');
  assert.equal(jap.expected, 25);
});

test('leave now when there will be enough, wait for a restock when there will not', () => {
  const base = { oneWay: 60, wanted: 10 };
  assert.equal(leavePlan({ ...base, analysis: { nextRestockAt: null }, expected: 50, nowS: NOW }).action, 'now');
  assert.equal(leavePlan({ ...base, analysis: { nextRestockAt: null }, expected: 0, nowS: NOW }).action, 'unknown');
  assert.equal(leavePlan({ ...base, analysis: { nextRestockAt: NOW - 600 }, expected: 0, nowS: NOW }).action, 'overdue');
  // restock in 3 h, flight 1 h: land 10 min after it, so leave in 2 h 10 min
  const later = leavePlan({ ...base, analysis: { nextRestockAt: NOW + 3 * H }, expected: 0, nowS: NOW });
  assert.deepEqual([later.action, later.leaveInMin, later.waitIfNowMin], ['later', 130, 130]);
  // restock in 20 min, flight 1 h: it will be refilled by the time you land
  assert.equal(leavePlan({ ...base, analysis: { nextRestockAt: NOW + 20 * 60 }, expected: 0, nowS: NOW }).action, 'now');
});

test('medical supplies are advised by how long you wait abroad', () => {
  assert.equal(bringAdvice(0).bring, false);
  assert.equal(bringAdvice(10).bring, false);
  assert.equal(bringAdvice(45).bring, true);
  assert.equal(bringAdvice(45, 60).bring, false);
  assert.equal(bringAdvice(null).bring, null);
});

test('plane type shortens the flight', () => {
  assert.equal(oneWayMinutes('mex', 'standard'), 26);
  assert.equal(oneWayMinutes('jap', 'business'), 68); // 225 * 0.3 = 67.5 -> 68
});

test('each option also reports the profit with a full shelf', () => {
  const sparse = { mex: { update: NOW, stocks: [{ id: 1, name: 'Plush', quantity: 2, cost: 100 }] } };
  const [mex] = itemOptions({ itemId: 1, countries: sparse, prices, history: {}, capacity: 10, money: 1e9, nowS: NOW });
  assert.equal(mex.profit, 2 * 100 - 6500); // only 2 on the shelf
  assert.equal(mex.profitFull, 10 * 100 - 6500); // a full carry of 10
});

test('each option says how much cash a full carry needs, ticket included, whatever money you have', () => {
  const mex = itemOptions({ itemId: 1, countries, prices, history: {}, capacity: 10, money: 350, nowS: NOW }).find((o) => o.key === 'mex');
  assert.equal(mex.fullCost, 10 * 100 + 6500); // 10 items at 100, plus the Mexico ticket
});
