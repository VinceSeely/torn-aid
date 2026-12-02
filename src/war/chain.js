// The faction chain timer. Pure.
// Raw chain fields (Torn API v2): current (hits), max, timeout (seconds left when Torn made the answer),
// end (unix time the chain breaks), cooldown (unix time, or seconds left, before a new chain can start).

/** When the chain breaks, as unix seconds; 0 when none is running. `end` is exact however long the answer sat
 * in a cache, `timeout` is only the fallback because it is counted from when the answer arrived. */
export function chainEnd(data, receivedAtMs) {
  if (!(data?.timeout > 0)) return 0;
  return data.end > 1e9 ? data.end : Math.floor(receivedAtMs / 1000) + data.timeout;
}

/** { phase: 'running' | 'cooldown' | 'none', count, max, secondsLeft, cooldownLeft } at `nowS`. */
export function chainState(data, receivedAtMs, nowS) {
  const count = data?.current ?? 0;
  const max = data?.max ?? 0;
  const end = chainEnd(data, receivedAtMs);
  const cooldownAt = !data?.cooldown ? 0 : data.cooldown > 1e9 ? data.cooldown : Math.floor(receivedAtMs / 1000) + data.cooldown;
  if (end > nowS) return { phase: 'running', count, max, secondsLeft: end - nowS, cooldownLeft: 0 };
  if (cooldownAt > nowS) return { phase: 'cooldown', count, max, secondsLeft: 0, cooldownLeft: cooldownAt - nowS };
  return { phase: 'none', count, max, secondsLeft: 0, cooldownLeft: 0 };
}

/**
 * Low-timer alert. Fires once when a chain of at least `minHits` falls to `alertAt` seconds or less, then stays
 * quiet until a hit pushes the timer more than 10 s above the threshold (which re-arms it).
 * `alertAt` 0 turns alerts off. Returns { fire, armed }.
 */
export function lowTimerAlert(armed, state, { alertAt, minHits }) {
  if (!alertAt || state.phase !== 'running' || state.count < minHits) return { fire: false, armed: true };
  if (state.secondsLeft > alertAt + 10) return { fire: false, armed: true };
  if (armed && state.secondsLeft <= alertAt) return { fire: true, armed: false };
  return { fire: false, armed };
}

/** True when fresh data shows a chain of `minHits`+ that was running has ended with fewer hits (it broke). */
export function chainBroke(prev, next, minHits) {
  return Boolean(prev && prev.phase === 'running' && prev.count >= minHits && next.phase !== 'running' && next.count < prev.count);
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}
