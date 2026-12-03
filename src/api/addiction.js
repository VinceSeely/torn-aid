// Your addiction data from the Torn API (v2, key in a header): the penalty shown on your status icons, how many rehabs
// you have done, your drug counts and your cooldowns. Each part is parsed defensively, because Torn's wording and shapes
// are not something we can check from here; anything that cannot be read comes back as null, never as a guess.
import { cached } from '../core/gm.js';
import { assertNoTornError, tornV2Get } from './torn.js';

const TTL_MS = 60 * 1000;

const asList = (x) => (Array.isArray(x) ? x : Object.values(x ?? {}));

/**
 * The addiction penalty in percent, read from the status icon whose text mentions addiction and a percentage, for
 * example "Addiction: -7.4% to all battle stats". Null when there is no such icon.
 */
export function parseDebuff(payload) {
  assertNoTornError(payload);
  for (const icon of asList(payload?.icons)) {
    const text = `${icon?.title ?? ''} ${icon?.description ?? ''}`;
    if (!/addict/i.test(text)) continue;
    const m = /(-?\d+(?:\.\d+)?)\s*%/.exec(text);
    if (m) return Math.abs(Number(m[1]));
  }
  return null;
}

const countOf = (v) => {
  const n = typeof v === 'object' && v !== null ? v.amount : v;
  return Number.isFinite(Number(n)) && n !== null && n !== '' ? Number(n) : null;
};

const DRUG_NAMES = ['cannabis', 'ecstasy', 'ketamine', 'lsd', 'opium', 'pcp', 'shrooms', 'speed', 'vicodin', 'xanax'];

/**
 * { rehabs, xanax, overdoses, total, counts } from `personalstats?cat=drugs`. Each is null when not given; `counts` has
 * the total taken of every drug, which is what the company forecast watches for changes.
 */
export function parseDrugStats(payload) {
  assertNoTornError(payload);
  const d = payload?.personalstats?.drugs ?? payload?.personalstats ?? {};
  const counts = Object.fromEntries(DRUG_NAMES.map((n) => [n, countOf(d[n])]));
  return { rehabs: countOf(d.rehabilitations), xanax: countOf(d.xanax), overdoses: countOf(d.overdoses), total: countOf(d.total), counts };
}

/** Cooldown seconds { drug, booster, medical } from `cooldowns`. Each is 0 when ready, null when not given. */
export function parseCooldowns(payload) {
  assertNoTornError(payload);
  const c = payload?.cooldowns ?? {};
  const secs = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.max(0, Number(v)) : null);
  return { drug: secs(c.drug), booster: secs(c.booster), medical: secs(c.medical) };
}

/**
 * Everything the Addiction tab shows, from three calls. The penalty is required; the other two are optional, so a key
 * that cannot read cooldowns (Torn's error 16) still gets the rest, with `cooldownsDenied` set.
 */
export function getAddiction(apiKey) {
  return cached('addiction_v1', TTL_MS, async () => {
    const icons = await tornV2Get('/user/icons', apiKey);
    const [stats, cooldowns] = await Promise.allSettled([tornV2Get('/user/personalstats', apiKey, { cat: 'drugs' }), tornV2Get('/user/cooldowns', apiKey)]);
    const drugs = stats.status === 'fulfilled' ? parseDrugStats(stats.value) : { rehabs: null, xanax: null, overdoses: null, total: null };
    const cd = cooldowns.status === 'fulfilled' ? parseCooldowns(cooldowns.value) : null;
    return {
      pct: parseDebuff(icons),
      ...drugs,
      cooldowns: cd,
      cooldownsDenied: cooldowns.status === 'rejected' && /error 16/.test(cooldowns.reason?.message ?? ''),
      statsError: stats.status === 'rejected' ? stats.reason.message : null,
    };
  });
}

const clip = (v, n = 90) => {
  const t = typeof v === 'string' ? v : JSON.stringify(v);
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

/**
 * Walks a Torn reply and lists every field whose name, or text value, mentions addiction, as "label: path = value".
 * Pure. Never prints the key (it is not in a reply) and cuts long values short.
 */
export function findAddictionFields(payload, label, { max = 12 } = {}) {
  const lines = [];
  const walk = (node, path, depth) => {
    if (lines.length >= max || depth > 8 || node === null || node === undefined) return;
    if (typeof node === 'string') {
      if (/addict/i.test(node)) lines.push(`${label}: ${path || '(value)'} = ${clip(node)}`);
      return;
    }
    if (typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      const here = path ? `${path}.${k}` : k;
      if (/addict/i.test(k)) lines.push(`${label}: ${here} = ${clip(v)}`);
      else walk(v, here, depth + 1);
      if (lines.length >= max) return;
    }
  };
  walk(payload, '', 0);
  return lines;
}

/**
 * What Torn tells this script about addiction, as plain lines: for each place it could be (status icons, drug stats,
 * your profile and bars, your company record) every field that mentions addiction, and whether any of them looks like a
 * points total. Each call fails on its own.
 */
export async function getAddictionDiagnostics(apiKey) {
  const calls = [
    ['icons', () => tornV2Get('/user/icons', apiKey)],
    ['drug stats', () => tornV2Get('/user/personalstats', apiKey, { cat: 'drugs' })],
    ['profile', () => tornV2Get('/user/profile', apiKey)],
    ['bars', () => tornV2Get('/user/bars', apiKey)],
    ['company', async () => { // only your own record, not everyone's
      const me = Number((await tornV2Get('/user/basic', apiKey))?.profile?.id);
      const list = (await tornV2Get('/company/employees', apiKey))?.employees;
      return (Array.isArray(list) ? list : Object.values(list ?? {})).filter((e) => Number(e?.id) === me);
    }],
  ];
  const results = await Promise.allSettled(calls.map(([, load]) => load()));
  const lines = [];
  let pointsLike = false;
  results.forEach((r, i) => {
    const label = calls[i][0];
    if (r.status === 'rejected') {
      lines.push(`${label}: could not be read (${r.reason?.message ?? 'error'})`);
      return;
    }
    const found = findAddictionFields(r.value, label);
    if (found.length === 0) lines.push(`${label}: nothing about addiction`);
    for (const f of found) {
      lines.push(f);
      if (/points?\b|\bap\b/i.test(f.split(' = ')[0])) pointsLike = true;
    }
  });
  lines.push(pointsLike
    ? 'A field above looks like addiction points: send these lines and it can be used.'
    : 'None of these fields is an addiction points total. The penalty percent is all Torn gives, so the points are worked out from it.');
  return lines;
}
