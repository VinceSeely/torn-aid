// Addiction maths. Pure. The numbers are community figures, not read from Torn, so every result is an estimate:
//   - a battle-stat penalty of  12 x ln(points / 143)  percent for a given number of addiction points,
//   - one rehab removes  (money spent) / (2857 + 12.85 x rehabs already done)  points, so each rehab does a little less,
//   - addiction decays naturally by 20 points a day, in a short window around 03:30 TCT (UTC).
// Because they are estimates, the per-rehab drop is learned from your own readings (see learnDrop) once you have done one.

export const MODEL = {
  baseMultiplier: 143,
  exponentDivisor: 12,
  naturalDecayPerDay: 20,
  decayStart: [3, 30], // UTC hour and minute the daily decay window opens
  decayEnd: [3, 35],
  costPerAPBase: 2857,
  costPerAPScaling: 12.85,
};

export const DEFAULT_REHAB_COST = 250_000; // spent per rehab
export const DEFAULT_TARGET_PCT = 4;
const DAY_MS = 86_400_000;

/** Penalty percent -> addiction points. */
export const apFromPct = (pct) => MODEL.baseMultiplier * Math.exp(pct / MODEL.exponentDivisor);

/** Addiction points -> penalty percent (never below zero). */
export const pctFromAp = (ap) => (ap <= 0 ? 0 : Math.max(0, MODEL.exponentDivisor * Math.log(ap / MODEL.baseMultiplier)));

/** Points removed by one rehab costing `cost`, after `rehabsDone` earlier ones. */
export function rehabRemoval(rehabsDone, cost = DEFAULT_REHAB_COST) {
  const costPerAP = Math.min(cost, MODEL.costPerAPBase + MODEL.costPerAPScaling * Math.max(0, rehabsDone));
  return cost / costPerAP;
}

/** How many percentage points the next rehab should take off. */
export function predictedDropPct(pct, rehabsDone, cost = DEFAULT_REHAB_COST) {
  return pct - pctFromAp(apFromPct(pct) - rehabRemoval(rehabsDone, cost));
}

/**
 * A target set as a working-stat penalty (effectiveness points lost to addiction, as your company page shows them),
 * turned into the addiction penalty % that gives it. Torn does not publish the link, so it is taken as proportional and
 * calibrated from your own two readings now: `workPoints` (the addiction part of your work effectiveness) against `pct`.
 * Returns null when it cannot be worked out (no target, no work reading, or no penalty to calibrate against).
 */
export function workTargetPct(workTarget, pct, workPoints) {
  const want = Math.abs(Number(workTarget));
  const have = Math.abs(Number(workPoints));
  if (!(want > 0) || !(pct > 0) || !(have > 0)) return null;
  return Number(((want * pct) / have).toFixed(2));
}

/** The target to rehab to: the lower of the battle-penalty target and the one the working-stat target works out to. */
export function effectiveTarget(targetPct, workPct) {
  return workPct != null && workPct < targetPct ? workPct : targetPct;
}

/**
 * Rehabs needed to get down to `targetPct`, and what they cost. A drop learned from your own earlier rehab (learnedDrop,
 * in percentage points) is used when there is one; otherwise the formula's prediction for each rehab.
 */
export function rehabPlan({ pct, rehabsDone, targetPct = DEFAULT_TARGET_PCT, cost = DEFAULT_REHAB_COST, learnedDrop = null }) {
  if (pct == null || pct <= targetPct) return { rehabsNeeded: 0, totalCost: 0, perRehab: cost, firstDrop: null, after: pct ?? null };
  let p = pct;
  let n = 0;
  let firstDrop = null;
  while (p > targetPct && n < 200) {
    const drop = learnedDrop > 0 ? learnedDrop : Math.max(0.1, predictedDropPct(p, rehabsDone + n, cost));
    if (firstDrop == null) firstDrop = drop;
    p -= drop;
    n += 1;
  }
  return { rehabsNeeded: n, totalCost: n * cost, perRehab: cost, firstDrop, after: Math.max(0, p) };
}

/** When the next natural decay is: { active, msUntil, msUntilEnd }. Times are UTC (TCT). */
export function nextDecay(nowMs) {
  const d = new Date(nowMs);
  const at = ([h, m]) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m);
  const start = at(MODEL.decayStart);
  const end = at(MODEL.decayEnd);
  if (nowMs >= start && nowMs < end) return { active: true, msUntil: 0, msUntilEnd: end - nowMs };
  return { active: false, msUntil: nowMs < start ? start - nowMs : start + DAY_MS - nowMs };
}

/**
 * What waiting does instead of rehab: how many natural decays it takes to reach the target, how long that is, and the
 * level after the next one.
 */
export function waitPlan({ pct, targetPct = DEFAULT_TARGET_PCT, nowMs }) {
  const decay = nextDecay(nowMs);
  const apNow = apFromPct(pct);
  const toRemove = Math.max(0, apNow - apFromPct(targetPct));
  const decays = Math.max(0, Math.ceil(toRemove / MODEL.naturalDecayPerDay - 1e-9)); // max(0, ...) also turns -0 into 0
  const first = decay.active ? decay.msUntilEnd : decay.msUntil;
  return {
    decays,
    waitMs: decays === 0 ? 0 : first + (decays - 1) * DAY_MS,
    nextDecayMs: first,
    decayActive: decay.active,
    pctAfterNext: pctFromAp(apNow - MODEL.naturalDecayPerDay),
  };
}

/**
 * Where the penalty goes if you only wait: one point per daily decay (03:30 TCT), until it reaches the target or `maxDays`
 * have passed. Returns [{ t (seconds), pct }], starting with the present reading. Used for the dotted line on the chart.
 */
export function projectDecay({ pct, nowMs, targetPct = DEFAULT_TARGET_PCT, maxDays = 7 }) {
  if (pct == null) return [];
  const out = [{ t: Math.floor(nowMs / 1000), pct }];
  let ap = apFromPct(pct);
  const d = nextDecay(nowMs);
  const first = nowMs + (d.active ? d.msUntilEnd : d.msUntil); // the next decay, then one every day after it
  for (let i = 0; i < maxDays && pctFromAp(ap) > targetPct; i += 1) {
    ap = Math.max(0, ap - MODEL.naturalDecayPerDay);
    out.push({ t: Math.floor((first + i * DAY_MS) / 1000), pct: pctFromAp(ap) });
  }
  return out;
}

/** Plain-language advice from the two plans. */
export function advice({ pct, targetPct = DEFAULT_TARGET_PCT, wait, rehab }) {
  if (pct == null) return { kind: 'unknown', text: 'No addiction reading yet.' };
  if (pct <= targetPct) return { kind: 'ok', text: `You are at or below your ${targetPct}% target. Nothing to do.` };
  if (wait.decays === 1) return { kind: 'wait', text: 'One natural decay should get you to your target, so waiting is enough and rehab is not needed.' };
  if (wait.decays <= 2) return { kind: 'wait', text: `About ${wait.decays} days of natural decay gets you there. Rehab is optional if you cannot wait.` };
  return { kind: 'rehab', text: `Natural decay alone would take about ${wait.decays} days. Rehab (${rehab.rehabsNeeded} ${rehab.rehabsNeeded === 1 ? 'session' : 'sessions'}) is the faster way.` };
}

/** Colour band for a penalty. */
export function level(pct, { warn = 5, danger = 10, critical = 15 } = {}) {
  if (pct == null) return 'unknown';
  if (pct >= critical) return 'critical';
  if (pct >= danger) return 'danger';
  if (pct >= warn) return 'warn';
  return 'ok';
}

// ---- readings over time ----
export const HISTORY_MAX = 120;
const SAME_READING_S = 10 * 60;

/** Adds a reading { t, pct, rehabs } to the history, skipping a repeat of the same value within ten minutes. */
export function pushReading(history, reading, max = HISTORY_MAX) {
  const last = history[history.length - 1];
  if (last && reading.t - last.t < SAME_READING_S && last.pct === reading.pct && last.rehabs === reading.rehabs) return history;
  if (last && reading.t <= last.t) return history;
  return [...history, reading].slice(-max);
}

/**
 * Learns how many points one rehab takes off from your own readings: when the count of rehabs done has gone up between
 * two readings and the penalty fell by at least `min`, the fall is that rehab's drop. It is blended into the earlier
 * figure so one odd reading cannot swing it. Returns the new learned drop (or the old one unchanged).
 */
export function learnDrop(prev, curr, learned, { min = 0.5, max = 30, alpha = 0.35 } = {}) {
  if (!prev || !curr || curr.rehabs == null || prev.rehabs == null || curr.rehabs <= prev.rehabs) return learned;
  const sessions = curr.rehabs - prev.rehabs;
  const drop = (prev.pct - curr.pct) / sessions; // per session, if several happened between readings
  if (!(drop >= min)) return learned;
  const clipped = Math.min(max, drop);
  return learned == null ? Number(clipped.toFixed(2)) : Number((learned * (1 - alpha) + clipped * alpha).toFixed(2));
}
