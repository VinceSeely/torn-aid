import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropIgnored, dropIgnoredCountries, ignoreItem, restoreItem } from '../src/planner/ignore.js';

const stocks = [{ id: 1 }, { id: 2 }, { id: 3 }];

test('ignored items are dropped from a stock list, and nothing is dropped when none are ignored', () => {
  assert.deepEqual(dropIgnored(stocks, { 2: 'B' }).map((s) => s.id), [1, 3]);
  assert.equal(dropIgnored(stocks, {}), stocks);
  assert.equal(dropIgnored(stocks, undefined), stocks);
});

test('the ignore list applies in every country', () => {
  const out = dropIgnoredCountries({ mex: { stocks }, jap: { update: 5, stocks: [{ id: 2 }] } }, { 2: 'B' });
  assert.deepEqual(out.mex.stocks.map((s) => s.id), [1, 3]);
  assert.deepEqual(out.jap.stocks, []);
  assert.equal(out.jap.update, 5);
  assert.equal(dropIgnoredCountries(undefined, { 2: 'B' }), undefined);
});

test('ignoring and restoring return new lists and keep the name', () => {
  const a = ignoreItem({}, 258, 'Jaguar Plushie');
  assert.deepEqual(a, { 258: 'Jaguar Plushie' });
  assert.deepEqual(ignoreItem(a, 9), { 258: 'Jaguar Plushie', 9: 'Item 9' });
  assert.deepEqual(restoreItem(a, 258), {});
  assert.deepEqual(a, { 258: 'Jaguar Plushie' }); // the original is untouched
});
