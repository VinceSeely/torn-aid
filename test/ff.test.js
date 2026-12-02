import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEstimates, parseTargets } from '../src/api/ffscouter.js';
import { chainScore, rankForChain, statRatio } from '../src/war/ff.js';

test('parses estimates and skips players without one', () => {
  const out = parseEstimates([
    { player_id: 1, fair_fight: 2.5, bs_estimate: 1000, bs_estimate_human: '1k' },
    { player_id: 2, fair_fight: null },
  ]);
  assert.deepEqual(out, { 1: { ff: 2.5, bs: 1000, bsHuman: '1k' } });
  assert.throws(() => parseEstimates({ error: 'Invalid key' }), /Invalid key/);
});

test('parses the target search', () => {
  const list = parseTargets({ targets: [{ player_id: 5, name: 'A', level: 30, fair_fight: 2.1 }, { player_id: 0 }] });
  assert.deepEqual(list, [{ id: 5, name: 'A', level: 30, ff: 2.1, bsHuman: null }]);
  assert.throws(() => parseTargets({}), /Unexpected FFScouter answer/);
});

test('stat ratio inverts the fair fight formula', () => {
  assert.equal(statRatio(1), 0);
  assert.ok(Math.abs(statRatio(1 + 8 / 3) - 1) < 1e-9);
});

test('chain ranking: weaker-than-you by respect, then stronger weakest first, then unscored by level', () => {
  const rows = [
    { id: 1, level: 10, ff: 3 }, // ratio 0.75, low respect
    { id: 2, level: 80, ff: 3 }, // ratio 0.75, high respect
    { id: 3, level: 50, ff: 4.5 }, // ratio 1.31, stronger
    { id: 4, level: 50, ff: 6 }, // ratio 1.88, much stronger
    { id: 5, level: 70 },
    { id: 6, level: 20 },
  ];
  assert.deepEqual(rankForChain(rows).map((r) => r.id), [2, 1, 3, 4, 6, 5]);
  assert.equal(chainScore({ ff: undefined }), null);
});

import { filterByFF } from '../src/war/ff.js';

test('the fair fight filter keeps rows in range and rows with no estimate', () => {
  const rows = [{ id: 1, ff: 1.5 }, { id: 2, ff: 2.5 }, { id: 3, ff: 4 }, { id: 4, ff: null }];
  assert.deepEqual(filterByFF(rows, { min: 0, max: 3 }).map((r) => r.id), [1, 2, 4]);
  assert.deepEqual(filterByFF(rows, { min: 2, max: 0 }).map((r) => r.id), [2, 3, 4]);
  assert.deepEqual(filterByFF(rows, { min: 2, max: 3 }).map((r) => r.id), [2, 4]);
  assert.equal(filterByFF(rows, { min: 0, max: 0 }).length, 4);
});
