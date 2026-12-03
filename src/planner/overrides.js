// Which Plan-tab values the player has typed over, and what each would go back to. Pure.
// Each entry: { key, label } where label says what the reset does, for example "Cash → $1,596,758 (from the page)".

export const DEFAULT_HOURS = 2;
export const ASSUMED_CAPACITY = 15; // Torn's base carry, worked out from a real account (17 = 15 + a Medium Suitcase's 2)

const money = (n) => `$${Math.round(n).toLocaleString()}`;

const SOURCE_TEXT = { page: 'from the travel page', perks: 'from your perks', 'page-last': 'last seen on the travel page', assumed: 'assumed' };

// `autoCapacity` is what the carry would be if the player had not typed one: { value, source } from resolveCapacity.
export function planOverrides({ cash, pageMoney, hours, capacitySource, autoCapacity, bonus, useBonus, planeSetting }) {
  const out = [];
  if (String(cash ?? '') !== String(pageMoney ?? '')) {
    out.push({ key: 'cash', label: `Cash → ${pageMoney != null ? `${money(pageMoney)} (from the page)` : 'empty'}` });
  }
  if (Number(hours) !== DEFAULT_HOURS) out.push({ key: 'hours', label: `Hours → ${DEFAULT_HOURS}` });
  if (capacitySource === 'you') {
    out.push({ key: 'capacity', label: `Carry → ${autoCapacity.value} (${SOURCE_TEXT[autoCapacity.source]})` });
  }
  if (bonus > 0 || useBonus) out.push({ key: 'bonus', label: 'Extra later → none' });
  if (planeSetting !== 'auto') out.push({ key: 'plane', label: 'Plane → Auto' });
  return out;
}

/**
 * Which carry to use, and why. What the player typed always wins; then the travel page's number (while abroad); then
 * the total of their own perks (the base plus every "+ N travel items", which needs their key); then the last number
 * the page showed; and the base is only an assumption. Nothing here is ever written over the player's own number.
 */
export function resolveCapacity({ yours, saved, pageCapacity, perks = null, lastPage }) {
  if (yours) return { value: saved, source: 'you' };
  if (pageCapacity) return { value: pageCapacity, source: 'page' };
  if (perks) return { value: perks, source: 'perks' };
  if (lastPage) return { value: lastPage, source: 'page-last' };
  return { value: ASSUMED_CAPACITY, source: 'assumed' };
}

/**
 * Whether the "Extra later" figure is already included in the carry that your perks add up to: returns the matching perk
 * line ({ source, text, n }) when one adds exactly that many items, else null. Used to warn about counting it twice.
 */
export function bonusAlreadyCounted(bonus, lines) {
  if (!(bonus > 0) || !Array.isArray(lines)) return null;
  return lines.find((l) => l.n === bonus) ?? null;
}
