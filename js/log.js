/* سجل المباريات المنتهية: بيانات فقط، بدون أي تعامل مع الواجهة أو التخزين. */
(function (root) {
  'use strict';

  const LIMIT = 300;

  const isCount = (n) => Number.isInteger(n) && n >= 0;

  function isValid(entry) {
    return !!entry && typeof entry.id === 'string' && entry.id !== ''
      && !Number.isNaN(Date.parse(entry.endedAt))
      && isCount(entry.rounds)
      && Array.isArray(entry.players) && entry.players.length === 4
      && entry.players.every((p) => p && typeof p.name === 'string' && isCount(p.total))
      && [0, 1, 2, 3].includes(entry.winner);
  }

  /** يقرأ السجل من نص، ويتجاهل أي مباراة بياناتها تالفة. الأحدث أولًا. */
  function parse(text) {
    let list;
    try {
      list = JSON.parse(text);
    } catch {
      return [];
    }
    if (!Array.isArray(list)) return [];
    return list.filter(isValid).sort((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt));
  }

  /** يضيف المباراة، أو يحدّثها إذا كانت مسجّلة مع إبقاء تاريخها الأول. */
  function put(list, entry) {
    const old = list.find((item) => item.id === entry.id);
    if (old) return list.map((item) => (item === old ? { ...entry, endedAt: old.endedAt } : item));
    return [entry, ...list].slice(0, LIMIT);
  }

  function remove(list, id) {
    return list.filter((item) => item.id !== id);
  }

  /** «أحمد» و«احمد» لاعب واحد: تُهمل الهمزات والتشكيل والمسافات الزائدة. */
  function nameKey(name) {
    return name
      .normalize('NFKC')
      .replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F\u2066-\u2069]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  /** عدد مرات فوز كل لاعب وعدد مبارياته، والأكثر فوزًا أولًا. يظهر الاسم كما كُتب آخر مرة. */
  function tally(list) {
    const players = new Map();
    list.forEach((entry) => {
      entry.players.forEach((player, i) => {
        const key = nameKey(player.name);
        if (!players.has(key)) players.set(key, { name: player.name, wins: 0, matches: 0 });
        const record = players.get(key);
        record.matches += 1;
        if (i === entry.winner) record.wins += 1;
      });
    });
    return [...players.values()].sort((a, b) => b.wins - a.wins || a.matches - b.matches || a.name.localeCompare(b.name, 'ar'));
  }

  const api = { LIMIT, parse, put, remove, nameKey, tally };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MatchLog = api;
})(typeof window !== 'undefined' ? window : globalThis);
