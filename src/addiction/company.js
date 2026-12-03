// Your company's addiction penalty ("effective work performance"), and a forecast of it. Pure.
//
// The penalty shown on a company employee only changes at the daily company update (18:00 TCT). It is worth about one
// point per 35 addiction points. So between updates the useful question is what the next figure will be: start from the
// official figure, add the points from drugs taken since, take off what rehabs removed, and take off the natural decay.
// Doses are worked out from changes in your drug counts between readings, so only drugs taken while this has been
// watching are counted, and the forecast says so. The points per dose and per company point are rough community
// figures, not published by Torn.
import { MODEL, rehabRemoval } from './model.js';

export const COMPANY = { updateHour: 18, graceMin: 15, apPerPoint: 35 };
export const DRUGS = ['cannabis', 'ecstasy', 'ketamine', 'lsd', 'opium', 'pcp', 'shrooms', 'speed', 'vicodin', 'xanax'];
export const AP_PER_DOSE = { cannabis: 1, ecstasy: 20, ketamine: 8, lsd: 21, opium: 10, pcp: 26, shrooms: 3, speed: 12, vicodin: 6, xanax: 35 };
const DAY_MS = 86_400_000;
const MAX_WINDOWS = 4;

/** The most recent company update at or before `nowMs`, in ms (18:00 UTC). */
export function lastBoundary(nowMs) {
  const d = new Date(nowMs);
  let b = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), COMPANY.updateHour, 0);
  if (b > nowMs) b -= DAY_MS;
  return b;
}

export const nextBoundary = (nowMs) => lastBoundary(nowMs) + DAY_MS;

/** A tracker saved when the update was at another hour (an earlier version of this script) is dropped, keeping only the last reading. */
export function onThisSchedule(track) {
  const hours = [track.official?.b, ...(track.windows ?? []).map((w) => w.start)].filter((b) => b != null);
  return hours.every((b) => new Date(b).getUTCHours() === COMPANY.updateHour && new Date(b).getUTCMinutes() === 0) ? track : { seen: track.seen, windows: [], official: null };
}

export const newTrack = () => ({ seen: null, windows: [], official: null });

const emptyWindow = (start) => ({ start, ap: 0, rehabAP: 0, drugs: {}, rehabs: 0, approx: false });

/**
 * Takes one reading into the tracker and returns the new tracker.
 *   obs:     { t (ms), counts: { drug: total taken }, rehabs: total rehabs done }
 *   penalty: { points (signed, as Torn shows it), at (ms) } or null when the company figure could not be read
 *   cost:    what you spend per rehab (sets how many points each removes)
 */
export function observe(track, obs, penalty, cost) {
  track = onThisSchedule(track);
  const t = { seen: track.seen, windows: track.windows.map((w) => ({ ...w, drugs: { ...w.drugs } })), official: track.official };
  const curB = lastBoundary(obs.t);
  if (!t.windows.length || t.windows[t.windows.length - 1].start < curB) {
    const w = emptyWindow(curB);
    // The very first reading of a company day that is already under way cannot know what was taken before it.
    if (!t.seen && obs.t - curB > COMPANY.graceMin * 60_000) w.approx = true;
    t.windows.push(w);
    t.windows = t.windows.slice(-MAX_WINDOWS);
  }
  const win = t.windows[t.windows.length - 1];

  if (t.seen && obs.t > t.seen.t) {
    let changed = false;
    for (const d of DRUGS) {
      const a = t.seen.counts?.[d];
      const b = obs.counts?.[d];
      if (a != null && b != null && b > a) {
        win.drugs[d] = (win.drugs[d] ?? 0) + (b - a);
        win.ap += (b - a) * AP_PER_DOSE[d];
        changed = true;
      }
    }
    if (obs.rehabs != null && t.seen.rehabs != null && obs.rehabs > t.seen.rehabs) {
      win.rehabs += obs.rehabs - t.seen.rehabs;
      win.rehabAP += (obs.rehabs - t.seen.rehabs) * rehabRemoval(t.seen.rehabs, cost);
      changed = true;
    }
    // Something happened between two readings that straddle an update: it may belong to the day before.
    if (changed && t.seen.t < curB) win.approx = true;
  }
  t.seen = { t: obs.t, counts: obs.counts, rehabs: obs.rehabs };

  // The official figure counts once the update has had time to land.
  if (penalty && penalty.points != null && penalty.at >= curB + COMPANY.graceMin * 60_000) {
    if (!t.official || t.official.b < curB) t.official = { b: curB, p: Math.abs(penalty.points) };
    else t.official = { b: t.official.b, p: Math.abs(penalty.points) };
    t.windows = t.windows.filter((w) => w.start >= t.official.b);
    if (!t.windows.length) t.windows.push(emptyWindow(curB));
  }
  return t;
}

/**
 * The expected company addiction penalty at the next update, or null until an official figure has been seen.
 * `predicted` and `official` are negative numbers, like the figure Torn shows.
 */
export function forecast(track, nowMs, k = COMPANY.apPerPoint) {
  track = onThisSchedule(track);
  const o = track.official;
  if (!o) return null;
  const windows = track.windows.filter((w) => w.start >= o.b);
  const drugs = {};
  let ap = 0;
  let rehabAP = 0;
  let rehabs = 0;
  let approx = o.p === 0 || !windows.length || windows[0].start !== o.b;
  for (const w of windows) {
    for (const [d, n] of Object.entries(w.drugs)) drugs[d] = (drugs[d] ?? 0) + n;
    ap += w.ap;
    rehabAP += w.rehabAP;
    rehabs += w.rehabs;
    if (w.approx) approx = true;
  }
  const nextAt = nextBoundary(nowMs);
  const decays = Math.max(1, Math.round((nextAt - o.b) / DAY_MS));
  const decayAP = decays * MODEL.naturalDecayPerDay;
  const net = ap - rehabAP - decayAP;
  const predictedAbs = Math.max(0, o.p + net / k);
  return {
    official: -o.p || 0, // `|| 0` stops a zero from showing as -0
    predicted: -Math.round(predictedAbs) || 0,
    ap, rehabAP, rehabs, decayAP, net, drugs, nextAt, approx, k,
  };
}

/** Rough addiction points behind a company addiction figure (a guess: it uses the community points-per-company-point). */
export const apFromCompanyPoints = (points, k = COMPANY.apPerPoint) => Math.round(Math.abs(Number(points) || 0) * k);

/** Addiction points under which the battle-stat penalty is zero. */
export const PENALTY_STARTS_AT_AP = MODEL.baseMultiplier;
