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
