import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFakeDb } from '../helpers/fakeAdapters.mjs';
import { pendScope, ignorePendingMany, unignorePending, pendingItems } from '../../src/application/smsImport.js';
import { dayRel, dayStart } from '../../src/domain/time.js';

var DAY = 864e5;
var NOW = Date.UTC(2026, 11, 12, 10, 0, 0); // 12:00 Cairo
var mk = function (id, ago) { return { id: id, ts: NOW - ago, k: 'in', a: 10 }; };
var queue = function (fn) { return fn(); };

test('pendScope: old7 keeps today + 6 days, before keeps today, all hides everything', function () {
  var items = [mk('a', 0), mk('b', 3 * DAY), mk('c', 6 * DAY), mk('d', 7 * DAY), mk('e', 30 * DAY)];
  assert.deepEqual(pendScope(items, NOW, 'old7').ids.sort(), ['d', 'e']);
  assert.deepEqual(pendScope(items, NOW, 'before').ids.sort(), ['b', 'c', 'd', 'e']);
  assert.equal(pendScope(items, NOW, 'all').ids.length, 5);
  var s = pendScope(items, NOW, 'old7');
  assert.equal(s.oldest, NOW - 30 * DAY); assert.equal(s.newest, NOW - 7 * DAY);
  assert.equal(pendScope([], NOW, 'all').ids.length, 0);
});

test('ignorePendingMany adds only new ids, is idempotent, and unignore removes only those', async function () {
  var db = makeFakeDb({ 'settings/inbox_d1': { items: {}, ign: ['keep'] } });
  var inbox = { d1: { items: {}, ign: ['keep'] } };
  var added = await ignorePendingMany(db, queue, 'd1', inbox, ['keep', 'x', 'y', 'x']);
  assert.deepEqual(added, ['x', 'y']);
  assert.deepEqual(db.__dump()['settings/inbox_d1'].ign, ['keep', 'x', 'y']);
  var again = await ignorePendingMany(db, queue, 'd1', { d1: db.__dump()['settings/inbox_d1'] }, ['x']);
  assert.deepEqual(again, []);
  await unignorePending(db, queue, 'd1', { d1: db.__dump()['settings/inbox_d1'] }, added);
  assert.deepEqual(db.__dump()['settings/inbox_d1'].ign, ['keep']);
});

test('ignored items leave pendingItems; recorded (sid) ones are untouched', function () {
  var items = { a: { id: 'a', ts: 1, k: 'in', a: 5 }, b: { id: 'b', ts: 2, k: 'in', a: 6 }, c: { id: 'c', ts: 3, k: 'in', a: 7 } };
  var C = { W: {} };
  var inbox = { d1: { items: items, ign: ['a'] } };
  var live = [{ sid: 'b' }];
  var list = pendingItems([], inbox, live, C);
  assert.deepEqual(list.map(function (i) { return i.id; }), ['c']);
});

test('dayRel', function () {
  assert.equal(dayRel(NOW, NOW), 'today');
  assert.equal(dayRel(dayStart(NOW) - 3600e3, NOW), 'yesterday');
  assert.equal(dayRel(NOW - 5 * DAY, NOW), 'other');
});
