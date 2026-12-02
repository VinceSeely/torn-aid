import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getFactionMembers, getMyFaction, getRankedWar } from '../api/torn.js';
import { getEstimates } from '../api/ffscouter.js';
import { getSetting, setSetting } from '../core/settings.js';
import { dueAlerts } from './alerts.js';
import { chooseEnemy, readWar } from './war.js';
import { normalizeMembers, rankTargets } from './targets.js';

const REFRESH_MS = 30 * 1000;
const nowSeconds = () => Math.floor(Date.now() / 1000);

/**
 * Everything the war panels share: the ranked war, the faction we are hitting, its ranked members with fair
 * fight estimates, and the out-of-hospital alerts. It lives above the panels so alerts keep working while the
 * panel is hidden. `version` changes when settings are saved, which reloads everything.
 */
export function useWarData(version, onAlert) {
  const [data, setData] = useState({ war: null, enemy: null, members: null, estimates: {} });
  const [status, setStatus] = useState({ loading: false, error: null, ffError: null, stale: false });
  const [now, setNow] = useState(nowSeconds);
  const [watched, setWatched] = useState(() => getSetting('watched'));
  const onAlertRef = useRef(onAlert);
  onAlertRef.current = onAlert;

  useEffect(() => {
    const tick = setInterval(() => setNow(nowSeconds()), 1000);
    return () => clearInterval(tick);
  }, []);

  const refresh = useCallback(async () => {
    const apiKey = getSetting('api_key');
    if (!apiKey) return;
    setStatus((s) => ({ ...s, loading: true, error: null }));
    try {
      let myId = Number(getSetting('my_faction')) || null;
      if (!myId) myId = (await getMyFaction(apiKey)).faction?.id ?? null;

      // A failed war look-up must not hide the manual faction: fall back to no war.
      let war = null;
      if (myId) {
        try {
          war = readWar((await getRankedWar(myId, apiKey)).ranked, myId, nowSeconds());
        } catch {}
      }
      const enemy = chooseEnemy(war, getSetting('enemy_faction'));
      if (!enemy) {
        setData({ war, enemy: null, members: null, estimates: {} });
        setStatus({ loading: false, error: null, ffError: null, stale: false });
        return;
      }

      const res = await getFactionMembers(enemy.id, apiKey);
      const members = normalizeMembers(res.members);
      let estimates = {};
      let ffError = null;
      try {
        estimates = await getEstimates(members.map((m) => m.id), getSetting('ff_key'));
      } catch (err) {
        ffError = err.message;
      }
      setData({ war, enemy, members, estimates });
      setStatus({ loading: false, error: null, ffError, stale: Boolean(res.stale) });
    } catch (err) {
      setStatus((s) => ({ ...s, loading: false, error: err.message }));
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, [version, refresh]);

  const rows = useMemo(
    () =>
      data.members
        ? rankTargets(data.members, now).map((m) => {
            const e = data.estimates[m.id];
            return { ...m, ff: e?.ff ?? null, bsHuman: e?.bsHuman ?? null };
          })
        : [],
    [data, now],
  );

  // Alerts: one toast per member who has left hospital, then they come off the watch list.
  useEffect(() => {
    const due = dueAlerts(rows, watched, now);
    if (!due.length) return;
    const ids = new Set(due.map((r) => r.id));
    const next = watched.filter((id) => !ids.has(id));
    setWatched(next);
    setSetting('watched', next);
    due.forEach((r) => onAlertRef.current?.(`${r.name} is out of hospital`, r));
  }, [rows, watched, now]);

  const toggleWatch = useCallback((id) => {
    setWatched((cur) => {
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      setSetting('watched', next);
      return next;
    });
  }, []);

  const watchAllHeld = useCallback(() => {
    const ids = rows.filter((r) => r.secondsLeft != null).map((r) => r.id);
    setWatched((cur) => {
      const next = [...new Set([...cur, ...ids])];
      setSetting('watched', next);
      return next;
    });
  }, [rows]);

  return { ...data, ...status, rows, now, watched, toggleWatch, watchAllHeld, refresh };
}
