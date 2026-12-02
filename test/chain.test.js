import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chainBroke, chainEnd, chainState, formatClock, lowTimerAlert } from '../src/war/chain.js';

const NOW = 1_700_000_000;

test('end prefers the exact end time, and falls back to timeout from receipt', () => {
  assert.equal(chainEnd({ timeout: 100, end: NOW + 100 }, 0), NOW + 100);
  assert.equal(chainEnd({ timeout: 100 }, (NOW - 10) * 1000), NOW + 90);
  assert.equal(chainEnd({ timeout: 0, end: NOW + 5 }, 0), 0);
  assert.equal(chainEnd(null, 0), 0);
});

test('state is running, cooldown or none, with seconds left', () => {
  const running = chainState({ current: 50, max: 100, timeout: 90, end: NOW + 90 }, NOW * 1000, NOW);
  assert.deepEqual([running.phase, running.count, running.secondsLeft], ['running', 50, 90]);
  // cooldown as a unix time, and as seconds left at receipt
  assert.equal(chainState({ current: 0, timeout: 0, cooldown: NOW + 40 }, NOW * 1000, NOW).cooldownLeft, 40);
  assert.equal(chainState({ current: 0, timeout: 0, cooldown: 300 }, NOW * 1000, NOW + 100).cooldownLeft, 200);
  assert.equal(chainState({ current: 0, timeout: 0, cooldown: 0 }, NOW * 1000, NOW).phase, 'none');
  assert.equal(chainState(null, 0, NOW).phase, 'none');
});

const cfg = { alertAt: 60, minHits: 10 };
const run = (left, count = 50) => ({ phase: 'running', count, secondsLeft: left });

test('low timer alert fires once, then re-arms after a hit', () => {
  let r = lowTimerAlert(true, run(200), cfg);
  assert.deepEqual(r, { fire: false, armed: true });
  r = lowTimerAlert(r.armed, run(60), cfg);
  assert.deepEqual(r, { fire: true, armed: false });
  r = lowTimerAlert(r.armed, run(40), cfg);
  assert.deepEqual(r, { fire: false, armed: false }); // no repeat
  r = lowTimerAlert(r.armed, run(65), cfg); // hit pushed it up, but not past the margin
  assert.equal(r.armed, false);
  r = lowTimerAlert(r.armed, run(300), cfg); // well above: re-armed
  assert.equal(r.armed, true);
  assert.equal(lowTimerAlert(true, run(30), cfg).fire, true);
});

test('no alert for short chains, with alerts off, or when not running', () => {
  assert.equal(lowTimerAlert(true, run(30, 5), cfg).fire, false);
  assert.equal(lowTimerAlert(true, run(30), { alertAt: 0, minHits: 10 }).fire, false);
  assert.equal(lowTimerAlert(true, { phase: 'none', count: 0, secondsLeft: 0 }, cfg).fire, false);
});

test('a break is a running chain that ended with fewer hits', () => {
  const after = { phase: 'cooldown', count: 0 };
  assert.equal(chainBroke(run(5, 120), after, 10), true);
  assert.equal(chainBroke(run(5, 5), after, 10), false); // too short to matter
  assert.equal(chainBroke(run(5, 120), run(100, 121), 10), false);
  assert.equal(chainBroke(null, after, 10), false);
});

test('formats clocks', () => {
  assert.equal(formatClock(65), '1:05');
  assert.equal(formatClock(3725), '1:02:05');
  assert.equal(formatClock(-3), '0:00');
});
