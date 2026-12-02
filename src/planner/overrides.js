// Which Plan-tab values the player has typed over, and what each would go back to. Pure.
// Each entry: { key, label } where label says what the reset does, for example "Cash → $1,596,758 (from the page)".

export const DEFAULT_HOURS = 2;
export const ASSUMED_CAPACITY = 5;

const money = (n) => `$${Math.round(n).toLocaleString()}`;

export function planOverrides({ cash, pageMoney, hours, capacitySource, pageCapacity, bonus, useBonus, planeSetting }) {
  const out = [];
  if (String(cash ?? '') !== String(pageMoney ?? '')) {
    out.push({ key: 'cash', label: `Cash → ${pageMoney != null ? `${money(pageMoney)} (from the page)` : 'empty'}` });
  }
  if (Number(hours) !== DEFAULT_HOURS) out.push({ key: 'hours', label: `Hours → ${DEFAULT_HOURS}` });
  if (capacitySource === 'you') {
    out.push({ key: 'capacity', label: `Carry → ${pageCapacity != null ? `${pageCapacity} (from the travel page)` : `${ASSUMED_CAPACITY} (assumed)`}` });
  }
  if (bonus > 0 || useBonus) out.push({ key: 'bonus', label: 'Extra later → none' });
  if (planeSetting !== 'auto') out.push({ key: 'plane', label: 'Plane → Auto' });
  return out;
}

/**
 * Which carry to use, and why. What the player typed always wins, the travel page fills in when they have not set one,
 * the last number the page showed is the fallback at home, and 5 is only an assumption. Nothing here is ever written
 * over the player's own number.
 */
export function resolveCapacity({ yours, saved, pageCapacity, lastPage }) {
  if (yours) return { value: saved, source: 'you' };
  if (pageCapacity) return { value: pageCapacity, source: 'page' };
  if (lastPage) return { value: lastPage, source: 'page-last' };
  return { value: ASSUMED_CAPACITY, source: 'assumed' };
}
