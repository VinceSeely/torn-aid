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

// Each plane type multiplies the standard time.
export const PLANES = {
  standard: { label: 'Standard airliner', factor: 1 },
  airstrip: { label: 'Airstrip (30% faster)', factor: 0.7 },
  private: { label: 'Private jet (50% faster)', factor: 0.5 },
  business: { label: 'Business class (70% faster)', factor: 0.3 },
};

export function roundTripMinutes(key, plane = 'standard') {
  const oneWay = FLIGHT_MINUTES[key];
  const factor = PLANES[plane]?.factor ?? 1;
  return oneWay ? Math.round(oneWay * factor) * 2 : null;
}
