// The player's own settings, kept in userscript storage. Keys never leave the browser except to the
// service they belong to: the Torn key to api.torn.com, the FFScouter key to ffscouter.com.
import { getStored, setStored } from './gm.js';

const DEFAULTS = {
  api_key: '', // Torn API key (Public access is enough)
  ff_key: '', // FFScouter key, optional; without it there are no fair fight estimates
  capacity: 35, // items carried per flight
  my_faction: '', // optional: only needed if Torn refuses /user/faction for the key
  enemy_faction: '', // used when no ranked war is on
  chain_alert_at: 60, // seconds left that trigger the chain alert; 0 turns it off
  chain_min_hits: 10, // only chains this long raise alerts
  min_ff: 2, // chain target search range outside a war
  max_ff: 3,
  view: 'flights',
  collapsed: false, // whole widget folded down to a small tab
  watched: [], // member ids with an "out of hospital" alert set
};

export const getSetting = (name) => getStored(name, DEFAULTS[name]);
export const setSetting = (name, value) => setStored(name, value);
