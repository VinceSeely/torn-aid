import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attackUrl, formatCountdown, normalizeMembers, rankTargets } from '../src/war/targets.js';

const NOW = 1_700_000_000;
const raw = [
  { id: 1, name: 'Abroad', level: 50, status: { state: 'Abroad', description: 'In Mexico', until: 0 } },
  { id: 2, name: 'HospLate', level: 40, status: { state: 'Hospital', description: 'In hospital', until: NOW + 3600 } },
  { id: 3, name: 'Ready', level: 60, status: { state: 'Okay', description: 'Okay', until: 0 }, last_action: { status: 'Online' } },
  { id: 4, name: 'HospSoon', level: 30, status: { state: 'Hospital', description: 'In hospital', until: NOW + 90 } },
  { id: 5, name: 'Flying', level: 20, status: { state: 'Traveling', description: 'Traveling to UK', until: 0 } },
];

test('orders okay, then hospital by soonest, then travelling, then abroad', () => {
  const order = rankTargets(normalizeMembers(raw), NOW).map((m) => m.name);
  assert.deepEqual(order, ['Ready', 'HospSoon', 'HospLate', 'Flying', 'Abroad']);
});

test('only Okay members are attackable and hospital time left is computed', () => {
  const rows = rankTargets(normalizeMembers(raw), NOW);
  assert.equal(rows[0].attackable, true);
  assert.equal(rows[1].attackable, false);
  assert.equal(rows[1].secondsLeft, 90);
});

test('accepts a members object keyed by id and rejects a missing list', () => {
  const rows = normalizeMembers({ 7: { name: 'Keyed', status: { state: 'Okay' } } });
  assert.equal(rows[0].id, 7);
  assert.throws(() => normalizeMembers(null), /no members/);
});

test('an expired hospital timer counts as zero seconds left', () => {
  const [row] = rankTargets(normalizeMembers([{ id: 9, name: 'X', status: { state: 'Hospital', until: NOW - 5 } }]), NOW);
  assert.equal(row.secondsLeft, null);
});

test('formats countdowns and attack links', () => {
  assert.equal(formatCountdown(90), '1:30');
  assert.equal(formatCountdown(3700), '1h 01m');
  assert.equal(formatCountdown(0), 'now');
  assert.equal(attackUrl(12), 'https://www.torn.com/loader.php?sid=attack&user2ID=12');
});

import { statusLabel } from '../src/war/targets.js';

test('travel statuses get short labels', () => {
  assert.equal(statusLabel({ state: 'Traveling', description: 'Traveling to United Kingdom' }), '→ United Kingdom');
  assert.equal(statusLabel({ state: 'Traveling', description: 'Returning to Torn from Mexico' }), '← Mexico');
  assert.equal(statusLabel({ state: 'Abroad', description: 'In Switzerland' }), 'In Switzerland');
  assert.equal(statusLabel({ state: 'Federal', description: '' }), 'Federal');
});

test('member names and statuses that arrive as objects are turned into text, never drawn as objects', () => {
  const rows = normalizeMembers([{ id: 4, name: { id: 4, name: 'Dee' }, level: 20, status: { state: { name: 'Okay' }, description: { text: 'Fine' } } }]);
  assert.equal(rows[0].name, 'Dee');
  assert.equal(rows[0].state, 'Okay');
  assert.equal(rows[0].description, 'Fine');
  assert.equal(normalizeMembers([{ id: 5, name: { id: 5 }, status: {} }])[0].name, '#5');
});
