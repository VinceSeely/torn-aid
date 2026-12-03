import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findPrivateJetStock, hasAirstrip, parseOwnedShares, travelSetup } from '../src/api/travelSetup.js';

test('reads the shares owned, keyed by stock id', () => {
  assert.deepEqual(parseOwnedShares({ stocks: { 5: { stock_id: 5, total_shares: 9000000 }, 7: { total_shares: 12 } } }), { 5: 9000000, 7: 12 });
  assert.deepEqual(parseOwnedShares({}), {});
  assert.throws(() => parseOwnedShares({ error: { code: 16, error: 'Access level of this key is not high enough' } }), /Torn API error 16/);
});

test('finds the private jet stock by its benefit, or by the WLT acronym', () => {
  const byBenefit = { stocks: { 4: { name: 'Other', acronym: 'OTH', benefit: { requirement: 1, description: 'Something else' } },
    9: { name: 'Wind Lines Travel', acronym: 'WLT', benefit: { requirement: 9000000, description: 'Free private jet access' } } } };
  assert.deepEqual(findPrivateJetStock(byBenefit), { id: '9', name: 'Wind Lines Travel', requirement: 9000000 });
  const byAcronym = { stocks: { 3: { name: 'Wind Lines Travel', acronym: 'WLT', benefit: { requirement: 5 } } } };
  assert.equal(findPrivateJetStock(byAcronym).id, '3');
  assert.equal(findPrivateJetStock({ stocks: {} }), null);
});

test('an airstrip needs a private island with that modification', () => {
  assert.equal(hasAirstrip({ properties: { 1: { property: 'Mansion' } } }), false);
  assert.equal(hasAirstrip({ properties: { 1: { property: 'Private Island', modifications: ['Airstrip', 'Sauna'] } } }), true);
  assert.equal(hasAirstrip({ properties: { 1: { property: 'Private Island', modifications: ['Sauna'] } } }), false);
  assert.equal(hasAirstrip({ properties: { 1: { property: 'Private Island' } } }), null); // cannot see upgrades
});

test('the best plane is the fastest one that needs nothing bought', () => {
  const jet = { id: '9', name: 'WLT', requirement: 100 };
  assert.equal(travelSetup({ shares: { 9: 100 }, jetStock: jet, airstrip: true }).best, 'private');
  assert.equal(travelSetup({ shares: { 9: 99 }, jetStock: jet, airstrip: true }).best, 'airstrip');
  assert.equal(travelSetup({ shares: { 9: 99 }, jetStock: jet, airstrip: false }).best, 'standard');
  const unknown = travelSetup({ shares: null, jetStock: jet, airstrip: null });
  assert.deepEqual([unknown.privateJet, unknown.airstrip, unknown.best], [null, null, 'standard']);
  assert.match(travelSetup({ shares: { 9: 40 }, jetStock: jet, airstrip: false }).jetNote, /40 of 100 shares/);
});

import { readProperties, travelPerkLines } from '../src/api/travelSetup.js';

test('an airstrip is recognised under its other names and in object-shaped upgrades', () => {
  const asObjects = { properties: { 1: { property: 'Private Island', modifications: [{ name: 'Landing Strip' }, { name: 'Sauna' }] } } };
  assert.equal(hasAirstrip(asObjects), true);
  assert.equal(hasAirstrip({ properties: [{ property: 'Private Island', modifications: ['Airstrip'] }] }), true); // a list, not an object
  assert.equal(hasAirstrip({ properties: { 1: { property: { name: 'Private Island' }, upgrades: ['Runway'] } } }), true);
  assert.equal(readProperties({ properties: { 1: { property: 'Mansion', modifications: ['Pool'] } } })[0].mods[0], 'Pool');
});

test('perk lines that mention travel or carrying are listed with their source, the rest are ignored', () => {
  const perks = { faction_perks: ['+ 9 travel items', '+ 5% gym gains'], property_perks: ['Airstrip: faster flights'], job_perks: [], education_perks: 'oops' };
  assert.deepEqual(travelPerkLines(perks), ['faction: + 9 travel items', 'property: Airstrip: faster flights']);
  assert.deepEqual(travelPerkLines({}), []);
});

import { BASE_CAPACITY, perkCapacity, perkGivesAirstrip } from '../src/api/travelSetup.js';

// The lines a real account returned: a private island, a Medium Suitcase and 17 items carried.
const realPerks = { property_perks: ['+ Access to airstrip'], enhancer_perks: ['+ 2 travel items (Medium Suitcase)'], faction_perks: [], job_perks: [] };

test('carry is the base plus every "+ N travel items" perk, and the real account comes to 17', () => {
  const cap = perkCapacity(realPerks);
  assert.equal(cap.extra, 2);
  assert.deepEqual(cap.lines.map((l) => [l.source, l.n]), [['enhancer', 2]]);
  assert.equal(BASE_CAPACITY + cap.extra, 17);
  // a faction perk of +9 adds on top, without any change
  assert.equal(perkCapacity({ ...realPerks, faction_perks: ['+ 9 travel items'] }).extra, 11);
  assert.equal(perkCapacity({}).extra, 0);
  assert.equal(perkCapacity(null), null);
});

test('an airstrip is found from the property perk', () => {
  assert.equal(perkGivesAirstrip(realPerks), true);
  assert.equal(perkGivesAirstrip({ property_perks: ['+ 5% happy'] }), false);
  assert.equal(perkGivesAirstrip(null), null);
});

test('properties whose upgrades come back unnamed do not break detection, and flag-style upgrades are read', () => {
  const unnamed = { properties: { 1: { property: 'Private Island', modifications: [0, 0, 0, 0] } } };
  assert.equal(hasAirstrip(unnamed), false); // seen, but nothing named an airstrip
  assert.equal(readProperties(unnamed)[0].raw, '[0,0,0,0]');
  assert.equal(hasAirstrip({ properties: { 1: { property: 'Private Island', modifications: { sauna: 1, airstrip: 1, pool: 0 } } } }), true);
});

test('the setup uses the perk for the airstrip and for the carry', () => {
  const setup = travelSetup({ shares: {}, jetStock: { id: '9', name: 'WLT', requirement: 9000000 }, airstrip: false, perkAirstrip: true, perks: perkCapacity(realPerks) });
  assert.equal(setup.best, 'airstrip');
  assert.deepEqual([setup.capacity.base, setup.capacity.extra, setup.capacity.total], [15, 2, 17]);
  // nothing readable: unknown, never a guess
  const blind = travelSetup({ shares: null, jetStock: null, airstrip: null, perkAirstrip: null, perks: null });
  assert.deepEqual([blind.airstrip, blind.capacity], [null, null]);
});

test('upgrades sent as on/off flags are read, and an all-off list is "none installed", not "none named"', () => {
  const flags = { properties: { 1: { property: 'Private Island', modifications: { hot_tub: 1, sauna: 1, pool: 1, open_bar: 1, shooting_range: 1, airstrip: 1 } }, 2: { property: 'Apartment', modifications: { interior: 0, hot_tub: 0, airstrip: 0 } } } };
  const [island, flat] = readProperties(flags);
  assert.deepEqual(island.mods, ['hot_tub', 'sauna', 'pool', 'open_bar', 'shooting_range', 'airstrip']);
  assert.equal(hasAirstrip(flags), true);
  assert.deepEqual(flat.mods, []);
  assert.equal(flat.flags, 3); // three possible upgrades, none installed
  assert.equal(readProperties({ properties: { 1: { property: 'Mansion', modifications: [0, 0] } } })[0].flags, 0); // a plain list is not flags
});

test('the real account\'s perks add up to 26', () => {
  const perks = { faction_perks: ['+ 9 travel item capacity'], property_perks: ['+ Access to airstrip'], enhancer_perks: ['+ 2 travel items (Medium Suitcase)'] };
  const cap = perkCapacity(perks);
  assert.deepEqual(cap.lines.map((l) => [l.source, l.n]), [['faction', 9], ['enhancer', 2]]);
  assert.equal(BASE_CAPACITY + cap.extra, 26);
  assert.equal(perkGivesAirstrip(perks), true);
});
