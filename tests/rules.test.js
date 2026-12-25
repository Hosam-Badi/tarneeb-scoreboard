'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../js/rules.js');

function round(bids, tricks, extra = {}) {
  const r = R.createRound(2, 0);
  R.IDS.forEach((id) => {
    r.bids[id] = bids[id];
    r.tricks[id] = tricks[id];
  });
  return Object.assign(r, { completed: true }, extra);
}
const skull = (...ids) => ({ penalties: Object.fromEntries(R.IDS.map((id) => [id, ids.includes(id)])) });
/** جولة تضيف 14 للاعب الأول. */
const plus14 = () => round([7, 2, 2, 2], [7, 2, 2, 2]);

test('النقاط الأساسية', () => {
  assert.equal(R.baseScore(0, 0), 5);
  assert.equal(R.baseScore(0, 1), -5);
  assert.equal(R.baseScore(4, 4), 4);
  assert.equal(R.baseScore(4, 6), 4);
  assert.equal(R.baseScore(4, 3), -4);
  assert.equal(R.baseScore(7, 7), 14);
  assert.equal(R.baseScore(8, 8), 16);
  assert.equal(R.baseScore(8, 7), -16);
  assert.equal(R.baseScore(7, 6), -14);
  assert.equal(R.baseScore(7, 9), 14);
  assert.equal(R.baseScore(5, 4), -5);
});

test('الجولة الأولى بدون طلبات: كل أكلة بنقطة', () => {
  const first = R.createRound(1, 0);
  assert.equal(first.noBids, true);
  assert.equal(R.createRound(2, 1).noBids, false);
  Object.assign(first.tricks, { 0: 7, 1: 3, 2: 2, 3: 1 });
  first.penalties[2] = true;
  first.heartTransfer = { winnerId: 1, targetId: 3 };
  assert.deepEqual(R.checkRound(first, [0, 0, 0, 0]), { ok: true, reason: null });
  first.completed = true;
  assert.deepEqual(R.computeMatch([first]).totals, [7, 8, 0, 0]);
  first.tricks[0] = 6;
  assert.equal(R.needsSaveConfirm(first), true);
  const saved = R.hydrate({ players: [{}, {}, {}, {}], rounds: [JSON.parse(JSON.stringify(first))] });
  assert.equal(saved.rounds[0].completed, true);
  assert.equal(saved.rounds[0].noBids, true);
});

test('جولة أولى قديمة لُعبت بطلبات تبقى كما هي', () => {
  const bids = { 0: 2, 1: 4, 2: 0, 3: 7 };
  const old = (completed) => R.hydrate({ players: [{}, {}, {}, {}], rounds: [{ completed, bids, tricks: bids }] }).rounds[0];
  assert.equal(old(true).noBids, false);
  assert.equal(old(true).bids[3], 7);
  assert.equal(old(false).noBids, true);
});

test('الطلب 1 و6 ممنوعان دائمًا', () => {
  for (const total of [0, 17, 22, 27]) {
    assert.equal(R.isBidAllowed(1, total), false);
    assert.equal(R.isBidAllowed(6, total), false);
  }
});

test('الحد الأدنى الإجباري للطلب', () => {
  const expected = { 0: 0, 16: 0, 17: 3, 21: 3, 22: 4, 26: 4, 27: 5, 33: 5 };
  for (const [total, min] of Object.entries(expected)) assert.equal(R.minBid(Number(total)), min);
  assert.equal(R.isBidAllowed(0, 16), true);
  assert.equal(R.isBidAllowed(0, 17), false);
  assert.equal(R.isBidAllowed(3, 22), false);
  assert.equal(R.isBidAllowed(5, 27), true);
});

test('العقوبة والقلب يُجمعان على النقاط الأساسية', () => {
  const r = round([8, 0, 2, 3], [8, 0, 2, 3], { ...skull(0), heartTransfer: { winnerId: 0, targetId: 1 } });
  assert.deepEqual(R.IDS.map((id) => R.roundDelta(r, id)), [16, 0, 2, 3]);
});

test('المجموع لا ينزل تحت الصفر بعد كل جولة', () => {
  const m = R.computeMatch([
    round([2, 0, 0, 7], [2, 0, 1, 10], skull(0)),
    round([2, 2, 2, 2], [2, 2, 2, 7]),
  ]);
  assert.deepEqual(m.after[0], [0, 5, 0, 14]);
  assert.deepEqual(m.totals, [2, 7, 2, 16]);
});

test('هدف القلب ومجموعه صفر يبقى صفرًا ويأخذ الآخر +5', () => {
  const m = R.computeMatch([round([2, 2, 2, 2], [4, 3, 3, 3], { heartTransfer: { winnerId: 0, targetId: 1 } })]);
  assert.deepEqual(m.totals, [7, 0, 2, 2]);
});

test('المباراة تنتهي عند 31 ولا تُحسب الجولات بعدها', () => {
  const m = R.computeMatch([plus14(), plus14(), plus14(), plus14()]);
  assert.equal(m.after[1][0], 28);
  assert.equal(m.winnerId, 0);
  assert.equal(m.counted, 3);
  assert.deepEqual(m.totals, [42, 6, 6, 6]);
});

test('الأعلى يفوز إذا وصل أكثر من لاعب إلى 31', () => {
  const both = round([8, 5, 0, 0], [8, 5, 0, 0]);
  const m = R.computeMatch([both, both, both, both, both, both, both]);
  assert.equal(m.winnerId, 0);
});

test('التعادل على القمة يعني جولة إضافية', () => {
  const same = () => round([5, 5, 2, 0], [5, 5, 2, 1]);
  const rounds = Array.from({ length: 7 }, same);
  const tied = R.computeMatch(rounds);
  assert.deepEqual(tied.totals.slice(0, 2), [35, 35]);
  assert.equal(tied.tie, true);
  assert.equal(tied.finished, false);
  const done = R.computeMatch([...rounds, round([5, 5, 2, 2], [6, 4, 2, 1])]);
  assert.equal(done.winnerId, 0);
  assert.equal(done.tie, false);
});

test('الملك واحد فقط، ولا ملك عند التعادل', () => {
  assert.deepEqual(R.kingStatus([16, 10, 0, 0]), { kingId: null, tied: [] });
  assert.deepEqual(R.kingStatus([16, 16, 0, 0]), { kingId: null, tied: [] });
  assert.deepEqual(R.kingStatus([17, 10, 0, 0]), { kingId: 0, tied: [] });
  assert.deepEqual(R.kingStatus([19, 22, 18, 0]), { kingId: 1, tied: [] });
  assert.deepEqual(R.kingStatus([22, 22, 18, 0]), { kingId: null, tied: [0, 1] });
});

test('شروط حفظ الجولة', () => {
  const zero = [0, 0, 0, 0];
  const check = (b, t, totals = zero) => R.checkRound(round(b, t), totals);
  assert.deepEqual(check([2, 4, 2, 5], [2, 4, 2, 5]), { ok: true, reason: null });
  assert.deepEqual(check([2, 4, 2, 5], [2, 4, 2, 4]), { ok: true, reason: 'under' });
  assert.deepEqual(check([0, 4, 2, 5], [0, 4, 2, 5]), { ok: true, reason: 'under' });
  assert.deepEqual(check([0, 4, 2, 5], [3, 4, 2, 5]), { ok: true, reason: 'over' });
  assert.deepEqual(check([null, 4, 2, 5], [2, 4, 2, 5]), { ok: false, reason: 'bids' });
  assert.deepEqual(check([2, 4, 2, 5], [2, 4, 2, 5], [17, 0, 0, 0]), { ok: false, reason: 'bids' });
});

test('التأكيد قبل حفظ مجموع زائد دائمًا، أو ناقص بدون طلب 0', () => {
  assert.equal(R.needsSaveConfirm(round([2, 4, 2, 5], [2, 4, 2, 5])), false);
  assert.equal(R.needsSaveConfirm(round([2, 4, 2, 5], [2, 4, 2, 1])), true);
  assert.equal(R.needsSaveConfirm(round([2, 4, 2, 5], [4, 4, 2, 5])), true);
  assert.equal(R.needsSaveConfirm(round([0, 4, 2, 5], [0, 4, 2, 1])), false);
  assert.equal(R.needsSaveConfirm(round([0, 4, 2, 5], [3, 4, 2, 5])), true);
  assert.equal(R.needsSaveConfirm(round([0, 4, 2, 5], [0, 0, 0, 0])), true);
});

test('طلب لُعب فعلًا يبقى مقبولًا مع تحذير إذا ارتفع الحد', () => {
  const r = round([2, 4, 2, 5], [2, 4, 2, 5]);
  r.playedBids = { ...r.bids };
  assert.equal(R.isBelowMinimum(r, 0, [17, 0, 0, 0]), true);
  assert.equal(R.checkRound(r, [17, 0, 0, 0]).ok, true);
});

test('البيانات القديمة أو الناقصة لا تعطل التطبيق', () => {
  assert.equal(R.hydrate(null), null);
  assert.equal(R.hydrate({ players: [] }), null);
  const s = R.hydrate({
    players: [{ name: 'أ' }, { name: 'ب' }, { name: 'ج' }, {}],
    rounds: [{ dealerId: 2, completed: true, bids: { 0: 2, 1: 4, 2: 0, 3: 7 }, tricks: { 0: 2, 1: 4, 2: 0, 3: 7 } }, { bids: { 0: 6 } }],
  });
  assert.equal(s.players[3].name, 'اللاعب 4');
  assert.equal(s.rounds[0].heartTransfer, null);
  assert.equal(s.rounds[0].penalties[0], false);
  assert.equal(s.rounds[1].bids[0], null);
  assert.equal(s.rounds[1].dealerId, 3);
});

test('تغيير الموزّع يبقى بعد إعادة الفتح ويستمر الترتيب بعده', () => {
  const players = [{}, {}, {}, {}];
  const rounds = [{ dealerId: 0 }, { dealerId: 3 }, {}, { dealerId: 9 }];
  assert.deepEqual(R.hydrate({ players, rounds }).rounds.map((r) => r.dealerId), [0, 3, 0, 1]);
});
