// Which watched members have just left hospital. Pure; the caller removes them from the watch list once alerted.
const HELD = new Set(['Hospital', 'Jail', 'Federal']);

/**
 * A watched member is due when their release time has passed, or when fresh data already shows them Okay.
 * Using the timer means the alert does not wait for the next refresh.
 */
export function dueAlerts(rows, watchedIds, nowS) {
  const watched = new Set(watchedIds);
  return rows.filter(
    (r) => watched.has(r.id) && (r.state === 'Okay' || (HELD.has(r.state) && r.until > 0 && r.until <= nowS)),
  );
}
