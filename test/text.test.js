import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toNumber, toText } from '../src/core/text.js';

test('anything that arrives as text-like becomes plain text, and everything else becomes null', () => {
  assert.equal(toText('Manager'), 'Manager');
  assert.equal(toText(7), '7');
  assert.equal(toText(false), 'false');
  assert.equal(toText({ id: 3, name: 'Manager' }), 'Manager'); // the shape that crashed the Addiction tab
  assert.equal(toText({ id: 3, title: 'Cook' }), 'Cook');
  assert.equal(toText({ id: 3 }), null); // an object with nothing to show
  assert.equal(toText([1, 2]), null);
  assert.equal(toText(null), null);
  assert.equal(toText(undefined), null);
});

test('numbers are read from numbers, numeric text and small objects, and nothing else', () => {
  assert.equal(toNumber(45), 45);
  assert.equal(toNumber(-7.5), -7.5);
  assert.equal(toNumber('12'), 12);
  assert.equal(toNumber({ value: 45 }), 45);
  assert.equal(toNumber({ amount: '3' }), 3);
  assert.equal(toNumber({ label: 'x' }), null);
  for (const bad of [NaN, Infinity, '', 'abc', null, undefined, [], {}]) assert.equal(toNumber(bad), null);
});
