// Your own record in your company, from the Torn API (v2): your position and the parts that make up your work
// effectiveness (working stats, settled in, addiction and so on). The shapes are not something we can check from here, so
// the parts are listed as Torn sends them rather than assumed by name, and anything missing comes back as null.
import { cached } from '../core/gm.js';
import { toNumber, toText } from '../core/text.js';
import { assertNoTornError, tornV2Get } from './torn.js';

const TTL_MS = 2 * 60 * 1000;

const asList = (x) => (Array.isArray(x) ? x : Object.values(x ?? {}));

/** { id, name } of the key's owner, from `/user/basic`. */
export function parseWho(payload) {
  assertNoTornError(payload);
  const id = Number(payload?.profile?.id);
  const name = payload?.profile?.name;
  return Number.isInteger(id) && id > 0 ? { id, name: name ?? null } : null;
}

/**
 * The key owner's record among their company's employees, matched by player id, or by name when there is no id.
 * Returns { position, days, effectiveness: { part: number }, total } or null if they are not in the list.
 * `effectiveness` holds every numeric part Torn sends, in the order sent; `total` is the part called total, if any.
 */
export function parseEmployee(payload, who) {
  assertNoTornError(payload);
  const mine = asList(payload?.employees).find((e) => (e?.id != null && Number(e.id) === who.id) || (who.name && e?.name === who.name));
  if (!mine) return null;
  const parts = {};
  for (const [key, value] of Object.entries(mine.effectiveness ?? {})) {
    const n = toNumber(value); // a number, or a small object holding one
    if (n !== null) parts[key] = n;
  }
  return {
    position: toText(mine.position), // Torn may send { id, name }; drawing an object as text crashes the widget
    days: toNumber(mine.days_in_company),
    effectiveness: parts,
    total: parts.total ?? null,
  };
}

/** "settled_in" -> "Settled in". */
export function partLabel(key) {
  const text = key.replace(/_/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Your company record, or a reason it is not available. Resolves one of:
 *   { employee }                    the record
 *   { employee: null, reason }      'denied' (the key cannot read it, Torn error 16), 'none' (not in a company or not in
 *                                   the list), or 'error' with `message`
 */
export function getWork(apiKey) {
  return cached('work_v2', TTL_MS, async () => { // v2: v1 copies could hold a position that was an object
    const who = parseWho(await tornV2Get('/user/basic', apiKey));
    if (!who) return { employee: null, reason: 'error', message: 'Torn did not say who this key belongs to' };
    try {
      const employee = parseEmployee(await tornV2Get('/company/employees', apiKey), who);
      return employee ? { employee, who } : { employee: null, reason: 'none', who };
    } catch (err) {
      const message = err.message ?? String(err);
      if (/error 16/.test(message)) return { employee: null, reason: 'denied', who };
      // Torn's own wording when the player has no company is not something we can rely on, so treat any refusal as "none".
      if (/Torn API error \d+/.test(message)) return { employee: null, reason: 'none', message, who };
      return { employee: null, reason: 'error', message, who };
    }
  });
}
