import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCooldowns, parseDebuff, parseDrugStats } from '../src/api/addiction.js';

test('the penalty is read from the icon that mentions addiction and a percentage', () => {
  const icons = [
    { id: 1, title: 'Hospital', description: 'In hospital for 2h' },
    { id: 2, title: 'Addiction', description: 'Addiction: -7.4% to all battle stats' },
  ];
  assert.equal(parseDebuff({ icons }), 7.4);
  assert.equal(parseDebuff({ icons: Object.fromEntries(icons.map((i) => [i.id, i])) }), 7.4); // keyed by id works too
  assert.equal(parseDebuff({ icons: [{ title: 'Drug addiction', description: '12 % penalty' }] }), 12);
});

test('no addiction icon means no reading, not zero', () => {
  assert.equal(parseDebuff({ icons: [{ title: 'Hospital', description: 'In hospital, 5%' }] }), null);
  assert.equal(parseDebuff({ icons: [{ title: 'Addiction', description: 'no number here' }] }), null);
  assert.equal(parseDebuff({}), null);
  assert.equal(parseDebuff(null), null);
});

test('Torn error replies are surfaced with their code', () => {
  assert.throws(() => parseDebuff({ error: { code: 2, error: 'Incorrect key' } }), /Torn API error 2/);
  assert.throws(() => parseCooldowns({ error: { code: 16, error: 'Access level too low' } }), /error 16/);
});

test('rehabs, xanax, overdoses and drugs used are read from the drug stats', () => {
  const nested = { personalstats: { drugs: { rehabilitations: { amount: 23, fee: 5000000 }, xanax: 1500, overdoses: 4, total: 1700 } } };
  assert.deepEqual(parseDrugStats(nested), { rehabs: 23, xanax: 1500, overdoses: 4, total: 1700, counts: { cannabis: null, ecstasy: null, ketamine: null, lsd: null, opium: null, pcp: null, shrooms: null, speed: null, vicodin: null, xanax: 1500 } });
  const flat = { personalstats: { rehabilitations: 7, xanax: { amount: 12 } } };
  assert.deepEqual(parseDrugStats(flat), { rehabs: 7, xanax: 12, overdoses: null, total: null, counts: { cannabis: null, ecstasy: null, ketamine: null, lsd: null, opium: null, pcp: null, shrooms: null, speed: null, vicodin: null, xanax: 12 } });
  assert.deepEqual(parseDrugStats({}), { rehabs: null, xanax: null, overdoses: null, total: null, counts: { cannabis: null, ecstasy: null, ketamine: null, lsd: null, opium: null, pcp: null, shrooms: null, speed: null, vicodin: null, xanax: null } });
});

test('cooldowns are seconds, zero when ready and null when missing', () => {
  assert.deepEqual(parseCooldowns({ cooldowns: { drug: 3600, booster: 0, medical: '120' } }), { drug: 3600, booster: 0, medical: 120 });
  assert.deepEqual(parseCooldowns({ cooldowns: { drug: -5 } }), { drug: 0, booster: null, medical: null });
  assert.deepEqual(parseCooldowns({}), { drug: null, booster: null, medical: null });
});

import { findAddictionFields } from '../src/api/addiction.js';

test('lists every field or text that mentions addiction, with where it is', () => {
  const lines = findAddictionFields({
    icons: [{ id: 1, title: 'Addiction', description: 'Addiction: -7.5% to all battle stats' }],
    employees: { 7: { effectiveness: { addiction: -7 } } },
    other: { x: 1 },
  }, 'demo');
  assert.ok(lines.includes('demo: icons.0.title = Addiction'));
  assert.ok(lines.some((l) => l.startsWith('demo: icons.0.description = Addiction: -7.5%')));
  assert.ok(lines.includes('demo: employees.7.effectiveness.addiction = -7'));
  assert.deepEqual(findAddictionFields({ a: 1 }, 'none'), []);
  assert.equal(findAddictionFields({ a: Array.from({ length: 50 }, () => 'addiction') }, 'big').length, 12); // capped
});
