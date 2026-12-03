import { toText } from '../core/text.js';
// Turns a faction's member list into attackable-target rows. Pure, so it is tested without a browser.
// Expected member shape (Torn API v2): { id, name, level, status: { state, description, until },
// last_action: { status, timestamp, relative } }. The list may be an array or an object keyed by id.

export function normalizeMembers(raw) {
  if (!raw) throw new Error('Torn returned no members for that faction');
  const list = Array.isArray(raw) ? raw : Object.entries(raw).map(([id, m]) => ({ id: Number(id), ...m }));
  return list
    .filter((m) => m && m.id != null)
    .map((m) => ({
      id: Number(m.id),
      name: toText(m.name) ?? `#${m.id}`,
      level: m.level ?? null,
      state: toText(m.status?.state) ?? 'Unknown',
      description: toText(m.status?.description) ?? '',
      until: m.status?.until ?? 0,
      online: m.last_action?.status ?? null,
    }));
}

// Lower rank = more useful to hit right now.
const GROUPS = { Okay: 0, Hospital: 1, Jail: 1, Federal: 1, Traveling: 2, Abroad: 3 };

export function classify(member, nowS) {
  const group = GROUPS[member.state] ?? 4;
  const secondsLeft =
    (member.state === 'Hospital' || member.state === 'Jail' || member.state === 'Federal') && member.until > nowS
      ? member.until - nowS
      : null;
  return { ...member, group, secondsLeft, attackable: member.state === 'Okay' };
}

/** Okay first, then hospital/jail by soonest release, then travelling, then abroad. */
export function rankTargets(members, nowS) {
  return members.map((m) => classify(m, nowS)).sort((a, b) => {
    if (a.group !== b.group) return a.group - b.group;
    if (a.group === 1) return (a.secondsLeft ?? Infinity) - (b.secondsLeft ?? Infinity);
    return a.name.localeCompare(b.name);
  });
}

export function formatCountdown(seconds) {
  if (seconds == null || seconds <= 0) return 'now';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${String(s).padStart(2, '0')}`;
}

export const attackUrl = (id) => `https://www.torn.com/loader.php?sid=attack&user2ID=${id}`;

/** A short status for narrow screens. Torn's wording ("Returning to Torn from Mexico") is far too wide for a chip. */
export function statusLabel(row) {
  const text = row.description || row.state;
  let m;
  if ((m = /^Traveling to (.+)$/i.exec(text))) return `→ ${m[1]}`;
  if ((m = /^Returning to Torn from (.+)$/i.exec(text))) return `← ${m[1]}`;
  if ((m = /^In (.+)$/i.exec(text)) && row.state === 'Abroad') return `In ${m[1]}`;
  return text;
}
