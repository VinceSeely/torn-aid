// Fair fight helpers. FFScouter's fair fight is 1 + 8/3 x (their stats / yours), so the stat ratio can be read
// back from it. Torn's base respect for a win is (ln(level) + 1) / 4, times fair fight (capped at 3).

export const statRatio = (ff) => ((ff - 1) * 3) / 8;

export const respectOf = (level, ff) => ((Math.log(Math.max(1, level)) + 1) / 4) * Math.min(3, Math.max(1, ff));

/** Higher is better. Players no stronger than you rank by respect; stronger ones rank below, weakest first. */
export function chainScore(row) {
  if (!Number.isFinite(row.ff)) return null;
  const ratio = statRatio(row.ff);
  return ratio <= 1 ? 1000 + respectOf(row.level ?? 1, row.ff) : -ratio;
}

/** Best chain targets first. Rows with no estimate go last, lowest level first. */
export function rankForChain(rows) {
  const scored = rows.filter((r) => chainScore(r) !== null).sort((a, b) => chainScore(b) - chainScore(a));
  const unscored = rows.filter((r) => chainScore(r) === null).sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
  return [...scored, ...unscored];
}

/** MUI chip colour for a fair fight: easy, fair, hard. */
export const ffColor = (ff) => (ff == null ? 'default' : ff <= 2 ? 'success' : ff <= 3.5 ? 'warning' : 'error');

/** Keeps rows inside the player's fair fight range. 0 or empty means no limit. Rows with no estimate stay in. */
export function filterByFF(rows, { min, max }) {
  return rows.filter((r) => r.ff == null || ((!min || r.ff >= min) && (!max || r.ff <= max)));
}
