import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMarketPrices } from '../src/api/torn.js';

test('maps item ids to market values and drops items without one', () => {
  const payload = {
    items: {
      206: { name: 'Xanax', market_value: 830000 },
      1: { name: 'Hammer', market_value: 0 },
      2: { name: 'Mystery' },
    },
  };
  assert.deepEqual(parseMarketPrices(payload), { 206: 830000 });
});

test('surfaces Torn API errors with their code', () => {
  assert.throws(
    () => parseMarketPrices({ error: { code: 2, error: 'Incorrect Key' } }),
    /Torn API error 2: Incorrect Key/,
  );
});

test('rejects payloads without an items object', () => {
  assert.throws(() => parseMarketPrices(null), /Unexpected Torn items payload/);
  assert.throws(() => parseMarketPrices({ items: null }), /Unexpected Torn items payload/);
});
