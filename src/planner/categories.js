// Item categories for the flight filter. Torn's item list gives each item a type such as "Plushie" or "Defensive".
// Anything we do not name here is "other", including types Torn adds later.
export const CATEGORIES = [
  { key: 'plushie', label: 'Plushies' },
  { key: 'flower', label: 'Flowers' },
  { key: 'drug', label: 'Drugs' },
  { key: 'armor', label: 'Armor' },
  { key: 'weapon', label: 'Weapons' },
  { key: 'other', label: 'Other' },
];

const BY_TYPE = {
  plushie: 'plushie',
  flower: 'flower',
  drug: 'drug',
  defensive: 'armor', // Torn's name for armor
  armor: 'armor',
  armour: 'armor',
  primary: 'weapon',
  secondary: 'weapon',
  melee: 'weapon',
  weapon: 'weapon',
};

export const categoryOf = (type) => BY_TYPE[String(type ?? '').toLowerCase()] ?? 'other';

/**
 * Keeps stock rows whose category is selected. No selection means every category. `types` is { itemId: type };
 * an item whose type is not known yet counts as "other".
 */
export function filterByCategory(stocks, types, selected) {
  if (!selected || selected.length === 0) return stocks;
  const chosen = new Set(selected);
  return stocks.filter((s) => chosen.has(categoryOf(types[s.id])));
}

/** The same filter over YATA's whole { country: { stocks } } map, for the route planner. */
export function filterCountries(countries, types, selected) {
  if (!countries || !selected || selected.length === 0) return countries;
  return Object.fromEntries(
    Object.entries(countries).map(([key, c]) => [key, { ...c, stocks: filterByCategory(c.stocks ?? [], types, selected) }]),
  );
}
