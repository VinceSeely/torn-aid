// Torn's API is not consistent about whether a thing is plain text or a small object ({ id, name }). Drawing an object
// as text makes React throw, which used to take the whole widget down with it. These turn whatever arrived into
// something that is always safe to draw.

const NAME_KEYS = ['name', 'title', 'label', 'description', 'text', 'value'];
const NUMBER_KEYS = ['value', 'amount', 'points', 'effect', 'total'];

/** Text for display: a string as it is, a number or boolean as text, an object by its name-like field, else null. */
export function toText(v) {
  if (v == null) return null;
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'object') {
    for (const k of NAME_KEYS) if (typeof v[k] === 'string') return v[k];
  }
  return null;
}

/** A finite number from a number, a numeric string, or a small object holding one; else null. */
export function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  if (v && typeof v === 'object') {
    for (const k of NUMBER_KEYS) {
      const n = toNumber(v[k]);
      if (n !== null) return n;
    }
  }
  return null;
}
