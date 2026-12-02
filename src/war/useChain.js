import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getChain, getMyFaction } from '../api/torn.js';
import { getSetting } from '../core/settings.js';
import { chainBroke, chainState, formatClock, lowTimerAlert } from './chain.js';

/**
 * Your faction's chain timer and its alerts. `now` is the shared one-second clock. Polls every 15 s, and every 5 s
 * while the timer is near the alert threshold, so a hit that reset the timer is seen before an alert fires.
 */
export function useChain(version, now, onAlert) {
  const [snap, setSnap] = useState({ data: null, fetchedAt: 0, error: null });
  const onAlertRef = useRef(onAlert);
  onAlertRef.current = onAlert;
  const lastFetch = useRef(0);
  const busy = useRef(false);
  const armed = useRef(true);
  const previous = useRef(null);

  const refresh = useCallback(async () => {
    const apiKey = getSetting('api_key');
    if (!apiKey || busy.current) return;
    busy.current = true;
    lastFetch.current = Date.now();
    try {
      let id = Number(getSetting('my_faction')) || null;
      if (!id) id = (await getMyFaction(apiKey)).faction?.id ?? null;
      if (!id) throw new Error('No faction found for this key');
      const res = await getChain(id, apiKey);
      setSnap({ data: res.chain, fetchedAt: res.fetchedAt, error: null });
    } catch (err) {
      setSnap((s) => ({ ...s, error: err.message }));
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    lastFetch.current = 0;
    armed.current = true;
    previous.current = null;
  }, [version]);

  const state = useMemo(() => chainState(snap.data, snap.fetchedAt, now), [snap, now]);

  // Poll on the clock tick: soon when the timer is low, otherwise every 15 s.
  useEffect(() => {
    const alertAt = Number(getSetting('chain_alert_at')) || 0;
    const near = state.phase === 'running' && alertAt > 0 && state.secondsLeft <= alertAt + 15;
    // A running chain just ran out on the clock: look again at once, to see whether it broke or was hit in time.
    const awaitingAnswer = previous.current != null && state.phase !== 'running';
    if (Date.now() - lastFetch.current >= (near || awaitingAnswer ? 4000 : 15000)) refresh();
  }, [now, state, refresh, version]);

  // Alerts: low timer, and chain broken.
  useEffect(() => {
    const cfg = { alertAt: Number(getSetting('chain_alert_at')) || 0, minHits: Number(getSetting('chain_min_hits')) || 10 };
    const low = lowTimerAlert(armed.current, state, cfg);
    armed.current = low.armed;
    if (low.fire) {
      onAlertRef.current?.(`Chain timer under ${formatClock(cfg.alertAt)}: ${formatClock(state.secondsLeft)} left at ${state.count.toLocaleString()} hits!`, { severity: 'warning', sticky: true });
    }
    // Only judge a break against data fetched after the timer ran out, never against a stale reading.
    if (cfg.alertAt && snap.fetchedAt > 0 && chainBroke(previous.current?.state, state, cfg.minHits) && snap.fetchedAt >= (previous.current?.end ?? 0) * 1000) {
      onAlertRef.current?.(`Chain broke at ${previous.current.state.count.toLocaleString()} hits`, { severity: 'error', sticky: true });
    }
    if (state.phase === 'running') previous.current = { state, end: now + state.secondsLeft };
    else if (state.phase !== 'running' && previous.current && snap.fetchedAt >= previous.current.end * 1000) previous.current = null;
  }, [state, snap.fetchedAt, now]);

  return { ...state, error: snap.error, refresh };
}
