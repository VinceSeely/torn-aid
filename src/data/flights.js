// One-way flight minutes on a standard airliner, keyed like COUNTRIES. These are Torn's usual times; check them
// against the travel page, and tell us if one has changed.
export const FLIGHT_MINUTES = {
  mex: 26,
  cay: 35,
  can: 41,
  haw: 134,
  uni: 159,
  arg: 167,
  swi: 175,
  jap: 225,
  chi: 242,
  uae: 271,
  sou: 297,
};

// Typical one-way ticket price on a standard airliner. The way back to Torn is taken to be free. Like the times, these
// are Torn's usual figures from memory: check them against the travel agency page.
export const TICKET_COST = {
  mex: 6500,
  cay: 10000,
  can: 9000,
  haw: 11000,
  uni: 18000,
  arg: 21000,
  swi: 27000,
  jap: 32000,
  chi: 35000,
  uae: 32000,
  sou: 40000,
};

// Each plane type multiplies the standard time. `free` types need no ticket purchase beyond the standard price;
// `cost` is the multiple of the standard price. Business class is the only one assumed to cost extra.
export const PLANES_NOTE = 'Airstrip and private jet need something you own (a private island airstrip, Wind Lines Travel shares); business class can be bought.';
export const PLANES = {
  standard: { label: 'Standard airliner', factor: 1, cost: 1 },
  airstrip: { label: 'Airstrip (30% faster)', factor: 0.7, cost: 1 },
  private: { label: 'Private jet (50% faster)', factor: 0.5, cost: 1 },
  business: { label: 'Business class (70% faster)', factor: 0.3, cost: 4 },
};

export function roundTripMinutes(key, plane = 'standard') {
  const oneWay = FLIGHT_MINUTES[key];
  const factor = PLANES[plane]?.factor ?? 1;
  return oneWay ? Math.round(oneWay * factor) * 2 : null;
}

/** What one trip's flight costs to get there, for the plane type. */
export function ticketCost(key, plane = 'standard') {
  const base = TICKET_COST[key];
  return base == null ? null : Math.round(base * (PLANES[plane]?.cost ?? 1));
}
