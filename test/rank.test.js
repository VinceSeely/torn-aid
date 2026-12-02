import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankStock } from '../src/planner/rank.js';

test('caps units at capacity and sorts by profit', () => {
  const stock = [
    { id: 1, name: 'A', cost: 100, quantity: 50 },
    { id: 2, name: 'B', cost: 10, quantity: 500 },
  ];
  const out = rankStock(stock, { capacity: 100, marketPrices: { 1: 150, 2: 20 } });
  // A: 50 units * (150 - 100) = 2500; B: 100 units * (20 - 10) = 1000
  assert.equal(out[0].id, 1);
  assert.equal(out[0].profit, 2500);
  assert.equal(out[1].id, 2);
  assert.equal(out[1].units, 100);
  assert.equal(out[1].profit, 1000);
});

test('drops items with no market price', () => {
  const stock = [{ id: 3, name: 'C', cost: 5, quantity: 10 }];
  assert.deepEqual(rankStock(stock, { capacity: 35, marketPrices: {} }), []);
});

test('full profit is what a full carry of the item would earn, whatever is on the shelf', () => {
  const [row] = rankStock([{ id: 1, name: 'A', cost: 100, quantity: 3 }], { capacity: 35, marketPrices: { 1: 150 } });
  assert.equal(row.profit, 150); // only 3 on the shelf
  assert.equal(row.fullProfit, 1750); // 35 x 50
});
