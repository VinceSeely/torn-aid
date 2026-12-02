import { test } from 'node:test';
import assert from 'node:assert/strict';
import { departureOptions, forecastStock, makeForecast, restockTimes } from '../src/stock/forecast.js';
import { analyseItem } from '../src/stock/history.js';

const H = 3600;
const NOW = 1_700_000_000;

// refills to 120 every 4 hours, selling 30 an hour in between
const cycleSeries = (hoursBack) => {
  const out = [];
  for (let h = hoursBack; h >= 0; h -= 1) out.push([NOW - h * H, 120 - (((hoursBack - h) % 4) * 30)]);
  return out;
};

test('history knows the level a refill brings the stock up to, and the steady selling pace', () => {
  const a = analyseItem(cycleSeries(16), NOW);
  assert.equal(a.restockLevel, 120);
  assert.equal(a.typicalPerHour, 30);
  assert.equal(a.cycleS, 4 * H);
});

test('without a cycle the stock only falls, at the pace seen', () => {
  const analysis = { depletionPerHour: 20, typicalPerHour: 20, cycleS: null, nextRestockAt: null, restockLevel: null, peak: 100 };
  const f = forecastStock({ analysis, current: 100, nowS: NOW, atS: NOW + 2 * H });
  assert.equal(f.quantity, 60);
  assert.equal(f.basis, 'pace');
  assert.equal(forecastStock({ analysis, current: 10, nowS: NOW, atS: NOW + 5 * H }).quantity, 0); // never below zero
  assert.equal(forecastStock({ analysis: null, current: 40, nowS: NOW, atS: NOW + 5 * H }).quantity, 40); // nothing known: nothing assumed
});

test('a predicted restock lifts the stock to the usual level, and selling carries on after it', () => {
  const analysis = { depletionPerHour: 30, cycleS: 4 * H, nextRestockAt: NOW + 2 * H, restockLevel: 120, peak: 120 };
  // 60 now, 30 an hour: 0 at +2h, refilled to 120 at +2h, then 90 at +3h
  const f = forecastStock({ analysis, current: 60, nowS: NOW, atS: NOW + 3 * H });
  assert.equal(f.quantity, 90);
  assert.equal(f.restocks, 1);
  assert.equal(f.basis, 'cycle');
  // before the restock it is simply running down
  assert.equal(forecastStock({ analysis, current: 60, nowS: NOW, atS: NOW + H }).quantity, 30);
});

test('restock times follow the cycle, and an overdue one is handled sensibly', () => {
  const analysis = { cycleS: 4 * H, nextRestockAt: NOW + H };
  assert.deepEqual(restockTimes(analysis, NOW, NOW + 10 * H), [NOW + H, NOW + 5 * H, NOW + 9 * H]);
  // a little overdue: about to happen
  assert.deepEqual(restockTimes({ cycleS: 4 * H, nextRestockAt: NOW - 600 }, NOW, NOW + 5 * H), [NOW + 600, NOW + 600 + 4 * H]);
  // a whole cycle missed: the rhythm carries on
  assert.deepEqual(restockTimes({ cycleS: 4 * H, nextRestockAt: NOW - 3 * H }, NOW, NOW + 3 * H), [NOW + H]);
  assert.deepEqual(restockTimes({ cycleS: null, nextRestockAt: null }, NOW, NOW + 9 * H), []);
});

test('a landing close to a predicted restock is flagged as uncertain', () => {
  const analysis = { depletionPerHour: 10, cycleS: 4 * H, nextRestockAt: NOW + 2 * H, restockLevel: 100, peak: 100 };
  assert.equal(forecastStock({ analysis, current: 50, nowS: NOW, atS: NOW + 2 * H + 20 * 60 }).uncertain, true);
  assert.equal(forecastStock({ analysis, current: 50, nowS: NOW, atS: NOW + 30 * 60 }).uncertain, false);
});

test('departure options pick the time that lands when stock is available', () => {
  // empty now, restock in 2 h to 120: leaving now lands (flight 30 min) with nothing; leaving later lands after the refill
  const option = {
    oneWay: 30, quantity: 0, wanted: 50, profitPerUnit: 100, ticket: 1000,
    analysis: { depletionPerHour: 0, cycleS: 4 * H, nextRestockAt: NOW + 2 * H, restockLevel: 120, peak: 120 },
  };
  const { rows, best } = departureOptions({ option, nowS: NOW, horizonS: 4 * H });
  assert.equal(rows[0].units, 0);
  assert.equal(rows[best].units, 50);
  assert.ok(rows[best].departAt >= NOW + 1.5 * H); // lands (30 min later) at or after the restock
  assert.equal(rows[best].profit, 50 * 100 - 1000);
  // the earliest of equally good rows wins
  assert.ok(rows.slice(0, best).every((r) => r.profit < rows[best].profit));
});

test('the forecast function reads current quantities and history for any country and item', () => {
  const countries = { mex: { stocks: [{ id: 1, quantity: 60 }] } };
  const history = { mex: { 1: cycleSeries(16) } };
  const forecast = makeForecast(countries, history, NOW);
  assert.equal(typeof forecast('mex', 1, NOW + H), 'number');
  assert.equal(forecast('mex', 99, NOW + H), 0); // not sold there
  assert.equal(forecast('jap', 1, NOW + H), 0);
});
