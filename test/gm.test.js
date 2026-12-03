import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coerce } from '../src/core/gm.js';

test('a faithful store is left alone', () => {
  assert.equal(coerce('flights', 'war'), 'flights');
  assert.equal(coerce(17, 5), 17);
  assert.equal(coerce(true, false), true);
  assert.deepEqual(coerce({ a: 1 }, {}), { a: 1 });
  assert.deepEqual(coerce([1, 2], []), [1, 2]);
});

test('missing, empty and null values give the fallback', () => {
  for (const missing of [undefined, null, '']) {
    assert.equal(coerce(missing, 'flights'), 'flights');
    assert.equal(coerce(missing, 15), 15);
    assert.equal(coerce(missing, false), false);
    assert.deepEqual(coerce(missing, []), []);
  }
  assert.equal(coerce('', ''), ''); // an empty string is a real value when the default is an empty string (an unset key)
});

test('JSON text from a manager that stringifies everything is read back properly', () => {
  assert.equal(coerce('"war"', 'flights'), 'war');
  assert.equal(coerce('17', 5), 17);
  assert.equal(coerce('false', true), false);
  assert.deepEqual(coerce('{"left":16,"bottom":56}', null), { left: 16, bottom: 56 });
  assert.deepEqual(coerce('{"7":"Dahlia"}', {}), { 7: 'Dahlia' });
  assert.deepEqual(coerce('[1,2,3]', []), [1, 2, 3]);
  assert.equal(coerce('null', 'x'), 'x');
});

test('a value of the wrong type becomes the fallback instead of crashing a panel later', () => {
  assert.deepEqual(coerce('not json', []), []); // used to reach .map() as a string
  assert.deepEqual(coerce(7, []), []);
  assert.deepEqual(coerce([1], {}), {}); // an array where an object belongs
  assert.deepEqual(coerce({ a: 1 }, []), []);
  assert.equal(coerce('abc', 5), 5);
  assert.equal(coerce(NaN, 5), 5);
  assert.equal(coerce({}, 'flights'), 'flights');
  assert.equal(coerce(1, true), true);
});

test('an unknown type (a null default) accepts objects and arrays, and parses them from text', () => {
  assert.deepEqual(coerce({ a: 1 }, null), { a: 1 });
  assert.deepEqual(coerce('{"a":1}', null), { a: 1 });
  assert.equal(coerce('plain text', null), 'plain text');
  assert.equal(coerce(undefined, null), null);
});

test('a text value that merely looks like JSON stays text when a string is wanted', () => {
  assert.equal(coerce('123', 'abc'), '123');
  assert.equal(coerce('true', 'abc'), 'true');
  assert.equal(coerce('K1b2', ''), 'K1b2'); // a Torn key stored as text
});
