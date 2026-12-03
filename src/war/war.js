import { toNumber, toText } from '../core/text.js';

// Ranked war state: which faction we are fighting and how the score stands. Pure.
// Expected `ranked` shape (Torn API v2, faction wars): { war_id, start, end, target, winner,
// factions: [{ id, name, score, chain }] }. Null or missing means no war.

export function readWar(ranked, ourId, nowS) {
  if (!ranked || !Array.isArray(ranked.factions)) return null;
  const ours = ranked.factions.find((f) => f.id === ourId);
  const theirs = ranked.factions.find((f) => f.id !== ourId);
  if (!ours || !theirs) return null;
  if (ranked.winner || (ranked.end && ranked.end < nowS)) return null; // over
  return {
    id: ranked.war_id,
    start: ranked.start,
    end: ranked.end || null,
    target: ranked.target,
    enemy: { id: theirs.id, name: toText(theirs.name) ?? 'the enemy', score: toNumber(theirs.score) ?? 0, chain: toNumber(theirs.chain) ?? 0 },
    ours: { id: ours.id, name: toText(ours.name) ?? 'us', score: toNumber(ours.score) ?? 0, chain: toNumber(ours.chain) ?? 0 },
  };
}

/** True once the ranked war has actually started. Before that it is only upcoming. */
export const warIsLive = (war, nowS) => Boolean(war) && war.start <= nowS;

/** What the war bar shows. `phase` is 'upcoming' before the start time and 'live' after. */
export function warSummary(war, nowS) {
  const lead = war.ours.score - war.enemy.score;
  return {
    phase: war.start > nowS ? 'upcoming' : 'live',
    startsIn: Math.max(0, war.start - nowS),
    elapsed: Math.max(0, nowS - war.start),
    lead,
    behind: lead < 0,
    // A ranked war ends when one side's lead reaches the target, so this is how close the leader is.
    share: war.target > 0 ? Math.min(100, (Math.abs(lead) / war.target) * 100) : 0,
  };
}

/** The faction to hit: the war enemy while a war is on or about to start, otherwise the one the player chose. */
export function chooseEnemy(war, manualId) {
  if (war) return { id: war.enemy.id, name: war.enemy.name, source: 'war' };
  const id = String(manualId ?? '').replace(/\D/g, '');
  return id ? { id: Number(id), name: `Faction ${id}`, source: 'manual' } : null;
}
