// The player's own settings, kept in userscript storage. Keys never leave the browser except to the
// service they belong to: the Torn key to api.torn.com, the FFScouter key to ffscouter.com.
import { getStored, setStored } from './gm.js';

const DEFAULTS = {
  api_key: '', // Torn API key (Public access is enough)
  ff_key: '', // FFScouter key, optional; without it there are no fair fight estimates
  capacity: 15, // items carried per flight: Torn's base, only an assumption until the travel page, your perks or you say otherwise
  capacity_page: 0, // the last carry the travel page showed; a fallback only, never written over your own
  plan_cash: null, // cash you typed in the Plan tab (null = use the page's figure)
  capacity_set: false, // true once you have entered it yourself
  capacity_bonus: 0, // extra items you expect to get later, such as a faction perk
  capacity_use_bonus: false, // plan with that extra now
  my_faction: '', // optional: only needed if Torn refuses /user/faction for the key
  enemy_faction: '', // used when no ranked war is on
  chain_alert_at: 60, // seconds left that trigger the chain alert; 0 turns it off
  chain_min_hits: 10, // only chains this long raise alerts
  ff_min: 0, // fair fight range you want to hit (0 = no limit): filters War and Chain, and is the target search range
  ff_max: 0,
  view: 'flights',
  ignored_items: {}, // flights: items you have chosen to ignore, { itemId: name }
  item_types: [], // flights: item categories to show (empty = all)
  plan_hours: 2, // flight planner: time to spend
  plan_plane: 'auto', // 'auto' (detected from your account) or standard / airstrip / private / business
  plan_full: false, // plan as if every shelf were full
  tab_style: 'auto', // the tab buttons: 'auto' (icons on a phone or in Torn PDA), 'icons' or 'text'
  addiction_target: 4, // the penalty (%) you want to get down to
  rehab_cost_each: 250000, // what you spend per rehab; it also sets how many points one rehab removes
  addiction_work_target: 0, // working-stat penalty (effectiveness points) you want to get down to; 0 = not used
  addiction_learned_drop: null, // points one rehab took off, learned from your own readings
  addiction_history: [], // recent penalty readings [{ t, pct, rehabs }]
  work_track: null, // what the company addiction forecast has seen so far (drug counts and windows since the last update)
  addiction_snapshot: null, // the latest reading, for the route planner's rehab hint
  plan_rehab: false, // the plan must include a rehab trip to Switzerland
  plan_rehab_cost: 0, // what rehab costs, if you know it
  plan_forecast: true, // plan against the stock predicted at landing time, not today's shelf
  plan_tickets: true, // count ticket costs in plans
  wait_limit_min: 15, // time abroad above which medical supplies are worth bringing
  plan_fee_market: true, // take the item market's 5% off everything but flowers and plushies
  plan_fee_anon: false, // and a further 10% if you list anonymously (the two add up)
  plan_fallback: true, // when the chosen categories run short, fill the rest of the carry with the best of the others
  plan_restock: false, // assume stock refills between trips
  position: null, // { left, bottom } px from the window's left and bottom edges after the widget is dragged
  collapsed: false, // whole widget folded down to a small tab
  watched: [], // member ids with an "out of hospital" alert set
};

/** The value a setting has until the player changes it. */
export const defaultOf = (name) => DEFAULTS[name];
export const getSetting = (name) => getStored(name, DEFAULTS[name]);
export const setSetting = (name, value) => setStored(name, value);
