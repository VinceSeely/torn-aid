// Things Torn's own page already shows, read once on demand so the player need not retype them.
// Both are best-effort: Torn can change its markup, so each returns null when it cannot be found.

/** Cash on hand, from the sidebar's money figure. */
export function readPageMoney() {
  const el = document.querySelector('#user-money');
  const value = Number(el?.dataset?.money ?? String(el?.textContent ?? '').replace(/[^\d]/g, ''));
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** How many items can be carried, from the travel page's "You are carrying 1 / 11 items" line. */
export function readPageCapacity() {
  const match = /carrying\s+[\d,]+\s*\/\s*([\d,]+)/i.exec(document.body?.textContent ?? '');
  const value = match ? Number(match[1].replace(/,/g, '')) : NaN;
  return Number.isFinite(value) && value > 0 ? value : null;
}
