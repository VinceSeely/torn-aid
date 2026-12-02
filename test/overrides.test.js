import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planOverrides } from '../src/planner/overrides.js';

const none = { cash: '1596758', pageMoney: 1596758, hours: '2', capacitySource: 'page', pageCapacity: 17, bonus: 0, useBonus: false, planeSetting: 'auto' };

test('nothing is listed when every value is the detected or default one', () => {
  assert.deepEqual(planOverrides(none), []);
  assert.deepEqual(planOverrides({ ...none, cash: '', pageMoney: null, capacitySource: 'assumed', pageCapacity: null }), []);
});

test('each typed-over value says what resetting it would do', () => {
  const out = planOverrides({ ...none, cash: '50000', hours: '6', capacitySource: 'you', bonus: 9, useBonus: true, planeSetting: 'private' });
  assert.deepEqual(out.map((o) => o.key), ['cash', 'hours', 'capacity', 'bonus', 'plane']);
  assert.equal(out[0].label, 'Cash → $1,596,758 (from the page)');
  assert.equal(out[2].label, 'Carry → 17 (from the travel page)');
  assert.equal(out[4].label, 'Plane → Auto');
});

test('with no page values, cash resets to empty and carry to the assumed 5', () => {
  const out = planOverrides({ ...none, pageMoney: null, cash: '123', capacitySource: 'you', pageCapacity: null });
  assert.equal(out.find((o) => o.key === 'cash').label, 'Cash → empty');
  assert.equal(out.find((o) => o.key === 'capacity').label, 'Carry → 5 (assumed)');
});
