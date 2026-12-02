// Short wording for what the stock history says about an item. Pure.
export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${Math.max(1, m)}m`;
}

/** One line for under an item's name: what we know about its refills. */
export function stockStatus(a, nowS) {
  if (!a || a.observations < 2) return { text: 'Learning: not enough history yet', known: false };
  const parts = [];
  if (a.current === 0 && a.outSince != null) parts.push(`out for ${formatDuration(nowS - a.outSince)}`);
  if (a.lastRestockAt != null) parts.push(`restocked ${formatDuration(nowS - a.lastRestockAt)} ago`);
  if (a.nextRestockAt != null) {
    parts.push(a.nextRestockAt > nowS ? `next ~${formatDuration(a.nextRestockAt - nowS)}` : `restock overdue by ${formatDuration(nowS - a.nextRestockAt)}`);
  }
  if (a.current > 0 && a.emptiesAt != null && a.emptiesAt > nowS) parts.push(`empties ~${formatDuration(a.emptiesAt - nowS)}`);
  if (parts.length === 0) parts.push(`seen for ${formatDuration(a.spanS)}, no restock yet`);
  return { text: parts.join(' · '), known: true };
}
