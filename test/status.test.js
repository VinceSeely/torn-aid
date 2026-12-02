import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, stockStatus } from '../src/stock/status.js';

const NOW = 1_700_000_000;
const base = { observations: 6, current: 40, lastRestockAt: null, nextRestockAt: null, emptiesAt: null, outSince: null, spanS: 7200 };

test('durations are short and readable', () => {
  assert.equal(formatDuration(30), '1m');
  assert.equal(formatDuration(3725), '1h 02m');
  assert.equal(formatDuration(90000), '1d 1h');
});

test('with little history it says it is still learning', () => {
  assert.equal(stockStatus({ ...base, observations: 1 }, NOW).known, false);
  assert.equal(stockStatus(null, NOW).known, false);
});

test('it reports the last restock, the next one and when it will empty', () => {
  const s = stockStatus({ ...base, lastRestockAt: NOW - 1800, nextRestockAt: NOW + 5400, emptiesAt: NOW + 3600 }, NOW);
  assert.equal(s.text, 'restocked 30m ago · next ~1h 30m · empties ~1h 00m');
});

test('overdue restocks and out-of-stock items are called out', () => {
  assert.match(stockStatus({ ...base, nextRestockAt: NOW - 600 }, NOW).text, /restock overdue by 10m/);
  assert.match(stockStatus({ ...base, current: 0, outSince: NOW - 7200 }, NOW).text, /out for 2h 00m/);
  assert.match(stockStatus(base, NOW).text, /no restock yet/);
});
