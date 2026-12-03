import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countryKey, parseTravelStatus } from '../src/api/travelStatus.js';

const now = 1_700_000_000;

test('country names map to the planner keys', () => {
  assert.equal(countryKey('Mexico'), 'mex');
  assert.equal(countryKey('united kingdom'), 'uni');
  assert.equal(countryKey('UAE'), 'uae');
  assert.equal(countryKey('Torn'), null);
});

test('flying out, landed abroad, flying home, and at home are told apart', () => {
  assert.deepEqual(parseTravelStatus({ travel: { destination: 'Mexico', arrival_at: now + 600, time_left: 600 } }, now), { phase: 'outbound', key: 'mex', arriveAt: now + 600 });
  assert.deepEqual(parseTravelStatus({ travel: { destination: 'Japan', time_left: 300 } }, now), { phase: 'outbound', key: 'jap', arriveAt: now + 300 });
  assert.deepEqual(parseTravelStatus({ travel: { destination: 'Mexico', arrival_at: now - 5, time_left: 0 } }, now), { phase: 'abroad', key: 'mex', arriveAt: null });
  assert.deepEqual(parseTravelStatus({ travel: { destination: 'Torn', arrival_at: now + 900, time_left: 900 } }, now), { phase: 'return', key: null, arriveAt: now + 900 });
  assert.equal(parseTravelStatus({ travel: { destination: 'Torn', time_left: 0 } }, now).phase, 'home');
  assert.equal(parseTravelStatus({}, now).phase, 'home');
  assert.equal(parseTravelStatus({ travel: { destination: { id: 1, name: 'Mexico' }, time_left: 60 } }, now).key, 'mex'); // an object is not drawn as text
});
