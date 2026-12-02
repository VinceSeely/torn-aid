import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryOf, filterByCategory, filterCountries } from '../src/planner/categories.js';
import { parseItemTypes } from '../src/api/torn.js';

test('Torn item types map to the filter categories', () => {
  assert.equal(categoryOf('Plushie'), 'plushie');
  assert.equal(categoryOf('Flower'), 'flower');
  assert.equal(categoryOf('Drug'), 'drug');
  assert.equal(categoryOf('Defensive'), 'armor');
  assert.equal(categoryOf('Primary'), 'weapon');
  assert.equal(categoryOf('Melee'), 'weapon');
  assert.equal(categoryOf('Clothing'), 'other');
  assert.equal(categoryOf('Something New'), 'other');
  assert.equal(categoryOf(undefined), 'other');
});

const types = { 1: 'Plushie', 2: 'Flower', 3: 'Defensive', 4: 'Clothing' };
const stocks = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }]; // 5 has no known type

test('filtering keeps the chosen categories, and no choice means everything', () => {
  assert.deepEqual(filterByCategory(stocks, types, []).length, 5);
  assert.deepEqual(filterByCategory(stocks, types, ['plushie', 'flower']).map((s) => s.id), [1, 2]);
  assert.deepEqual(filterByCategory(stocks, types, ['other']).map((s) => s.id), [4, 5]); // unknown counts as other
});

test('the filter applies across every country', () => {
  const out = filterCountries({ mex: { stocks }, jap: { update: 9, stocks: [{ id: 3 }] } }, types, ['armor']);
  assert.deepEqual(out.mex.stocks.map((s) => s.id), [3]);
  assert.equal(out.jap.update, 9);
  assert.equal(filterCountries(undefined, types, ['armor']), undefined);
});

test('item types are read from the items payload', () => {
  assert.deepEqual(parseItemTypes({ items: { 1: { type: 'Plushie' }, 2: {}, 3: { type: 'Drug' } } }), { 1: 'Plushie', 3: 'Drug' });
  assert.throws(() => parseItemTypes({ items: null }), /Unexpected Torn items payload/);
});
