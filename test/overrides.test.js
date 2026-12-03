import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planOverrides } from '../src/planner/overrides.js';

const none = { cash: '1596758', pageMoney: 1596758, hours: '2', capacitySource: 'page', autoCapacity: { value: 17, source: 'page' }, bonus: 0, useBonus: false, planeSetting: 'auto' };

test('nothing is listed when every value is the detected or default one', () => {
  assert.deepEqual(planOverrides(none), []);
  assert.deepEqual(planOverrides({ ...none, cash: '', pageMoney: null, capacitySource: 'assumed', autoCapacity: { value: 15, source: 'assumed' } }), []);
});

test('each typed-over value says what resetting it would do', () => {
  const out = planOverrides({ ...none, cash: '50000', hours: '6', capacitySource: 'you', bonus: 9, useBonus: true, planeSetting: 'private' });
  assert.deepEqual(out.map((o) => o.key), ['cash', 'hours', 'capacity', 'bonus', 'plane']);
  assert.equal(out[0].label, 'Cash → $1,596,758 (from the page)');
  assert.equal(out[2].label, 'Carry → 17 (from the travel page)');
  assert.equal(out[4].label, 'Plane → Auto');
});

test('with no page values, cash resets to empty and carry to what the perks or the base give', () => {
  const out = planOverrides({ ...none, pageMoney: null, cash: '123', capacitySource: 'you', autoCapacity: { value: 17, source: 'perks' } });
  assert.equal(out.find((o) => o.key === 'cash').label, 'Cash → empty');
  assert.equal(out.find((o) => o.key === 'capacity').label, 'Carry → 17 (from your perks)');
  assert.equal(planOverrides({ ...none, capacitySource: 'you', autoCapacity: { value: 15, source: 'assumed' } }).find((o) => o.key === 'capacity').label, 'Carry → 15 (assumed)');
});

import { resolveCapacity } from '../src/planner/overrides.js';

test('what the player typed is never replaced by the page, and the page is only a fallback', () => {
  assert.deepEqual(resolveCapacity({ yours: true, saved: 17, pageCapacity: 11, lastPage: 9 }), { value: 17, source: 'you' });
  assert.deepEqual(resolveCapacity({ yours: false, saved: 5, pageCapacity: 11, lastPage: 9 }), { value: 11, source: 'page' });
  assert.deepEqual(resolveCapacity({ yours: false, saved: 5, pageCapacity: null, lastPage: 9 }), { value: 9, source: 'page-last' });
  assert.deepEqual(resolveCapacity({ yours: false, saved: 17, pageCapacity: null, lastPage: null }), { value: 15, source: 'assumed' });
  // your perks sit between the page and the last-seen value
  assert.deepEqual(resolveCapacity({ yours: false, saved: 5, pageCapacity: null, perks: 17, lastPage: 9 }), { value: 17, source: 'perks' });
  assert.deepEqual(resolveCapacity({ yours: false, saved: 5, pageCapacity: 11, perks: 17, lastPage: 9 }), { value: 11, source: 'page' });
  assert.deepEqual(resolveCapacity({ yours: true, saved: 20, pageCapacity: 11, perks: 17, lastPage: 9 }), { value: 20, source: 'you' });
});

import { bonusAlreadyCounted } from '../src/planner/overrides.js';

test('an Extra later figure that your perks already include is spotted, so it is not counted twice', () => {
  const lines = [{ source: 'faction', text: '+ 9 travel item capacity', n: 9 }, { source: 'enhancer', text: '+ 2 travel items', n: 2 }];
  assert.equal(bonusAlreadyCounted(9, lines).source, 'faction');
  assert.equal(bonusAlreadyCounted(2, lines).source, 'enhancer');
  assert.equal(bonusAlreadyCounted(5, lines), null);
  assert.equal(bonusAlreadyCounted(0, lines), null);
  assert.equal(bonusAlreadyCounted(9, undefined), null);
});
