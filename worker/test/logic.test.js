import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claim, claimFirst, emptyRoom, LIMITS, prune, release, setNotes, view } from '../src/logic.js';

const NOW = 1_700_000_000;
const ann = { id: 1, name: 'Ann' };
const bob = { id: 2, name: 'Bob' };

test('a free target can be claimed, and the claim records who and until when', () => {
  const r = claim(emptyRoom(), ann, 555, NOW);
  assert.equal(r.ok, true);
  assert.deepEqual(r.claim.by, ann);
  assert.equal(r.claim.until, NOW + LIMITS.ttl);
  assert.equal(r.room.v, 1);
});

test('only one person can hold a target at a time', () => {
  const a = claim(emptyRoom(), ann, 555, NOW).room;
  const b = claim(a, bob, 555, NOW + 10);
  assert.equal(b.ok, false);
  assert.equal(b.error, 'claimed');
  assert.equal(b.claim.by.name, 'Ann');
});

test('claiming your own target again renews it and keeps its start time', () => {
  const a = claim(emptyRoom(), ann, 555, NOW).room;
  const again = claim(a, ann, 555, NOW + 100);
  assert.equal(again.ok, true);
  assert.equal(again.claim.at, NOW);
  assert.equal(again.claim.until, NOW + 100 + LIMITS.ttl);
});

test('an expired claim is free for someone else', () => {
  const a = claim(emptyRoom(), ann, 555, NOW).room;
  const later = claim(a, bob, 555, NOW + LIMITS.ttl + 1);
  assert.equal(later.ok, true);
  assert.equal(later.claim.by.name, 'Bob');
});

test('the lifetime of a claim is kept within sensible bounds', () => {
  assert.equal(claim(emptyRoom(), ann, 5, NOW, 99999).claim.until, NOW + LIMITS.maxTtl);
  assert.equal(claim(emptyRoom(), ann, 5, NOW, 1).claim.until, NOW + 30);
  assert.equal(claim(emptyRoom(), ann, 5, NOW, 'abc').claim.until, NOW + LIMITS.ttl);
});

test('nobody can hoard targets', () => {
  let room = emptyRoom();
  for (let t = 1; t <= LIMITS.perUser; t += 1) room = claim(room, ann, t, NOW).room;
  assert.equal(claim(room, ann, 99, NOW).error, 'limit');
  assert.equal(claim(room, bob, 99, NOW).ok, true); // someone else is not affected
  assert.equal(claim(room, ann, 1, NOW + 5).ok, true); // renewing one of your own is not a new claim
});

test('bad targets are refused', () => {
  for (const bad of [0, -3, 1.5, NaN, 'x', 1e12, undefined]) assert.equal(claim(emptyRoom(), ann, bad, NOW).error, 'bad-target');
});

test('only the owner can release, and releasing nothing is harmless', () => {
  const a = claim(emptyRoom(), ann, 555, NOW).room;
  assert.equal(release(a, bob, 555, NOW).error, 'not-yours');
  const freed = release(a, ann, 555, NOW);
  assert.equal(freed.ok, true);
  assert.deepEqual(freed.room.claims, {});
  assert.equal(release(freed.room, bob, 555, NOW).ok, true);
});

test('claim first takes the first free target in order, so two people never get the same one', () => {
  const a = claim(emptyRoom(), ann, 10, NOW).room; // Ann holds the best one
  const b = claimFirst(a, bob, [10, 20, 30], NOW);
  assert.equal(b.target, 20);
  const next = claimFirst(b.room, { id: 3, name: 'Cy' }, [10, 20, 30], NOW);
  assert.equal(next.target, 30);
  assert.equal(claimFirst(next.room, { id: 4, name: 'Di' }, [10, 20, 30], NOW).error, 'none-free');
  assert.equal(claimFirst(emptyRoom(), ann, [], NOW).error, 'none-free');
  assert.equal(claimFirst(a, ann, [10, 20], NOW).target, 10); // your own claim counts as free to you
});

test('expired claims are dropped from what clients see', () => {
  const a = claim(emptyRoom(), ann, 555, NOW).room;
  assert.deepEqual(Object.keys(view(a, NOW + 10).claims), ['555']);
  assert.deepEqual(view(a, NOW + LIMITS.ttl + 1).claims, {});
  assert.equal(prune(a, NOW), a); // nothing to drop: the same object comes back
});

test('notes are shared, attributed and limited in length', () => {
  const r = setNotes(emptyRoom(), ann, 'x'.repeat(LIMITS.maxNotes + 50), NOW).room;
  assert.equal(r.notes.text.length, LIMITS.maxNotes);
  assert.equal(r.notes.by.name, 'Ann');
  assert.equal(setNotes(r, bob, undefined, NOW + 1).room.notes.text, '');
});
