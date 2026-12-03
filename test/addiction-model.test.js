import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  advice, apFromPct, learnDrop, level, nextDecay, pctFromAp, predictedDropPct, pushReading, rehabPlan, rehabRemoval, waitPlan,
} from '../src/addiction/model.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} is not within ${eps} of ${b}`);

test('points and penalty convert both ways, and a small amount of addiction costs nothing', () => {
  near(pctFromAp(apFromPct(7.5)), 7.5);
  near(apFromPct(0), 143);
  assert.equal(pctFromAp(100), 0); // below the base: no penalty, never negative
  assert.equal(pctFromAp(0), 0);
  assert.ok(pctFromAp(300) > 8 && pctFromAp(300) < 10); // 12 x ln(300 / 143)
});

test('each rehab removes fewer points than the one before it', () => {
  const first = rehabRemoval(0);
  assert.ok(first > 80 && first < 95); // 250,000 / 2,857
  assert.ok(rehabRemoval(50) < first);
  assert.ok(rehabRemoval(500) < rehabRemoval(50));
  assert.ok(rehabRemoval(0, 500_000) > rehabRemoval(0, 250_000)); // spending more removes more
});

test('a rehab removes a fixed number of points, so it takes more off a low penalty than a high one', () => {
  const low = predictedDropPct(5, 10);
  const high = predictedDropPct(15, 10);
  assert.ok(low > 0 && high > 0);
  assert.ok(high < low); // the same points are a smaller share of a bigger addiction
  assert.ok(low <= 5); // and it can never take off more than there is
});

test('the rehab plan counts sessions to reach the target and prices them', () => {
  const plan = rehabPlan({ pct: 12, rehabsDone: 20, targetPct: 4 });
  assert.ok(plan.rehabsNeeded >= 1);
  assert.equal(plan.totalCost, plan.rehabsNeeded * 250_000);
  assert.ok(plan.after <= 4 || plan.rehabsNeeded === 200);
  assert.deepEqual(rehabPlan({ pct: 3, rehabsDone: 0, targetPct: 4 }), { rehabsNeeded: 0, totalCost: 0, perRehab: 250_000, firstDrop: null, after: 3 });
  assert.equal(rehabPlan({ pct: null, rehabsDone: 0 }).rehabsNeeded, 0);
});

test('a drop learned from your own rehab replaces the formula', () => {
  const plan = rehabPlan({ pct: 10, rehabsDone: 5, targetPct: 4, learnedDrop: 2 });
  assert.equal(plan.rehabsNeeded, 3); // 10 -> 8 -> 6 -> 4
  assert.equal(plan.firstDrop, 2);
  assert.equal(rehabPlan({ pct: 10, rehabsDone: 5, targetPct: 4, learnedDrop: 2, cost: 100_000 }).totalCost, 300_000);
});

test('the daily decay window is in UTC, and the next one is today or tomorrow', () => {
  const at = (h, m) => Date.UTC(2026, 11, 3, h, m, 0);
  assert.equal(nextDecay(at(0, 0)).msUntil, 3.5 * 3600_000); // 03:30 is three and a half hours away
  assert.equal(nextDecay(at(3, 32)).active, true);
  assert.equal(nextDecay(at(3, 32)).msUntilEnd, 3 * 60_000); // window closes at 03:35
  assert.equal(nextDecay(at(12, 0)).msUntil, (15.5) * 3600_000); // tomorrow 03:30
});

test('waiting takes whole decays of 20 points, the first at the next window', () => {
  const nowMs = Date.UTC(2026, 11, 3, 0, 0, 0);
  const pct = pctFromAp(apFromPct(4) + 35); // 35 points above the target: two decays
  const w = waitPlan({ pct, targetPct: 4, nowMs });
  assert.equal(w.decays, 2);
  assert.equal(w.nextDecayMs, 3.5 * 3600_000);
  assert.equal(w.waitMs, 3.5 * 3600_000 + 86_400_000); // the second decay is a day after the first
  assert.ok(w.pctAfterNext < pct);
  assert.equal(waitPlan({ pct: 3, targetPct: 4, nowMs }).decays, 0);
  assert.equal(waitPlan({ pct: 3, targetPct: 4, nowMs }).waitMs, 0);
});

test('the advice says wait, rehab or nothing', () => {
  const rehab = { rehabsNeeded: 4 };
  assert.equal(advice({ pct: 3, targetPct: 4, wait: { decays: 0 }, rehab }).kind, 'ok');
  assert.equal(advice({ pct: 6, targetPct: 4, wait: { decays: 1 }, rehab }).kind, 'wait');
  assert.equal(advice({ pct: 8, targetPct: 4, wait: { decays: 2 }, rehab }).kind, 'wait');
  assert.equal(advice({ pct: 20, targetPct: 4, wait: { decays: 9 }, rehab }).kind, 'rehab');
  assert.equal(advice({ pct: null, wait: {}, rehab }).kind, 'unknown');
});

test('colour bands follow the thresholds', () => {
  assert.deepEqual([2, 5, 10, 15].map((p) => level(p)), ['ok', 'warn', 'danger', 'critical']);
  assert.equal(level(null), 'unknown');
  assert.equal(level(7, { warn: 8 }), 'ok');
});

test('readings are kept in order, repeats are skipped and the list is capped', () => {
  let h = [];
  h = pushReading(h, { t: 1000, pct: 5, rehabs: 3 });
  assert.equal(pushReading(h, { t: 1100, pct: 5, rehabs: 3 }), h); // same reading within ten minutes
  assert.equal(pushReading(h, { t: 900, pct: 6, rehabs: 3 }), h); // older than what we hold
  h = pushReading(h, { t: 1200, pct: 4.5, rehabs: 3 });
  assert.equal(h.length, 2);
  for (let i = 0; i < 100; i += 1) h = pushReading(h, { t: 2000 + i * 3600, pct: i % 7, rehabs: 3 }, 10);
  assert.equal(h.length, 10);
});

test('a rehab between two readings teaches the drop, and an odd one only nudges it', () => {
  const before = { t: 1, pct: 10, rehabs: 4 };
  assert.equal(learnDrop(before, { t: 2, pct: 7.5, rehabs: 5 }, null), 2.5);
  assert.equal(learnDrop(before, { t: 2, pct: 9, rehabs: 4 }, 2.5), 2.5); // no new rehab: unchanged
  assert.equal(learnDrop(before, { t: 2, pct: 9.8, rehabs: 5 }, 2.5), 2.5); // drop under the minimum is ignored
  assert.equal(learnDrop(before, { t: 2, pct: 5, rehabs: 5 }, 2.5), Number((2.5 * 0.65 + 5 * 0.35).toFixed(2)));
  assert.equal(learnDrop(before, { t: 2, pct: 4, rehabs: 6 }, null), 3); // two sessions: 6 points between them
  assert.equal(learnDrop(null, before, 1.5), 1.5);
});

import { effectiveTarget, workTargetPct } from '../src/addiction/model.js';

test('a working-stat penalty target becomes an addiction % using your own two readings', () => {
  assert.equal(workTargetPct(2, 8, 4), 4); // 4 pts of work penalty at 8% -> 2 pts is about 4%
  assert.equal(workTargetPct(2, 8, -4), 4); // the sign does not matter
  assert.equal(workTargetPct(0, 8, 4), null); // off
  assert.equal(workTargetPct(2, 8, null), null); // no work reading yet
  assert.equal(workTargetPct(2, 0, 4), null); // nothing to calibrate against
});

test('the plan aims for whichever target is lower', () => {
  assert.equal(effectiveTarget(4, 2.5), 2.5);
  assert.equal(effectiveTarget(4, 6), 4);
  assert.equal(effectiveTarget(4, null), 4);
});

import { projectDecay } from '../src/addiction/model.js';

test('waiting forecast: one decay a day at 03:30 TCT, stopping at the target', () => {
  const now = Date.UTC(2026, 11, 3, 14, 0); // 14:00 TCT
  const pts = projectDecay({ pct: 8, nowMs: now, targetPct: 4, maxDays: 7 });
  assert.equal(pts[0].pct, 8);
  assert.equal(pts[1].t, Date.UTC(2026, 11, 4, 3, 30) / 1000);
  assert.ok(pts[1].pct < 8);
  assert.ok(pts.length >= 3);
  assert.equal(pts[2].t - pts[1].t, 86400); // exactly a day apart, never two decays in one window
  assert.ok(pts[pts.length - 1].pct <= 4 || pts.length === 8); // reached the target, or ran out of days
  assert.deepEqual(projectDecay({ pct: 3, nowMs: now, targetPct: 4 }).length, 1); // already there: no forecast
  assert.deepEqual(projectDecay({ pct: null, nowMs: now }), []);
});
