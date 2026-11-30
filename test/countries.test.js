import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COUNTRIES } from '../src/data/countries.js';

test('every YATA country key has a non-empty display name', () => {
  const entries = Object.entries(COUNTRIES);
  assert.ok(entries.length > 0);
  for (const [key, name] of entries) {
    assert.match(key, /^[a-z]{3}$/, `key ${key} should be three lowercase letters`);
    assert.ok(name.trim().length > 0, `country ${key} needs a name`);
  }
});
