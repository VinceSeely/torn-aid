import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forecast, lastBoundary, newTrack, nextBoundary, observe } from '../src/addiction/company.js';

const H = 3_600_000;
const MIN = 60_000;
const day = (d, h = 0, m = 0) => Date.UTC(2026, 11, d, h, m);
const counts = (o = {}) => ({ cannabis: 0, ecstasy: 0, ketamine: 0, lsd: 0, opium: 0, pcp: 0, shrooms: 0, speed: 0, vicodin: 0, xanax: 0, ...o });

test('the company update is at 16:00 TCT, and the next one is a day after the last', () => {
  assert.equal(lastBoundary(day(3, 18)), day(3, 16));
  assert.equal(lastBoundary(day(3, 10)), day(2, 16)); // before today's update: yesterday's
  assert.equal(lastBoundary(day(3, 16)), day(3, 16));
  assert.equal(nextBoundary(day(3, 18)), day(4, 16));
});

test('nothing is forecast until an official figure has been seen', () => {
  const t = observe(newTrack(), { t: day(3, 17), counts: counts(), rehabs: 5 }, null, 250_000);
  assert.equal(forecast(t, day(3, 17)), null);
});

test('with an official figure and no drugs, decay alone eases the penalty a little', () => {
  // official -10 points at today's update; one day of decay is 20 points, about 0.6 of a company point
  let t = observe(newTrack(), { t: day(3, 17), counts: counts(), rehabs: 5 }, { points: -10, at: day(3, 16, 30) }, 250_000);
  const f = forecast(t, day(3, 18));
  assert.equal(f.official, -10);
  assert.equal(f.decayAP, 20);
  assert.equal(f.predicted, -9); // 10 - 20/35 = 9.43, shown as -9
  assert.equal(f.nextAt, day(4, 16));
});

test('doses taken since the update raise the forecast by their points over 35', () => {
  let t = observe(newTrack(), { t: day(3, 16, 20), counts: counts({ xanax: 100 }), rehabs: 5 }, { points: -10, at: day(3, 16, 30) }, 250_000);
  t = observe(t, { t: day(3, 20), counts: counts({ xanax: 104 }), rehabs: 5 }, { points: -10, at: day(3, 20) }, 250_000);
  const f = forecast(t, day(3, 20));
  assert.equal(f.ap, 4 * 35);
  assert.deepEqual(f.drugs, { xanax: 4 });
  // 10 + (140 - 20) / 35 = 13.43
  assert.equal(f.predicted, -13);
});

test('a rehab takes points off, using how many you had done', () => {
  let t = observe(newTrack(), { t: day(3, 17), counts: counts(), rehabs: 5 }, { points: -10, at: day(3, 16, 30) }, 250_000);
  t = observe(t, { t: day(3, 19), counts: counts(), rehabs: 6 }, { points: -10, at: day(3, 19) }, 250_000);
  const f = forecast(t, day(3, 19));
  assert.equal(f.rehabs, 1);
  assert.ok(f.rehabAP > 70 && f.rehabAP < 95); // 250,000 / (2,857 + 12.85 x 5)
  assert.ok(f.predicted >= -8 && f.predicted <= -6);
});

test('the figure is never forecast above zero', () => {
  let t = observe(newTrack(), { t: day(3, 17), counts: counts(), rehabs: 5 }, { points: -1, at: day(3, 16, 30) }, 250_000);
  t = observe(t, { t: day(3, 19), counts: counts(), rehabs: 10 }, { points: -1, at: day(3, 19) }, 250_000); // five rehabs
  assert.equal(forecast(t, day(3, 19)).predicted, 0);
  assert.equal(Object.is(forecast(t, day(3, 19)).predicted, -0), false);
});

test('a reading just after the update is too early to count as the new official figure', () => {
  let t = observe(newTrack(), { t: day(3, 17), counts: counts(), rehabs: 5 }, { points: -10, at: day(3, 16, 30) }, 250_000);
  // update ran at 16:00 on the 4th; at 16:05 the company figure may not have changed yet
  t = observe(t, { t: day(4, 16, 5), counts: counts(), rehabs: 5 }, { points: -10, at: day(4, 16, 5) }, 250_000);
  assert.equal(t.official.b, day(3, 16));
  t = observe(t, { t: day(4, 16, 20), counts: counts(), rehabs: 5 }, { points: -12, at: day(4, 16, 20) }, 250_000);
  assert.equal(t.official.b, day(4, 16));
  assert.equal(forecast(t, day(4, 17)).official, -12);
});

test('doses seen across an update are flagged as approximate, and drugs from before the new figure drop out', () => {
  let t = observe(newTrack(), { t: day(3, 17), counts: counts({ xanax: 10 }), rehabs: 0 }, { points: -5, at: day(3, 16, 30) }, 250_000);
  t = observe(t, { t: day(4, 17), counts: counts({ xanax: 12 }), rehabs: 0 }, { points: -8, at: day(4, 17) }, 250_000);
  const f = forecast(t, day(4, 17));
  assert.equal(f.approx, true); // two doses somewhere in the day, across the update
  assert.equal(f.official, -8);
  assert.equal(f.ap, 70); // counted after the update, the cautious way round
});

test('a forecast is approximate when watching began part-way through the company day', () => {
  const mid = observe(newTrack(), { t: day(3, 17), counts: counts(), rehabs: 0 }, { points: -6, at: day(3, 17) }, 250_000);
  assert.equal(forecast(mid, day(3, 17)).approx, true); // drugs taken between 16:00 and 17:00 are unknown
  const early = observe(newTrack(), { t: day(3, 16, 10), counts: counts(), rehabs: 0 }, { points: -6, at: day(3, 16, 20) }, 250_000);
  assert.equal(forecast(early, day(3, 16, 30)).approx, false); // began right after the update: nothing missed
  // and the next day, still watching, it is exact again
  const next = observe(mid, { t: day(4, 16, 30), counts: counts(), rehabs: 0 }, { points: -6, at: day(4, 16, 30) }, 250_000);
  assert.equal(forecast(next, day(4, 17)).approx, false);
  assert.equal(forecast(observe(newTrack(), { t: day(3, 17), counts: counts(), rehabs: 0 }, { points: 0, at: day(3, 17) }, 250_000), day(3, 17)).approx, true); // a figure of 0 hides how much room there is
});
