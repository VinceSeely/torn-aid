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

test('item names that arrive as objects are turned into text, so they can never crash the screen', () => {
  const out = parseForeignStock({ stocks: { mex: { update: 1, stocks: [{ id: 1, name: { id: 1, name: 'Plush' }, quantity: 5, cost: 10 }, { id: 2, name: { id: 2 }, quantity: 1, cost: 1 }, { id: 3, name: 'Dahlia', quantity: 1, cost: 1 }] }, cay: { update: 0, stocks: [] } } });
  assert.deepEqual(out.mex.stocks.map((s) => s.name), ['Plush', 'Item 2', 'Dahlia']);
  assert.deepEqual(out.cay.stocks, []);
});
