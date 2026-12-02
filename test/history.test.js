import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyseItem, recordObservations } from '../src/stock/history.js';

const H = 3600;
const T0 = 1_700_000_000;

test('records each new update once, and ignores old or repeated ones', () => {
  let h = recordObservations({}, { mex: { update: T0, stocks: [{ id: 1, quantity: 50 }] } });
  h = recordObservations(h, { mex: { update: T0, stocks: [{ id: 1, quantity: 50 }] } }); // same update
  h = recordObservations(h, { mex: { update: T0 - 10, stocks: [{ id: 1, quantity: 99 }] } }); // older
  h = recordObservations(h, { mex: { update: T0 + H, stocks: [{ id: 1, quantity: 40 }] } });
  assert.deepEqual(h.mex[1], [[T0, 50], [T0 + H, 40]]);
});

test('an item that disappears from the list is recorded as out of stock', () => {
  let h = recordObservations({}, { mex: { update: T0, stocks: [{ id: 1, quantity: 5 }, { id: 2, quantity: 9 }] } });
  h = recordObservations(h, { mex: { update: T0 + H, stocks: [{ id: 2, quantity: 9 }] } });
  assert.deepEqual(h.mex[1], [[T0, 5], [T0 + H, 0]]);
});

test('countries with no data (update 0) are skipped, and old points are dropped', () => {
  let h = recordObservations({}, { mex: { update: 0, stocks: [] }, cay: { update: T0, stocks: [{ id: 1, quantity: 1 }] } });
  assert.equal(h.mex, undefined);
  h = recordObservations(h, { cay: { update: T0 + 8 * 24 * H, stocks: [{ id: 1, quantity: 2 }] } });
  assert.deepEqual(h.cay[1], [[T0 + 8 * 24 * H, 2]]); // the day-0 point is more than 7 days old
});

// stock refills to 100 every 4 hours and sells down about 10 an hour
const cycle = (n) => Array.from({ length: n * 4 }, (_, i) => [T0 + i * H, 100 - (i % 4) * 10]);

test('a regular cycle gives a restock interval and the next restock', () => {
  const series = cycle(3).slice(0, 10); // hours 0..9: restocks at 4h and 8h, now hour 9 with 90... see below
  const a = analyseItem(series, T0 + 9 * H);
  assert.equal(a.restocks, 2);
  assert.equal(a.cycleS, 4 * H);
  assert.equal(a.cycles, 1);
  assert.equal(a.lastRestockAt, T0 + 8 * H);
  assert.equal(a.nextRestockAt, T0 + 12 * H);
  assert.equal(a.peak, 100);
});

test('depletion pace is measured from the last restock', () => {
  const a = analyseItem([[T0, 100], [T0 + H, 80], [T0 + 2 * H, 60]], T0 + 2 * H);
  assert.equal(a.depletionPerHour, 20);
  assert.equal(a.emptiesAt, T0 + 5 * H); // 60 left at 20 an hour
  assert.equal(a.cycleS, null); // no restock seen yet, so no cycle
});

test('rises close together count as one restock', () => {
  const a = analyseItem([[T0, 10], [T0 + H, 40], [T0 + 2 * H, 80], [T0 + 3 * H, 70]], T0 + 3 * H);
  assert.equal(a.restocks, 1);
  assert.equal(a.lastRestockAt, T0 + H);
});

test('out of stock reports since when, and no data reports nothing', () => {
  const a = analyseItem([[T0, 5], [T0 + H, 0], [T0 + 2 * H, 0]], T0 + 2 * H);
  assert.equal(a.current, 0);
  assert.equal(a.outSince, T0 + H);
  const none = analyseItem([], T0);
  assert.deepEqual([none.current, none.observations, none.nextRestockAt], [null, 0, null]);
});

import { mergeHistory } from '../src/stock/history.js';

test('merging keeps each update once, in time order, from both sides', () => {
  const ours = { mex: { 1: [[T0, 50], [T0 + 2 * H, 30]] } };
  const shared = { mex: { 1: [[T0, 50], [T0 + H, 40]], 2: [[T0, 9]] }, cay: { 3: [[T0, 7]] } };
  const merged = mergeHistory(ours, shared);
  assert.deepEqual(merged.mex[1], [[T0, 50], [T0 + H, 40], [T0 + 2 * H, 30]]);
  assert.deepEqual(merged.mex[2], [[T0, 9]]);
  assert.deepEqual(merged.cay[3], [[T0, 7]]);
  assert.deepEqual(mergeHistory({}, {}), {});
  assert.deepEqual(mergeHistory(undefined, ours).mex[1].length, 2);
});

test('longer limits keep older points, and the cap applies after merging', () => {
  const old = [[T0, 1], [T0 + 7 * 24 * H, 2]];
  assert.equal(recordObservations({ mex: { 1: old } }, { mex: { update: T0 + 8 * 24 * H, stocks: [{ id: 1, quantity: 3 }] } }, { keepS: 14 * 24 * H, maxPoints: 400 }).mex[1].length, 3);
  assert.equal(recordObservations({ mex: { 1: old } }, { mex: { update: T0 + 8 * 24 * H, stocks: [{ id: 1, quantity: 3 }] } }).mex[1].length, 2); // default 7 days drops day 0
  const many = Array.from({ length: 10 }, (_, i) => [T0 + i * H, i]);
  assert.equal(mergeHistory({ m: { 1: many } }, {}, { keepS: 99 * H, maxPoints: 4 }).m[1].length, 4);
});
