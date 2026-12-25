/* قواعد الحساب فقط، بدون أي تعامل مع الواجهة. تعمل في المتصفح وفي Node (للاختبارات). */
(function (root) {
  'use strict';

  const IDS = [0, 1, 2, 3];
  const ALLOWED_BIDS = [0, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13];
  const TRICKS_PER_ROUND = 13;
  const KING_AT = 17;
  const WIN_AT = 31;

  /** أقل طلب مسموح حسب مجموع اللاعب في بداية الجولة. */
  function minBid(total) {
    if (total >= 27) return 5;
    if (total >= 22) return 4;
    if (total >= 17) return 3;
    return 0;
  }

  function isBidAllowed(bid, total) {
    return ALLOWED_BIDS.includes(bid) && bid >= minBid(total);
  }

  function baseScore(bid, tricks) {
    if (bid === 0) return tricks === 0 ? 5 : -5;
    const value = bid >= 7 ? bid * 2 : bid;
    return tricks >= bid ? value : -value;
  }

  /** نقاط اللاعب في الجولة، أو null إذا لم يطلب بعد. */
  function roundDelta(round, id) {
    const bid = round.bids[id];
    if (bid === null && !round.noBids) return null;
    let score = round.noBids ? round.tricks[id] : baseScore(bid, round.tricks[id]);
    if (round.penalties[id]) score -= 5;
    if (round.heartTransfer) {
      if (round.heartTransfer.winnerId === id) score += 5;
      if (round.heartTransfer.targetId === id) score -= 5;
    }
    return score;
  }

  /**
   * الملك لاعب واحد فقط: صاحب أعلى مجموع إذا وصل إلى 17 أو أكثر.
   * إذا تعادل أكثر من لاعب على هذا المجموع فلا يوجد ملك، وتظهر أرقامهم في tied.
   */
  function kingStatus(totals) {
    const top = Math.max(...totals);
    if (top < KING_AT) return { kingId: null, tied: [] };
    const leaders = IDS.filter((id) => totals[id] === top);
    return leaders.length === 1 ? { kingId: leaders[0], tied: [] } : { kingId: null, tied: leaders };
  }

  function trickTotal(round) {
    return IDS.reduce((sum, id) => sum + round.tricks[id], 0);
  }

  /** الجولة الأولى بدون طلبات (noBids): كل أكلة بنقطة. */
  function createRound(roundNumber, dealerId) {
    return {
      roundNumber,
      dealerId,
      completed: false,
      noBids: roundNumber === 1,
      bids: { 0: null, 1: null, 2: null, 3: null },
      tricks: { 0: 0, 1: 0, 2: 0, 3: 0 },
      penalties: { 0: false, 1: false, 2: false, 3: false },
      heartTransfer: null,
    };
  }

  /**
   * يحسب المباراة من الجولة الأولى بالترتيب.
   * before[i]: المجاميع قبل الجولة i، و after[i]: المجاميع بعدها.
   * counted: عدد الجولات المحسوبة. أي جولة محفوظة بعد نهاية المباراة لا تُحسب.
   */
  function computeMatch(rounds) {
    let totals = [0, 0, 0, 0];
    const before = [totals];
    const after = [];
    let winnerId = null;
    let tie = false;

    for (const round of rounds) {
      if (!round.completed) break;
      const start = totals;
      totals = IDS.map((id) => Math.max(0, start[id] + (roundDelta(round, id) || 0)));
      after.push(totals);
      before.push(totals);

      const top = Math.max(...totals);
      const leaders = IDS.filter((id) => totals[id] === top);
      tie = top >= WIN_AT && leaders.length > 1;
      if (top >= WIN_AT && leaders.length === 1) {
        winnerId = leaders[0];
        break;
      }
    }
    return { before, after, totals, counted: after.length, winnerId, tie, finished: winnerId !== null };
  }

  /** الطلب الذي لُعب فعلًا يبقى مقبولًا حتى لو صار أقل من الحد بعد تعديل جولة سابقة. */
  function wasPlayed(round, id) {
    return !!round.playedBids && round.playedBids[id] === round.bids[id];
  }

  function isBelowMinimum(round, id, totals) {
    return round.bids[id] !== null && round.bids[id] < minBid(totals[id]);
  }

  function bidsReady(round, totals) {
    return round.noBids || IDS.every((id) =>
      round.bids[id] !== null && (isBidAllowed(round.bids[id], totals[id]) || wasPlayed(round, id)));
  }

  /** يكفي أن تكتمل الطلبات. مجموع الأكلات المختلف عن 13 تنبيه فقط ولا يمنع الحفظ.
   *  يرجع { ok, reason } حيث reason: bids | over | under | null */
  function checkRound(round, totals) {
    if (!bidsReady(round, totals)) return { ok: false, reason: 'bids' };
    const total = trickTotal(round);
    if (total > TRICKS_PER_ROUND) return { ok: true, reason: 'over' };
    if (total < TRICKS_PER_ROUND) return { ok: true, reason: 'under' };
    return { ok: true, reason: null };
  }

  /** يُطلب التأكيد إذا لم تُسجّل أي أكلة، أو زاد المجموع عن 13، أو نقص عنها ولم يطلب أي لاعب 0. */
  function needsSaveConfirm(round) {
    const total = trickTotal(round);
    if (total === 0 || total > TRICKS_PER_ROUND) return true;
    return total < TRICKS_PER_ROUND && !IDS.some((id) => round.bids[id] === 0);
  }

  /** يصلح البيانات القديمة أو الناقصة. يرجع null إذا كانت غير صالحة. */
  function hydrate(raw) {
    if (!raw || !Array.isArray(raw.players) || raw.players.length !== 4 || !Array.isArray(raw.rounds)) return null;
    const int = (v, max, fallback) => (Number.isInteger(v) && v >= 0 && v <= max ? v : fallback);
    const players = IDS.map((id) => {
      const name = raw.players[id] && raw.players[id].name;
      return { id, name: typeof name === 'string' && name.trim() ? name.trim() : `اللاعب ${id + 1}` };
    });
    const firstDealer = int(raw.rounds[0] && raw.rounds[0].dealerId, 3, 0);
    let open = false;
    let nextDealer = firstDealer;
    const rounds = raw.rounds.map((source, index) => {
      const r = source || {};
      // الموزّع قد يتغير يدويًا في أي جولة، ثم يستمر الترتيب بعده.
      const round = createRound(index + 1, int(r.dealerId, 3, nextDealer));
      nextDealer = (round.dealerId + 1) % 4;
      // جولة أولى لُعبت بطلبات قبل هذه القاعدة تبقى كما هي.
      if (index === 0) round.noBids = r.noBids === true || (r.completed !== true && !r.playedBids);
      for (const id of IDS) {
        const bid = !round.noBids && r.bids ? r.bids[id] : null;
        round.bids[id] = ALLOWED_BIDS.includes(bid) ? bid : null;
        round.tricks[id] = int(r.tricks && r.tricks[id], 13, 0);
        round.penalties[id] = !!(r.penalties && r.penalties[id] === true);
      }
      const h = r.heartTransfer;
      if (h && IDS.includes(h.winnerId) && IDS.includes(h.targetId) && h.winnerId !== h.targetId) {
        round.heartTransfer = { winnerId: h.winnerId, targetId: h.targetId };
      }
      if (r.playedBids) round.playedBids = { ...r.playedBids };
      round.completed = !open && r.completed === true && (round.noBids || IDS.every((id) => round.bids[id] !== null));
      if (!round.completed) open = true;
      return round;
    });
    if (!rounds.length) rounds.push(createRound(1, firstDealer));
    return {
      // رقم المباراة يربطها بسجل المباريات.
      id: typeof raw.id === 'string' && raw.id ? raw.id : null,
      unlisted: raw.unlisted === true,
      players,
      rounds,
    };
  }

  const api = {
    IDS, ALLOWED_BIDS, TRICKS_PER_ROUND, KING_AT, WIN_AT,
    minBid, isBidAllowed, baseScore, roundDelta, kingStatus, trickTotal, createRound,
    computeMatch, isBelowMinimum, bidsReady, checkRound, needsSaveConfirm, hydrate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Rules = api;
})(typeof window !== 'undefined' ? window : globalThis);
