import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseForeignStock } from '../src/api/yata.js';

test('returns the per-country stock map from a valid export payload', () => {
  const payload = {
    stocks: {
      mex: { update: 1700000000, stocks: [{ id: 1, name: 'A', quantity: 5, cost: 10 }] },
    },
    timestamp: 1700000100,
  };
  assert.deepEqual(parseForeignStock(payload), payload.stocks);
});

test('rejects payloads without a stocks object', () => {
  assert.throws(() => parseForeignStock(null), /Unexpected YATA payload/);
  assert.throws(() => parseForeignStock({}), /Unexpected YATA payload/);
  assert.throws(() => parseForeignStock({ stocks: null }), /Unexpected YATA payload/);
});
