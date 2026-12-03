import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEmployee, parseWho, partLabel } from '../src/api/work.js';
import { parseDrugStats } from '../src/api/addiction.js';

test('who the key belongs to', () => {
  assert.deepEqual(parseWho({ profile: { id: 7, name: 'Ann' } }), { id: 7, name: 'Ann' });
  assert.equal(parseWho({}), null);
  assert.throws(() => parseWho({ error: { code: 2, error: 'Incorrect key' } }), /error 2/);
});

const employees = [
  { id: 3, name: 'Bob', position: 'Cook', effectiveness: { working_stats: 20, addiction: -2 } },
  { id: 7, name: 'Ann', position: 'Manager', days_in_company: 120, effectiveness: { working_stats: 45, settled_in: 10, addiction: -7, merits: 3, total: 51, note: 'ignored' } },
];

test('your record is found by player id and its numeric parts are listed as sent', () => {
  const e = parseEmployee({ employees }, { id: 7, name: 'Ann' });
  assert.equal(e.position, 'Manager');
  assert.equal(e.days, 120);
  assert.deepEqual(e.effectiveness, { working_stats: 45, settled_in: 10, addiction: -7, merits: 3, total: 51 }); // the text one is left out
  assert.equal(e.total, 51);
});

test('an employee list keyed by id, or a record found only by name, still works', () => {
  const keyed = { employees: { 3: employees[0], 7: employees[1] } };
  assert.equal(parseEmployee(keyed, { id: 7, name: 'Ann' }).position, 'Manager');
  const noIds = { employees: [{ name: 'Ann', position: 'Boss', effectiveness: { addiction: -1 } }] };
  assert.equal(parseEmployee(noIds, { id: 7, name: 'Ann' }).effectiveness.addiction, -1);
});

test('not being in the list, or a refused request, is reported plainly', () => {
  assert.equal(parseEmployee({ employees }, { id: 99, name: 'Nobody' }), null);
  assert.equal(parseEmployee({}, { id: 7, name: 'Ann' }), null);
  assert.throws(() => parseEmployee({ error: { code: 16, error: 'Access level of this key is not high enough' } }, { id: 7 }), /error 16/);
});

test('a record with no effectiveness gives an empty breakdown, not a crash', () => {
  const e = parseEmployee({ employees: [{ id: 7, name: 'Ann' }] }, { id: 7, name: 'Ann' });
  assert.deepEqual(e.effectiveness, {});
  assert.equal(e.total, null);
});

test('part names are made readable', () => {
  assert.equal(partLabel('settled_in'), 'Settled in');
  assert.equal(partLabel('addiction'), 'Addiction');
  assert.equal(partLabel('director_education'), 'Director education');
});

test('drug stats now carry every drug count for the company tracker', () => {
  const stats = parseDrugStats({ personalstats: { drugs: { xanax: 100, ecstasy: 5, lsd: '3', rehabilitations: { amount: 2 } } } });
  assert.equal(stats.counts.xanax, 100);
  assert.equal(stats.counts.ecstasy, 5);
  assert.equal(stats.counts.lsd, 3);
  assert.equal(stats.counts.opium, null); // not given
  assert.equal(stats.rehabs, 2);
});

test('a position sent as an object, and effectiveness parts sent as small objects, are read safely', () => {
  const payload = { employees: [{ id: 7, name: 'Ann', position: { id: 3, name: 'Manager' }, days_in_company: '120', effectiveness: { working_stats: { value: 45 }, addiction: { amount: -7 }, settled_in: 10, note: { text: 'ignored' }, total: '51' } }] };
  const e = parseEmployee(payload, { id: 7, name: 'Ann' });
  assert.equal(e.position, 'Manager'); // used to reach the screen as an object and crash it
  assert.equal(e.days, 120);
  assert.deepEqual(e.effectiveness, { working_stats: 45, addiction: -7, settled_in: 10, total: 51 });
  assert.equal(parseEmployee({ employees: [{ id: 7, position: [1, 2] }] }, { id: 7 }).position, null);
  assert.equal(parseEmployee({ employees: [{ id: 7, position: { id: 3 } }] }, { id: 7 }).position, null); // nothing to show, never an object
});
