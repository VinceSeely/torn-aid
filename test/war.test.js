import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseEnemy, readWar, warSummary } from '../src/war/war.js';
import { dueAlerts } from '../src/war/alerts.js';

const NOW = 1_700_000_000;
const ranked = {
  war_id: 9, start: NOW - 3600, end: 0, target: 5000,
  factions: [{ id: 1, name: 'Us', score: 3000, chain: 40 }, { id: 2, name: 'Them', score: 1000, chain: 12 }],
};

test('reads the enemy and both scores from a live war', () => {
  const war = readWar(ranked, 1, NOW);
  assert.equal(war.enemy.id, 2);
  assert.equal(war.ours.score, 3000);
  assert.equal(readWar(ranked, 2, NOW).enemy.id, 1);
});

test('no war, a finished war, or an unknown faction all read as none', () => {
  assert.equal(readWar(null, 1, NOW), null);
  assert.equal(readWar({ ...ranked, winner: 1 }, 1, NOW), null);
  assert.equal(readWar({ ...ranked, end: NOW - 1 }, 1, NOW), null);
  assert.equal(readWar(ranked, 99, NOW), null);
});

test('summary gives lead, share of target and phase', () => {
  const s = warSummary(readWar(ranked, 1, NOW), NOW);
  assert.deepEqual([s.phase, s.lead, s.behind, s.share], ['live', 2000, false, 40]);
  const up = warSummary(readWar({ ...ranked, start: NOW + 120 }, 1, NOW), NOW);
  assert.deepEqual([up.phase, up.startsIn], ['upcoming', 120]);
  assert.equal(warSummary(readWar({ ...ranked, factions: [{ id: 1, score: 0 }, { id: 2, score: 800 }] }, 1, NOW), NOW).behind, true);
});

test('the war enemy overrides a manual faction; otherwise the manual one is used', () => {
  assert.deepEqual(chooseEnemy(readWar(ranked, 1, NOW), '777'), { id: 2, name: 'Them', source: 'war' });
  assert.deepEqual(chooseEnemy(null, ' 777 '), { id: 777, name: 'Faction 777', source: 'manual' });
  assert.equal(chooseEnemy(null, ''), null);
});

test('alerts fire for watched members whose timer ran out or who are already Okay', () => {
  const rows = [
    { id: 1, state: 'Hospital', until: NOW - 1 },
    { id: 2, state: 'Hospital', until: NOW + 60 },
    { id: 3, state: 'Okay', until: 0 },
    { id: 4, state: 'Hospital', until: NOW - 1 },
  ];
  assert.deepEqual(dueAlerts(rows, [1, 2, 3], NOW).map((r) => r.id), [1, 3]);
  assert.deepEqual(dueAlerts(rows, [], NOW), []);
});

import { warIsLive } from '../src/war/war.js';

test('a war is live only once its start time has passed', () => {
  const war = readWar(ranked, 1, NOW);
  assert.equal(warIsLive(war, NOW), true);
  assert.equal(warIsLive(readWar({ ...ranked, start: NOW + 120 }, 1, NOW), NOW), false);
  assert.equal(warIsLive(readWar({ ...ranked, start: NOW + 120 }, 1, NOW), NOW + 120), true);
  assert.equal(warIsLive(null, NOW), false);
});

test('faction names and scores that arrive as objects or text never reach the screen as objects', () => {
  const odd = { war_id: 1, start: NOW - 60, end: 0, target: 100, factions: [{ id: 1, name: { id: 1, name: 'Us' }, score: '12', chain: { value: 3 } }, { id: 2, name: { id: 2 }, score: { amount: 8 } }] };
  const war = readWar(odd, 1, NOW);
  assert.equal(war.ours.name, 'Us');
  assert.equal(war.ours.score, 12);
  assert.equal(war.ours.chain, 3);
  assert.equal(war.enemy.name, 'the enemy'); // nothing usable: a plain word, not an object
  assert.equal(war.enemy.score, 8);
});
