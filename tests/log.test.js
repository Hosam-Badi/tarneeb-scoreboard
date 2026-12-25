'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Log = require('../js/log.js');

const match = (id, day, winner, names = ['حسام', 'أحمد', 'شيباني', 'فرجاني']) => ({
  id,
  endedAt: `2026-12-${String(day).padStart(2, '0')}T20:00:00.000Z`,
  rounds: 9,
  winner,
  players: names.map((name, i) => ({ name, total: i === winner ? 33 : 10 })),
});

test('الأحدث أولًا، والبيانات التالفة تُهمل', () => {
  const good = [match('a', 1, 0), match('b', 5, 1)];
  const bad = [null, {}, { ...match('c', 2, 0), winner: 7 }, { ...match('d', 2, 0), endedAt: 'x' }, { ...match('e', 2, 0), players: [] }];
  assert.deepEqual(Log.parse(JSON.stringify([...good, ...bad])).map((m) => m.id), ['b', 'a']);
  assert.deepEqual(Log.parse('تالف'), []);
  assert.deepEqual(Log.parse(null), []);
  assert.deepEqual(Log.parse('{"a":1}'), []);
});

test('تحديث مباراة مسجّلة لا يكررها ولا يغيّر تاريخها', () => {
  const list = Log.put(Log.put([], match('a', 1, 0)), match('b', 2, 1));
  const updated = Log.put(list, match('a', 9, 2));
  assert.equal(updated.length, 2);
  const a = updated.find((m) => m.id === 'a');
  assert.equal(a.winner, 2);
  assert.equal(a.endedAt, '2026-12-01T20:00:00.000Z');
  assert.deepEqual(Log.remove(updated, 'a').map((m) => m.id), ['b']);
});

test('عدد مرات الفوز يجمع الاسم نفسه حتى لو اختلفت كتابة الهمزة أو مكان الجلوس', () => {
  const list = [
    match('c', 3, 0, ['أحمد', 'حسام', 'شيباني', 'فرجاني']),
    match('b', 2, 1, ['حسام', 'احمد ', 'شيباني', 'فرجاني']),
    match('a', 1, 0, ['حسام', 'أحمد', 'شيباني', 'سالم']),
  ];
  assert.deepEqual(Log.tally(list), [
    { name: 'أحمد', wins: 2, matches: 3 },
    { name: 'حسام', wins: 1, matches: 3 },
    { name: 'سالم', wins: 0, matches: 1 },
    { name: 'فرجاني', wins: 0, matches: 2 },
    { name: 'شيباني', wins: 0, matches: 3 },
  ]);
});

test('السجل لا يكبر بلا حد', () => {
  let list = [];
  for (let i = 0; i < Log.LIMIT + 5; i += 1) list = Log.put(list, { ...match(`m${i}`, 1, 0) });
  assert.equal(list.length, Log.LIMIT);
  assert.equal(list[0].id, `m${Log.LIMIT + 4}`);
});
