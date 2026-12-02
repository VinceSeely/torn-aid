// Items the player has chosen to ignore. Kept as { [itemId]: name } so the list can still show a name for an item
// that is not in stock at the moment. Pure.

/** Stock rows without the ignored items. */
export function dropIgnored(stocks, ignored) {
  if (!ignored || Object.keys(ignored).length === 0) return stocks;
  return stocks.filter((s) => !(String(s.id) in ignored));
}

/** The same over YATA's whole { country: { stocks } } map, for the route planner. */
export function dropIgnoredCountries(countries, ignored) {
  if (!countries || !ignored || Object.keys(ignored).length === 0) return countries;
  return Object.fromEntries(Object.entries(countries).map(([key, c]) => [key, { ...c, stocks: dropIgnored(c.stocks ?? [], ignored) }]));
}

export const ignoreItem = (ignored, id, name) => ({ ...ignored, [id]: name ?? `Item ${id}` });

export function restoreItem(ignored, id) {
  const next = { ...ignored };
  delete next[id];
  return next;
}
