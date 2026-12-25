(function () {
  'use strict';

  const R = window.Rules;
  const { IDS } = R;
  const LOGO = '<img src="img/logo-on-red.svg" alt="" width="32" height="39">';
  const STORAGE_KEY = 'tarneeb-scoreboard';
  const EDIT_KEY = `${STORAGE_KEY}-edit`;
  const LOG_KEY = `${STORAGE_KEY}-log`;
  const Log = window.MatchLog;

  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const roundModal = $('modalRound');
  const standingsModal = $('modalStandings');
  const heartModal = $('modalHeartTransfer');
  const dealerModal = $('modalDealer');
  const namesModal = $('modalNames');
  const shareModal = $('modalShare');
  const logModal = $('modalLog');
  const confirmModal = $('modalConfirm');
  const toastEl = $('toast');

  /** آخر نص قرأته هذه الصفحة أو كتبته في التخزين. إذا اختلف فقد غيّرته نافذة أخرى. */
  let stored = null;
  let state = load();
  /** الجولة المفتوحة في النافذة: { index, view: 'bids'|'tricks', draft, dirty, touched } */
  let sheet = null;
  let lastNames = null;
  /** شاشة البداية تظهر عند فتح الرابط، ولا تتكرر عند تحديث الصفحة نفسها. */
  let entered = readEntered();

  /* ---------- الحفظ ---------- */

  function load() {
    try {
      stored = localStorage.getItem(STORAGE_KEY);
      const loaded = R.hydrate(JSON.parse(stored));
      if (loaded && !R.computeMatch(loaded.rounds).finished) ensureOpenRound(loaded.rounds);
      if (loaded && !loaded.id) loaded.id = newId();
      return loaded;
    } catch {
      return null;
    }
  }

  function save() {
    try {
      if (state && !R.computeMatch(state.rounds).finished) state.unlisted = false;
      const text = state ? JSON.stringify({ ...state, currentRound: openIndex() + 1 }) : null;
      if (text) localStorage.setItem(STORAGE_KEY, text);
      else localStorage.removeItem(STORAGE_KEY);
      stored = text;
      recordMatch();
    } catch {
      toast('تعذر حفظ المباراة في هذا المتصفح. لا تغلق الصفحة.');
    }
  }

  function newId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function readLog() {
    try {
      return Log.parse(localStorage.getItem(LOG_KEY));
    } catch {
      return [];
    }
  }

  /**
   * يطابق السجل مع المباراة الحالية بعد كل حفظ: المباراة المنتهية تُضاف أو تتحدّث،
   * وإذا عادت مفتوحة بعد تراجع أو تعديل تُرفع من السجل حتى تنتهي من جديد.
   */
  function recordMatch() {
    if (!state) return;
    const match = R.computeMatch(state.rounds);
    const list = readLog();
    if (!match.finished) {
      if (list.some((entry) => entry.id === state.id)) writeLog(Log.remove(list, state.id));
      return;
    }
    if (state.unlisted) return;
    writeLog(Log.put(list, {
      id: state.id,
      endedAt: new Date().toISOString(),
      rounds: match.counted,
      winner: match.winnerId,
      players: IDS.map((id) => ({ name: state.players[id].name, total: match.totals[id] })),
    }));
  }

  function writeLog(list) {
    localStorage.setItem(LOG_KEY, JSON.stringify(list));
  }

  /** إذا تغيرت المباراة في نافذة أخرى تُعرض أحدث نسخة، حتى لا تكتب النسخة القديمة فوقها. */
  function sync() {
    let current;
    try {
      current = localStorage.getItem(STORAGE_KEY);
    } catch {
      return false;
    }
    if (current === stored) return false;
    state = load();
    sheet = null;
    keepEdit();
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
    render();
    if (entered) toast('تغيّرت المباراة في نافذة أخرى، وهذه أحدث نسخة منها.');
    return true;
  }

  /** يحفظ تعديل الجولة السابقة مؤقتًا حتى لا يضيع إذا تحدّثت الصفحة قبل حفظه. */
  function keepEdit() {
    try {
      if (sheet && sheet.editing && sheet.dirty) {
        const { index, view, draft } = sheet;
        sessionStorage.setItem(EDIT_KEY, JSON.stringify({ index, view, draft, base: stored }));
      } else {
        sessionStorage.removeItem(EDIT_KEY);
      }
    } catch { /* يبقى التعديل في الصفحة المفتوحة فقط */ }
  }

  function restoreEdit() {
    try {
      const edit = JSON.parse(sessionStorage.getItem(EDIT_KEY));
      if (!edit || edit.base !== stored || !state.rounds[edit.index].completed) return;
      const rounds = state.rounds.map((round, i) => (i === edit.index ? edit.draft : round));
      const { [edit.index]: draft } = R.hydrate({ players: state.players, rounds }).rounds;
      openRound(edit.index, edit.view);
      sheet.draft = draft;
      changed();
    } catch { /* لا يوجد تعديل صالح */ }
  }

  function readEntered() {
    try {
      return sessionStorage.getItem(`${STORAGE_KEY}-entered`) === '1';
    } catch {
      return false;
    }
  }

  function enter() {
    entered = true;
    try {
      sessionStorage.setItem(`${STORAGE_KEY}-entered`, '1');
    } catch { /* تظهر شاشة البداية مرة أخرى فقط */ }
    render();
    window.scrollTo(0, 0);
  }

  /* ---------- مساعدات ---------- */

  const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  /** الاسم في مكان قد يُقص فيه: يُقص من نهايته في العربية والإنجليزية. */
  const plainName = (id) => esc(state.players[id].name);
  const name = (id) => `<bdi>${esc(state.players[id].name)}</bdi>`;
  const signed = (n) => `<bdi dir="ltr">${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}</bdi>`;
  const tone = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : '');

  const ico = (id) => `<svg class="i" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const minus5 = '<bdi dir="ltr">−5</bdi>';

  /** أول حرف من الاسم (بعد «ال»)، أو رقم اللاعب إذا لم يُكتب اسمه. */
  function initial(id) {
    const { name: full } = state.players[id];
    return /^اللاعب \d$/.test(full) ? id + 1 : [...full.replace(/^ال(?=\S{2})/, '')][0];
  }

  /** دائرة بلون ثابت لكل لاعب. */
  function avatar(id, text) {
    return `<span class="avatar p${id}" aria-hidden="true">${esc(text || initial(id))}</span>`;
  }

  function points(n) {
    if (n === 1) return 'نقطة واحدة';
    if (n === 2) return 'نقطتان';
    return `${n} ${n >= 3 && n <= 10 ? 'نقاط' : 'نقطة'}`;
  }

  function tricksText(n) {
    if (n === 1) return 'أكلة واحدة';
    if (n === 2) return 'أكلتين';
    return `${n} ${n <= 10 ? 'أكلات' : 'أكلة'}`;
  }

  function roundsText(n) {
    if (n === 1) return 'جولة واحدة';
    if (n === 2) return 'جولتين';
    return `${n} ${n <= 10 ? 'جولات' : 'جولة'}`;
  }

  function ranking(totals) {
    return [...IDS]
      .sort((a, b) => totals[b] - totals[a] || a - b)
      .map((id) => ({ id, total: totals[id], rank: 1 + IDS.filter((other) => totals[other] > totals[id]).length }));
  }

  /** أول جولة غير محفوظة. */
  function openIndex() {
    const i = state.rounds.findIndex((r) => !r.completed);
    return i === -1 ? state.rounds.length : i;
  }

  function lastReachable(match) {
    return match.finished ? match.counted - 1 : openIndex();
  }

  function ensureOpenRound(rounds) {
    if (rounds.every((r) => r.completed)) {
      const last = rounds[rounds.length - 1];
      rounds.push(R.createRound(rounds.length + 1, (last.dealerId + 1) % 4));
    }
  }

  let toastTimer;
  function toast(message) {
    const el = toastEl;
    el.textContent = message;
    // يجب أن تظهر الرسالة فوق أي نافذة مفتوحة.
    if (el.showPopover) {
      if (el.matches(':popover-open')) el.hidePopover();
      el.showPopover();
    } else {
      // هواتف قديمة: توضع الرسالة داخل آخر نافذة مفتوحة.
      const dialogs = document.querySelectorAll('dialog[open]');
      (dialogs[dialogs.length - 1] || document.body).append(el);
    }
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
      if (el.hidePopover && el.matches(':popover-open')) el.hidePopover();
    }, 2600);
  }

  /** يعيد الرسم مع إبقاء التركيز ومكان التمرير. */
  function paint(container, html) {
    const active = container.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const scroller = container.querySelector('.sheet-body');
    const top = scroller ? scroller.scrollTop : 0;
    container.innerHTML = html;
    const next = container.querySelector('.sheet-body');
    if (next) next.scrollTop = top;
    if (active) {
      const el = container.querySelector(`[data-key="${active}"]`);
      if (el) el.focus({ preventScroll: true });
    }
  }

  /* ---------- الصفحة الرئيسية ---------- */

  function render() {
    document.body.classList.toggle('splash', !entered);
    if (!entered) {
      app.innerHTML = splashPage();
      return;
    }
    if (!state) {
      app.innerHTML = setupPage();
      return;
    }
    const match = R.computeMatch(state.rounds);
    app.innerHTML = `
      <header class="top">
        <h1>${LOGO}سجل الطرنيب</h1>
        <div class="top-actions">
          <button class="quiet" data-act="names">الأسماء</button>
          <button class="quiet" data-act="new-game">مباراة جديدة</button>
        </div>
      </header>
      ${resultBanner(match, true)}
      ${standings(match)}
      ${history(match)}
      ${logLink()}
      ${rulesHint()}
      ${playBar(match)}`;
  }

  function splashPage() {
    const playing = state && R.computeMatch(state.rounds).counted > 0 && !R.computeMatch(state.rounds).finished;
    return `
      <h1><img class="word" src="img/word-on-red.svg" alt="طرنيب" width="336" height="129"></h1>
      <button class="primary" data-act="enter">${playing ? 'أكمل المباراة' : 'ابدأ'}</button>`;
  }

  function setupPage() {
    return `
      <header class="top"><h1>${LOGO}سجل الطرنيب</h1></header>
      <form class="setup" data-form="setup" novalidate>
        <h2>من يلعب؟</h2>
        <p>اكتب الأسماء بترتيب الجلوس، واختر من يوزّع أولًا.</p>
        ${nameFields(lastNames || ['', '', '', ''], true)}
        <p class="error" role="alert"></p>
        <button class="primary" type="submit">ابدأ المباراة</button>
      </form>
      ${logLink()}
      ${rulesHint()}`;
  }

  function nameFields(names, withDealer) {
    return `<div class="name-fields">${IDS.map((id) => `
      <div class="name-field">
        ${avatar(id, id + 1)}
        <input type="text" name="name${id}" value="${esc(names[id])}" placeholder="اللاعب ${id + 1}"
          aria-label="اسم اللاعب ${id + 1}" maxlength="20" autocomplete="off" enterkeyhint="${id < 3 ? 'next' : 'done'}">
        ${withDealer ? `<label class="dealer-pick"><input type="radio" name="dealer" value="${id}" ${id === 0 ? 'checked' : ''}><span>يوزّع</span></label>` : ''}
      </div>`).join('')}</div>`;
  }

  function resultBanner(match, onMain) {
    const top = Math.max(...match.totals);
    if (match.finished) {
      return `<section class="banner win" role="status">
        <img src="img/logo.svg" alt="" width="52" height="64">
        <div><h2>فاز ${name(match.winnerId)}</h2><p>${points(top)} بعد ${roundsText(match.counted)}</p></div>
        ${onMain ? '<button class="banner-button" data-act="standings">مشاركة</button>' : ''}</section>`;
    }
    if (match.tie) {
      return `<section class="banner" role="status"><h2>تعادل عند ${top}</h2><p>العبوا جولة إضافية حتى يتقدم لاعب واحد.</p></section>`;
    }
    return '';
  }

  /** سهم يبيّن من صعد أو نزل في الترتيب بعد آخر جولة. */
  function movement(id, rank, previous) {
    const old = previous.find((p) => p.id === id).rank;
    if (old === rank) return '';
    return old > rank
      ? `<span class="move up">${ico('up')}<span class="sr">صعد</span></span>`
      : `<span class="move down">${ico('down')}<span class="sr">نزل</span></span>`;
  }

  /** lastRound: إذا أُعطيت، تظهر نقاط هذه الجولة بجانب المجموع. */
  function standings(match, lastRound) {
    const previous = lastRound && match.counted > 1 ? ranking(match.before[match.counted - 1]) : null;
    const { kingId, tied } = R.kingStatus(match.totals);
    const rows = ranking(match.totals).map(({ id, total, rank }) => {
      const king = id === kingId;
      return `<li class="lane p${id} ${king ? 'is-king' : ''}" data-player="${id}">
        <div class="lane-head">
          <span class="rank" aria-label="المركز ${rank}">${rank}</span>
          ${avatar(id)}
          <span class="lane-name" dir="auto">${plainName(id)}</span>
          ${previous ? movement(id, rank, previous) : ''}
          ${king ? '<span class="king">' + ico('crown') + '<span>الملك</span></span>' : ''}
          ${tied.includes(id) ? '<span class="king tied" title="تعادل على أعلى مجموع، لا يوجد ملك">' + ico('tie') + '<span>تعادل</span></span>' : ''}
          ${lastRound ? `<span class="lane-delta ${tone(R.roundDelta(lastRound, id))}" aria-label="نقاط الجولة">${signed(R.roundDelta(lastRound, id))}</span>` : ''}
          <strong class="lane-total" aria-label="${points(total)}">${total}</strong>
        </div>
        <div class="track" aria-hidden="true"><span class="fill" style="inline-size:${Math.min(100, (total / R.WIN_AT) * 100)}%"></span></div>
      </li>`;
    }).join('');
    return `<section class="standings" aria-label="الترتيب">
      <ol>${rows}</ol>
      <div class="scale" aria-hidden="true"><span style="--at:17">17</span><span style="--at:22">22</span><span style="--at:27">27</span><span style="--at:31">31</span></div>
    </section>`;
  }

  /** الزر الرئيسي ثابت أسفل الشاشة، قريب من الإبهام. */
  function playBar(match) {
    if (match.finished) {
      return '<div class="play-bar"><button class="primary" data-act="new-game">مباراة جديدة</button></div>';
    }
    const index = openIndex();
    const round = state.rounds[index];
    const started = round.noBids ? R.trickTotal(round) > 0 : IDS.some((id) => round.bids[id] !== null);
    return `<div class="play-bar">
      <button class="primary" data-act="open-round" data-index="${index}">
        <span>${started ? 'أكمل' : 'سجّل'} الجولة ${round.roundNumber}</span>
        <small>الموزّع: ${name(round.dealerId)}</small>
      </button></div>`;
  }

  function marks(round, id) {
    let out = '';
    if (round.penalties[id]) out += `<span class="mark-skull" title="عقوبة">${ico('skull')}<span class="sr">عقوبة</span></span>`;
    if (round.heartTransfer && round.heartTransfer.winnerId === id) out += `<span class="mark-heart" title="مكافأة القلب">${ico('heart')}<span class="sr">مكافأة القلب</span></span>`;
    if (round.heartTransfer && round.heartTransfer.targetId === id) out += `<span class="hit">${ico('heart')}${minus5}</span>`;
    return out;
  }

  function history(match) {
    const saved = state.rounds.filter((r) => r.completed);
    if (!saved.length) {
      return '<section class="history empty"><h2>الجولات</h2><p>ستظهر هنا نتيجة كل جولة بعد حفظها.</p></section>';
    }
    const rows = saved.map((round, i) => {
      const counted = i < match.counted;
      const cells = IDS.map((id) => {
        const delta = R.roundDelta(round, id);
        const low = counted && R.isBelowMinimum(round, id, match.before[i]);
        return `<td><span class="delta ${tone(delta)}">${signed(delta)}</span>
          <span class="played">${round.noBids ? '' : `<span>طلب ${round.bids[id]}</span> `}<span>أخذ ${round.tricks[id]}</span></span>
          ${counted ? `<span class="running"><span class="sr">المجموع </span>${match.after[i][id]}</span>` : ''}
          <span class="marks">${marks(round, id)}${low ? `<span class="low-bid" title="الطلب أقل من الحد الإجباري">${ico('warn')}<span class="sr">الطلب أقل من الحد الإجباري</span></span>` : ''}</span></td>`;
      }).join('');
      const label = counted
        ? `<button data-act="open-round" data-index="${i}" aria-label="تعديل الجولة ${i + 1}">${i + 1}</button>`
        : `<span>${i + 1}</span>`;
      return `<tr class="${counted ? '' : 'uncounted'}" ${counted ? `data-act="open-round" data-index="${i}"` : ''}><th scope="row">${label}</th>${cells}</tr>`;
    }).reverse().join('');
    const extra = saved.length > match.counted
      ? '<p class="note">الجولات الباهتة محفوظة، لكنها لا تُحسب لأن المباراة انتهت قبلها.</p>' : '';
    return `<section class="history">
      <div class="history-head"><h2>الجولات</h2><button class="quiet" data-act="undo">تراجع عن آخر جولة</button></div>
      <p>الرقم الأخير هو المجموع. اضغط على جولة لتعديلها.</p>
      <table>
        <thead><tr><th scope="col"><span class="sr">الجولة</span></th>${IDS.map((id) => `<th scope="col">${avatar(id)}<span class="col-name" dir="auto">${plainName(id)}</span></th>`).join('')}</tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><th scope="row">Σ<span class="sr"> المجموع</span></th>${match.totals.map((t) => `<td>${t}</td>`).join('')}</tr></tfoot>
      </table>${extra}
    </section>`;
  }

  function logLink() {
    const count = readLog().length;
    return `<button class="log-link" data-act="log"><span>سجل المباريات</span>${count ? `<b>${count}</b>` : ''}${ico('left')}</button>`;
  }

  function rulesHint() {
    return `<details class="rules"><summary>ملخص القواعد</summary><ul>
      <li>الجولة الأولى بدون طلبات: كل أكلة بنقطة.</li>
      <li>طلب 0: ${signed(5)} إذا لم يأخذ أي أكلة، و${signed(-5)} إذا أخذ.</li>
      <li>طلب 2 إلى 5: يكسب طلبه أو يخسره.</li>
      <li>طلب 7 أو أكثر: يكسب ضعف طلبه أو يخسر ضعفه.</li>
      <li>طلب 1 وطلب 6 ممنوعان.</li>
      <li>أقل طلب إجباري: 3 من 17 نقطة، و4 من 22، و5 من 27.</li>
      <li>العقوبة ${ico('skull')} تخصم 5. والقلب ${ico('heart')} يعطي 5 للاعب ويخصمها من لاعب آخر، مرة واحدة في الجولة.</li>
      <li>الملك ${ico('crown')} هو صاحب أعلى مجموع من 17 نقطة. إذا تعادل لاعبان على القمة فلا يوجد ملك، وتظهر علامة التعادل ${ico('tie')} بجانب اسميهما.</li>
      <li>المجموع لا ينزل تحت الصفر.</li>
      <li>تنتهي المباراة عندما يصل لاعب إلى 31. إذا وصل أكثر من لاعب في الجولة نفسها يفوز صاحب المجموع الأعلى، وإذا تعادلوا على القمة تُلعب جولة إضافية.</li>
    </ul></details>`;
  }

  /* ---------- نافذة الجولة ---------- */

  function openRound(index, view) {
    const round = state.rounds[index];
    const editing = round.completed;
    sheet = {
      index,
      editing,
      // الجولة المحفوظة تُعدّل على نسخة، ولا تتغير النقاط إلا بعد الحفظ.
      draft: editing ? { ...structuredClone(round), playedBids: { ...round.bids } } : round,
      dirty: false,
      // من سُجّلت أكلاته، حتى لو كانت 0. يحتاجها زر «الباقي».
      touched: new Set(IDS.filter((id) => round.tricks[id] > 0)),
      view: view || (editing || R.bidsReady(round, R.computeMatch(state.rounds).before[index]) ? 'tricks' : 'bids'),
    };
    keepEdit();
    renderSheet();
    if (!roundModal.open) roundModal.showModal();
    const body = roundModal.querySelector('.sheet-body');
    if (body) body.scrollTop = 0;
  }

  function renderSheet() {
    const match = R.computeMatch(state.rounds);
    const { index, draft, view, editing } = sheet;
    const totals = match.before[index];
    const isBids = view === 'bids';
    const last = lastReachable(match);
    paint(roundModal, `
      <header class="sheet-head">
        <h2 id="roundTitle">الجولة ${draft.roundNumber}: ${isBids ? 'الطلبات' : 'الأكلات والنقاط'}</h2>
        <button class="show-standings" data-act="standings" data-key="standings">الترتيب</button>
        <button class="icon" data-act="close-round" data-key="close" aria-label="إغلاق">${ico('close')}</button>
      </header>
      <nav class="round-nav" aria-label="التنقل بين الجولات">
        <button class="icon" data-act="go" data-step="-1" data-key="prev" aria-label="الجولة السابقة" ${index === 0 ? 'disabled' : ''}>${ico('right')}</button>
        ${editing
          ? `<span>الموزّع: <b>${name(draft.dealerId)}</b></span>`
          : `<button class="dealer" data-act="dealer" data-key="dealer" aria-label="الموزّع: ${plainName(draft.dealerId)}، اضغط لتغييره">الموزّع: <b>${name(draft.dealerId)}</b>${ico('down-line')}</button>`}
        <button class="icon" data-act="go" data-step="1" data-key="next" aria-label="الجولة التالية" ${index >= last ? 'disabled' : ''}>${ico('left')}</button>
      </nav>
      <div class="sheet-body">${draft.noBids ? '<p class="opening">الجولة الأولى بدون طلبات. سجّل أكلات كل لاعب، وكل أكلة بنقطة.</p>' : ''}${IDS.map((id) => (isBids ? bidRow(id, draft, totals) : trickRow(id, draft, totals))).join('')}</div>
      <footer class="sheet-foot">${isBids ? bidsFooter(draft, totals) : tricksFooter(draft, totals, editing)}</footer>`);
  }

  function bidRow(id, round, totals) {
    const min = R.minBid(totals[id]);
    const bid = round.bids[id];
    const low = R.isBelowMinimum(round, id, totals);
    const total = `<span class="bid-total" aria-label="المجموع: ${points(totals[id])}"><b>${totals[id]}</b> ${points(totals[id]).includes(' ') && totals[id] > 2 ? points(totals[id]).split(' ')[1] : 'نقطة'}</span>`;
    const warning = low ? `<p class="warn">${ico('warn')} الطلب ${bid} أقل من الحد الإجباري ${min}.</p>` : '';
    // بعد اختيار الطلب تنطوي الخانة إلى سطر واحد، والضغط عليها يفتحها للتغيير.
    if (bid !== null && sheet.openBid !== id && !(low && !sheet.editing)) {
      return `<section class="player done">
        <button class="bid-row" data-act="open-bid" data-id="${id}" data-key="row-${id}" aria-expanded="false">
          ${avatar(id)}<span class="bid-name" dir="auto">${plainName(id)}</span>
          <span class="bid-chip">الطلب ${bid}</span>${total}${ico('down-line')}<span class="sr">اضغط لتغيير الطلب</span>
        </button>${warning}
      </section>`;
    }
    return `<section class="player">
      <div class="player-head">
        ${avatar(id)}
        <h3 dir="auto">${plainName(id)}</h3>
        ${min ? `<span class="must">أقل طلب ${min}</span>` : ''}
        ${total}
      </div>
      <div class="bids" role="group" aria-label="طلب ${esc(state.players[id].name)}">
        ${R.ALLOWED_BIDS.map((n) => `<button data-act="bid" data-id="${id}" data-n="${n}" data-key="bid-${id}-${n}"
          aria-pressed="${bid === n}" ${R.isBidAllowed(n, totals[id]) ? '' : 'disabled'}>${n}</button>`).join('')}
      </div>
      ${warning}
    </section>`;
  }

  function bidsFooter(round, totals) {
    const ready = R.bidsReady(round, totals);
    const missing = IDS.filter((id) => round.bids[id] === null).map((id) => name(id));
    const status = ready ? 'كل الطلبات مسجّلة'
      : missing.length ? `بقي طلب: ${missing.join('، ')}` : 'صحّح الطلب الأقل من الحد الإجباري';
    return `<p class="status ${ready ? 'good' : ''}"><span>${status}</span></p>
      <button class="primary" data-act="to-tricks" data-key="main" ${ready ? '' : 'disabled'}>إدخال الأكلات</button>`;
  }

  function trickRow(id, round, totals) {
    const bid = round.bids[id];
    const tricks = round.tricks[id];
    const delta = R.roundDelta(round, id);
    const heart = round.heartTransfer;
    const winner = !!heart && heart.winnerId === id;
    const target = !!heart && heart.targetId === id;
    const plain = esc(state.players[id].name);
    const picking = sheet.picker === id;
    return `<section class="player">
      <div class="player-head">
        ${avatar(id)}
        <h3 dir="auto">${plainName(id)}</h3>
        <button class="mod skull" data-act="skull" data-id="${id}" data-key="skull-${id}" aria-pressed="${round.penalties[id]}" aria-label="عقوبة −5 على ${plain}">${ico('skull')}</button>
        <button class="mod heart" data-act="heart" data-id="${id}" data-key="heart-${id}" aria-pressed="${winner}" aria-label="مكافأة القلب +5 لـ ${plain}">${ico('heart')}</button>
        <output class="points ${tone(delta)}" aria-label="نقاط الجولة">${delta === null ? '؟' : signed(delta)}</output>
      </div>
      <div class="player-tricks">
        <div class="pills">
          <span class="pill">${bid === null ? 'بدون طلب' : `الطلب ${bid}`}${R.isBelowMinimum(round, id, totals) ? ` ${ico('warn')}` : ''}</span>
          ${target ? `<span class="pill hit">${ico('heart')}${minus5}</span>` : ''}
        </div>
        <div class="stepper" role="group" aria-label="أكلات ${plain}">
          <button data-act="trick" data-id="${id}" data-step="-1" data-key="dec-${id}" aria-label="أنقص" ${tricks === 0 ? 'disabled' : ''}>−</button>
          <button class="count" data-act="pick" data-id="${id}" data-key="count-${id}" aria-expanded="${picking}" aria-label="${tricks} أكلة، اضغط للاختيار">${tricks}</button>
          <button data-act="trick" data-id="${id}" data-step="1" data-key="inc-${id}" aria-label="زد" ${tricks === 13 ? 'disabled' : ''}>+</button>
          ${round.noBids ? '' : `<button class="fill-bid" data-act="fill" data-id="${id}" data-key="fill-${id}" aria-label="الأكلات تساوي الطلب" ${bid === null ? 'disabled' : ''}>${ico('check')}</button>`}
        </div>
      </div>
      ${picking ? `<div class="picker" role="group" aria-label="اختر عدد أكلات ${plain}">
        ${Array.from({ length: R.TRICKS_PER_ROUND + 1 }, (_, n) => `<button data-act="set-tricks" data-id="${id}" data-n="${n}" data-key="pick-${id}-${n}" aria-pressed="${n === tricks}">${n}</button>`).join('')}
      </div>` : ''}
    </section>`;
  }

  /** آخر لاعب لم تُسجّل أكلاته، وعدد الأكلات الباقية له. */
  function remainder(round) {
    const waiting = IDS.filter((id) => !sheet.touched.has(id));
    const left = R.TRICKS_PER_ROUND - R.trickTotal(round);
    return waiting.length === 1 && left > 0 ? { id: waiting[0], left } : null;
  }

  function tricksFooter(round, totals, editing) {
    const total = R.trickTotal(round);
    const check = R.checkRound(round, totals);
    const gap = Math.abs(R.TRICKS_PER_ROUND - total);
    const why = {
      bids: 'أكمل الطلبات أولًا',
      over: `أكثر بـ ${gap}`,
      under: `أقل بـ ${gap}`,
    }[check.reason];
    const rest = remainder(round);
    return `<div class="foot-status"><p class="status ${total === 13 ? 'good' : check.ok ? '' : 'bad'}">
        ${ico(total === 13 ? 'check' : 'warn')}<span>مجموع الأكلات: <b><bdi dir="ltr">${total} / 13</bdi></b></span>${why && !rest ? `<span>${why}</span>` : ''}</p>
        ${rest ? `<button class="rest" data-act="rest" data-id="${rest.id}" data-n="${rest.left}" data-key="rest">الباقي ${rest.left} لـ <bdi>${plainName(rest.id)}</bdi></button>` : ''}</div>
      <div class="foot-buttons">
        ${round.noBids ? '' : '<button class="secondary" data-act="to-bids" data-key="bids">تعديل الطلبات</button>'}
        <button class="primary" data-act="save-round" data-key="main" ${check.ok ? '' : 'disabled'}>${editing ? 'حفظ التعديل' : 'حفظ وعرض الترتيب'}</button>
      </div>`;
  }

  function changed() {
    sheet.dirty = true;
    sheet.picker = null;
    if (!sheet.editing) save();
    keepEdit();
    renderSheet();
  }

  /** ينفذ next مباشرة، أو بعد التأكيد إذا كان في الجولة المحفوظة تعديل لم يُحفظ. */
  function leaveSheet(next) {
    if (!sheet || !sheet.editing || !sheet.dirty) return next();
    ask({
      title: 'لم تحفظ التعديل',
      body: `إذا خرجت الآن تبقى الجولة ${sheet.draft.roundNumber} كما كانت.`,
      yes: 'اخرج بدون حفظ',
      no: 'ارجع للتعديل',
      onYes: next,
    });
  }

  function closeSheet() {
    leaveSheet(() => {
      sheet = null;
      keepEdit();
      roundModal.close();
      render();
    });
  }

  function requestSave() {
    const { index, draft } = sheet;
    if (!R.checkRound(draft, R.computeMatch(state.rounds).before[index]).ok) return;
    if (!R.needsSaveConfirm(draft)) {
      commitRound();
      return;
    }
    const gap = R.trickTotal(draft) - R.TRICKS_PER_ROUND;
    ask({
      title: R.trickTotal(draft) === 0 ? 'لم تُسجّل أي أكلة' : gap < 0 ? 'مجموع الأكلات ناقص' : 'مجموع الأكلات زائد',
      body: `${R.trickTotal(draft) === 0
        ? `يجب أن يكون مجموع الأكلات ${R.TRICKS_PER_ROUND}. هل نسيت إدخالها؟`
        : `سجّلت ${tricksText(R.trickTotal(draft))}، ويجب أن يكون المجموع ${R.TRICKS_PER_ROUND}. ${gap < 0 ? 'ينقص' : 'يزيد'} ${tricksText(Math.abs(gap))}.`}
        <span class="tally">${IDS.map((id) => `<span>${name(id)} <b>${draft.tricks[id]}</b></span>`).join('')}</span>`,
      yes: 'إكمال الحفظ',
      no: 'رجوع',
      onYes: commitRound,
    });
  }

  function commitRound() {
    const { index, draft, editing } = sheet;
    const { playedBids, ...round } = draft;
    state.rounds[index] = { ...round, completed: true };

    const match = R.computeMatch(state.rounds);
    if (!match.finished) ensureOpenRound(state.rounds);
    save();
    render();

    sheet = null;
    keepEdit();
    roundModal.close();
    window.scrollTo(0, 0);
    if (editing && !match.finished) toast(`حُفظ تعديل الجولة ${index + 1}`);
    else showStandings(!editing);
  }

  /* ---------- صفحة الترتيب ---------- */

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  /** يحرك اللاعبين من ترتيبهم قبل الجولة إلى ترتيبهم بعدها. */
  function animateStandings(match) {
    if (calm.matches) return;
    if (match.finished) {
      strawberryRain();
      return;
    }
    const before = match.before[match.counted - 1];
    const old = ranking(before).map((p) => p.id);
    const lanes = [...standingsModal.querySelectorAll('.lane')];
    const spots = lanes.map((lane) => ({ x: lane.offsetLeft, y: lane.offsetTop }));
    const timing = { duration: 700, delay: 250, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' };
    lanes.forEach((lane, i) => {
      const id = Number(lane.dataset.player);
      const from = spots[old.indexOf(id)];
      const x = from.x - spots[i].x;
      const y = from.y - spots[i].y;
      if (x || y) lane.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], timing);
      const fill = lane.querySelector('.fill');
      fill.animate([{ inlineSize: `${Math.min(100, (before[id] / R.WIN_AT) * 100)}%` }, { inlineSize: fill.style.inlineSize }], timing);
    });
  }

  function strawberryRain() {
    const rain = document.createElement('div');
    rain.className = 'rain';
    rain.innerHTML = Array.from({ length: 14 }, (_, i) =>
      `<img src="img/logo-on-red.svg" alt="" style="--x:${(i * 37) % 100}%;--d:${(i * 53) % 90}0ms;--s:${18 + ((i * 7) % 5) * 5}px">`).join('');
    standingsModal.append(rain);
    setTimeout(() => rain.remove(), 4000);
  }

  function winPage(match) {
    const last = state.rounds[match.counted - 1];
    const rows = ranking(match.totals).map(({ id, total, rank }) => {
      const delta = R.roundDelta(last, id);
      return `<li class="${id === match.winnerId ? 'first' : ''}">
        <span class="rank" aria-label="المركز ${rank}">${rank}</span>${avatar(id)}
        <span class="lane-name" dir="auto">${plainName(id)}</span>
        <span class="lane-delta ${tone(delta)}" aria-label="نقاط الجولة">${signed(delta)}</span>
        <strong aria-label="${points(total)}">${total}</strong></li>`;
    }).join('');
    return `
      <header class="sheet-head"><button class="icon" data-act="dismiss" aria-label="إغلاق">${ico('close')}</button></header>
      <div class="sheet-body">
        <div class="hero"><img src="img/logo-on-red.svg" alt="" width="112" height="138">
          <h2 id="standingsTitle">فاز ${name(match.winnerId)}</h2>
          <p>${winSummary(match)}</p></div>
        <ol class="final">${rows}</ol>
      </div>
      <footer class="sheet-foot">
        <button class="primary" data-act="share-image" autofocus>مشاركة صورة النتيجة</button>
        <div class="foot-buttons"><button class="secondary" data-act="share">نسخ كنص</button><button class="secondary" data-act="dismiss">كل الجولات</button></div>
      </footer>`;
  }

  function winSummary(match) {
    return `${points(match.totals[match.winnerId])} بعد ${roundsText(match.counted)}`;
  }

  function showStandings(animate) {
    const match = R.computeMatch(state.rounds);
    const { counted } = match;
    const won = match.finished && !sheet;
    standingsModal.classList.toggle('win', won);
    if (won) {
      standingsModal.innerHTML = winPage(match);
      standingsModal.showModal();
      prepareImage(match);
      if (animate === true) animateStandings(match);
      return;
    }
    const next = openIndex();
    const button = sheet
      ? '<button class="primary" data-act="dismiss" autofocus>ارجع إلى الجولة</button>'
      : `<button class="primary" data-act="next-round" data-index="${next}" autofocus>ابدأ الجولة ${next + 1}</button>`;
    standingsModal.innerHTML = `
      <header class="sheet-head">
        <h2 id="standingsTitle">${counted ? `الترتيب بعد الجولة ${counted}` : 'الترتيب'}</h2>
        <button class="icon" data-act="dismiss" aria-label="إغلاق">${ico('close')}</button>
      </header>
      <div class="sheet-body">
        ${resultBanner(match)}
        ${counted ? '' : '<p>لم تُحفظ أي جولة بعد.</p>'}
        ${standings(match, counted ? state.rounds[counted - 1] : null)}
      </div>
      <footer class="sheet-foot">${button}</footer>`;
    standingsModal.showModal();
    if (animate === true) animateStandings(match);
  }

  function undo() {
    const { counted } = R.computeMatch(state.rounds);
    if (!counted) return;
    const index = counted - 1;
    // الجولات اللاحقة تبقى بياناتها، وتحتاج حفظًا من جديد.
    state.rounds.slice(index).forEach((round) => {
      if (round.completed) round.playedBids = { ...round.bids };
      round.completed = false;
    });
    save();
    render();
    openRound(index, 'tricks');
    toast(`أُعيد فتح الجولة ${index + 1}`);
  }

  /* ---------- سجل المباريات ---------- */

  function matchesText(n) {
    if (n === 1) return 'مباراة واحدة';
    if (n === 2) return 'مباراتين';
    return `${n} ${n <= 10 ? 'مباريات' : 'مباراة'}`;
  }

  const dayText = (iso) => new Intl.DateTimeFormat('ar-LY-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));

  function renderLog() {
    const list = readLog();
    const scroller = logModal.querySelector('.sheet-body');
    const top = scroller ? scroller.scrollTop : 0;
    const wins = Log.tally(list).map((player) => `
      <li><span class="lane-name" dir="auto">${esc(player.name)}</span>
        <small>من ${matchesText(player.matches)}</small>
        <strong aria-label="${player.wins} فوز">${player.wins}</strong></li>`).join('');
    const past = list.map((entry) => `
      <li class="past">
        <div class="past-head">
          <div><h3>فاز <bdi>${esc(entry.players[entry.winner].name)}</bdi></h3>
            <p>${dayText(entry.endedAt)}، بعد ${roundsText(entry.rounds)}</p></div>
          <button class="icon" data-act="delete-match" data-id="${esc(entry.id)}" aria-label="حذف مباراة ${dayText(entry.endedAt)}">${ico('trash')}</button>
        </div>
        <ul>${entry.players.map((player, i) => `<li class="${i === entry.winner ? 'first' : ''}"><span dir="auto">${esc(player.name)}</span><b>${player.total}</b></li>`).join('')}</ul>
      </li>`).join('');
    logModal.innerHTML = `
      <header class="sheet-head"><h2 id="logTitle">سجل المباريات</h2>
        <button class="icon" data-act="dismiss" aria-label="إغلاق">${ico('close')}</button></header>
      <div class="sheet-body">${list.length ? `
        <section><h3 class="log-title">مرات الفوز</h3><ol class="final wins">${wins}</ol></section>
        <section><h3 class="log-title">المباريات</h3><ol class="past-list">${past}</ol></section>` : `
        <p>لا توجد مباريات بعد. ستُحفظ هنا نتيجة كل مباراة عند انتهائها.</p>`}
      </div>`;
    logModal.querySelector('.sheet-body').scrollTop = top;
  }

  function showLog() {
    logModal.innerHTML = '';
    renderLog();
    logModal.showModal();
  }

  function deleteMatch(id) {
    const entry = readLog().find((item) => item.id === id);
    if (!entry) return;
    ask({
      title: 'هل تريد حذف هذه المباراة من السجل؟',
      body: `فاز <bdi>${esc(entry.players[entry.winner].name)}</bdi>، ${dayText(entry.endedAt)}. ستُحذف أيضًا من مرات الفوز، ولا يمكن استرجاعها.`,
      yes: 'احذف المباراة',
      no: 'إلغاء',
      onYes: () => {
        try {
          writeLog(Log.remove(readLog(), id));
        } catch { /* لا يوجد تخزين، فلا يوجد ما يُحذف */ }
        // المباراة المعروضة الآن لا تعود إلى السجل عند حفظ أي تغيير فيها.
        if (state && state.id === id) {
          state.unlisted = true;
          save();
        }
        renderLog();
        render();
      },
    });
  }

  /* ---------- مشاركة النتيجة ---------- */

  /** تُرسم الصورة عند فتح شاشة الفوز، لأن آيفون يسمح بالمشاركة بعد الضغط مباشرة فقط. */
  let resultImage = null;
  function prepareImage(match) {
    const ready = { file: null };
    ready.promise = window.ResultImage.create({
      winner: state.players[match.winnerId].name,
      summary: winSummary(match),
      date: dayText((readLog().find((entry) => entry.id === state.id) || { endedAt: new Date() }).endedAt),
      rows: ranking(match.totals).map(({ id, total, rank }) => ({
        player: id, rank, total, name: state.players[id].name, letter: String(initial(id)), isWinner: id === match.winnerId,
      })),
    }).then((blob) => {
      ready.file = new File([blob], 'tarneeb-result.png', { type: 'image/png' });
      return ready.file;
    });
    ready.promise.catch(() => {});
    resultImage = ready;
  }

  async function shareImage() {
    const image = resultImage;
    let file;
    try {
      file = image.file || await image.promise;
    } catch {
      toast('تعذر تجهيز الصورة في هذا المتصفح. جرّب «نسخ كنص».');
      return;
    }
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
    showImage(file);
  }

  /** للأجهزة التي لا تدعم المشاركة المباشرة: تظهر الصورة لحفظها. */
  function showImage(file) {
    const url = URL.createObjectURL(file);
    shareModal.innerHTML = `
      <header class="sheet-head"><h2 id="shareTitle">صورة النتيجة</h2>
        <button class="icon" data-act="dismiss" aria-label="إغلاق">${ico('close')}</button></header>
      <img class="result-image" src="${url}" alt="صورة نتيجة المباراة">
      <p>اضغط مطولًا على الصورة لحفظها أو مشاركتها.</p>
      <a class="primary" href="${url}" download="tarneeb-result.png">تنزيل الصورة</a>`;
    shareModal.addEventListener('close', () => URL.revokeObjectURL(url), { once: true });
    shareModal.showModal();
  }

  function resultText(match) {
    // علامة الاتجاه في بداية كل سطر تبقي الترتيب صحيحًا مع الأسماء اللاتينية.
    const player = (id) => `\u2068${state.players[id].name}\u2069`;
    return [
      `🏆 *فاز ${player(match.winnerId)} بمباراة الطرنيب*`,
      `بعد ${roundsText(match.counted)}`,
      '',
      ...ranking(match.totals).map(({ id, total, rank }) =>
        `${rank}. ${player(id)}: ${points(total)}${id === match.winnerId ? ' 👑' : ''}`),
    ].map((line) => (line ? `\u200F${line}` : line)).join('\n');
  }

  async function shareResult() {
    const match = R.computeMatch(state.rounds);
    if (!match.finished) return;
    const text = resultText(match);
    try {
      await navigator.clipboard.writeText(text);
      toast('نُسخت النتيجة. الصقها في واتساب.');
    } catch {
      // إذا منع المتصفح النسخ يظهر النص محددًا لينسخه المستخدم.
      shareModal.innerHTML = `
        <header class="sheet-head"><h2 id="shareTitle">انسخ النتيجة</h2>
          <button class="icon" data-act="dismiss" aria-label="إغلاق">${ico('close')}</button></header>
        <p>منع المتصفح النسخ التلقائي. اضغط مطولًا على النص وانسخه.</p>
        <textarea readonly rows="7" aria-label="نص النتيجة">${esc(text)}</textarea>`;
      shareModal.showModal();
      shareModal.querySelector('textarea').select();
    }
  }

  /* ---------- القلب ---------- */

  function toggleHeart(id) {
    const heart = sheet.draft.heartTransfer;
    if (heart && heart.winnerId === id) {
      sheet.draft.heartTransfer = null;
      changed();
      return;
    }
    heartModal.innerHTML = `
      <header class="sheet-head"><h2 id="heartTitle">مكافأة القلب (${signed(5)}) لـ ${name(id)}</h2>
        <button class="icon" data-act="dismiss" aria-label="إغلاق">${ico('close')}</button></header>
      <p>اختر اللاعب الذي يأخذ ${signed(-5)} في هذه الجولة:</p>
      <div class="choices">${IDS.filter((other) => other !== id).map((other) => `
        <button data-act="heart-target" data-winner="${id}" data-id="${other}">${avatar(other)}${name(other)}<span class="cost">${signed(-5)}</span></button>`).join('')}</div>
      <button class="secondary" data-act="dismiss">إلغاء</button>`;
    heartModal.showModal();
  }

  /* ---------- الموزّع ---------- */

  function chooseDealer() {
    const { draft } = sheet;
    dealerModal.innerHTML = `
      <header class="sheet-head"><h2 id="dealerTitle">من يوزّع الجولة ${draft.roundNumber}؟</h2>
        <button class="icon" data-act="dismiss" aria-label="إغلاق">${ico('close')}</button></header>
      <p>يستمر التوزيع بالترتيب بعده في الجولات التالية.</p>
      <div class="choices">${IDS.map((id) => `
        <button data-act="set-dealer" data-id="${id}" aria-pressed="${id === draft.dealerId}">${avatar(id)}${name(id)}${id === draft.dealerId ? ico('check') : ''}</button>`).join('')}</div>`;
    dealerModal.showModal();
  }

  /** يغيّر موزّع الجولة الحالية وما بعدها، ولا يمس الجولات المحفوظة. */
  function setDealer(id) {
    state.rounds.slice(sheet.index).forEach((round, i) => {
      round.dealerId = (id + i) % 4;
    });
    dealerModal.close();
    changed();
  }

  /* ---------- التأكيد والأسماء ---------- */

  let onConfirm = null;
  function ask({ title, body, yes, no, onYes }) {
    onConfirm = onYes;
    confirmModal.innerHTML = `
      <h2 id="confirmTitle">${title}</h2><p>${body}</p>
      <div class="foot-buttons">
        <button class="secondary" data-act="dismiss" autofocus>${no}</button>
        <button class="danger" data-act="confirm-yes">${yes}</button>
      </div>`;
    confirmModal.showModal();
  }

  function newGame() {
    const { finished } = R.computeMatch(state.rounds);
    const listed = readLog().some((entry) => entry.id === state.id);
    ask({
      title: 'هل تريد بدء مباراة جديدة؟',
      body: finished && listed ? 'نتيجة هذه المباراة محفوظة في سجل المباريات.' : 'ستُحذف نقاط المباراة الحالية.',
      yes: 'ابدأ مباراة جديدة',
      no: 'إلغاء',
      onYes: () => {
        lastNames = state.players.map((p) => p.name);
        state = null;
        save();
        render();
        window.scrollTo(0, 0);
      },
    });
  }

  function editNames() {
    namesModal.innerHTML = `
      <form data-form="names" novalidate>
        <header class="sheet-head"><h2 id="namesTitle">أسماء اللاعبين</h2>
          <button class="icon" type="button" data-act="dismiss" aria-label="إغلاق">${ico('close')}</button></header>
        ${nameFields(state.players.map((p) => p.name), false)}
        <p class="error" role="alert"></p>
        <button class="primary" type="submit">حفظ الأسماء</button>
      </form>`;
    namesModal.showModal();
  }

  function readNames(form) {
    const names = IDS.map((id) => form.elements[`name${id}`].value.trim() || `اللاعب ${id + 1}`);
    if (new Set(names).size < 4) {
      form.querySelector('.error').textContent = 'يوجد اسم مكرر. اكتب اسمًا مختلفًا لكل لاعب.';
      return null;
    }
    return names;
  }

  /* ---------- الأحداث ---------- */

  const actions = {
    enter,
    names: editNames,
    'new-game': newGame,
    undo,
    'open-round': (d) => openRound(Number(d.index)),
    'close-round': closeSheet,
    go: (d) => {
      const target = sheet.index + Number(d.step);
      leaveSheet(() => openRound(target));
    },
    bid: (d) => {
      sheet.draft.bids[d.id] = Number(d.n);
      sheet.openBid = null;
      changed();
    },
    'open-bid': (d) => {
      sheet.openBid = Number(d.id);
      renderSheet();
      const picked = roundModal.querySelector(`.bids [data-id="${d.id}"][aria-pressed="true"]`);
      picked.closest('.player').scrollIntoView({ block: 'nearest' });
      picked.focus({ preventScroll: true });
    },
    dealer: chooseDealer,
    'set-dealer': (d) => setDealer(Number(d.id)),
    'to-tricks': () => showView('tricks'),
    'to-bids': () => showView('bids'),
    trick: (d) => {
      const next = sheet.draft.tricks[d.id] + Number(d.step);
      setTricks(d.id, Math.max(0, Math.min(13, next)));
    },
    pick: (d) => {
      const id = Number(d.id);
      sheet.picker = sheet.picker === id ? null : id;
      renderSheet();
      const picker = roundModal.querySelector('.picker');
      if (picker) picker.scrollIntoView({ block: 'nearest' });
    },
    'set-tricks': (d) => {
      setTricks(d.id, Number(d.n));
      roundModal.querySelector(`[data-key="count-${d.id}"]`).focus({ preventScroll: true });
    },
    fill: (d) => {
      setTricks(d.id, sheet.draft.bids[d.id]);
    },
    rest: (d) => {
      setTricks(d.id, Number(d.n));
    },
    skull: (d) => {
      sheet.draft.penalties[d.id] = !sheet.draft.penalties[d.id];
      changed();
    },
    heart: (d) => toggleHeart(Number(d.id)),
    'heart-target': (d) => {
      sheet.draft.heartTransfer = { winnerId: Number(d.winner), targetId: Number(d.id) };
      heartModal.close();
      changed();
    },
    'save-round': requestSave,
    standings: showStandings,
    log: showLog,
    'delete-match': (d) => deleteMatch(d.id),
    share: shareResult,
    'share-image': shareImage,
    'next-round': (d) => {
      standingsModal.close();
      openRound(Number(d.index));
    },
    dismiss: (d, el) => el.closest('dialog').close(),
    'confirm-yes': () => {
      const run = onConfirm;
      confirmModal.close();
      if (run) run();
    },
  };

  function setTricks(id, count) {
    sheet.draft.tricks[id] = count;
    sheet.touched.add(Number(id));
    changed();
  }

  function showView(view) {
    sheet.view = view;
    sheet.picker = null;
    sheet.openBid = null;
    keepEdit();
    renderSheet();
    roundModal.querySelector('.sheet-body').scrollTop = 0;
  }

  /**
   * بعد الانتقال إلى شاشة أخرى تُهمل الضغطة السريعة الثانية في المكان نفسه،
   * حتى لا تضغط على زر ظهر للتو تحت الإصبع.
   */
  const SCREEN_ACTIONS = new Set(['enter', 'bid', 'open-round', 'next-round', 'undo', 'to-tricks', 'to-bids', 'save-round',
    'confirm-yes', 'standings', 'dismiss', 'close-round', 'log']);
  let lastTap = { x: 0, y: 0 };
  let switched = { x: 0, y: 0, time: -Infinity };

  function screenChanged() {
    switched = { ...lastTap, time: performance.now() };
  }

  function isRepeatTap(event) {
    return event.detail > 0 && performance.now() - switched.time < 400
      && Math.hypot(event.clientX - switched.x, event.clientY - switched.y) < 48;
  }

  document.addEventListener('click', (event) => {
    if (isRepeatTap(event)) {
      event.preventDefault();
      return;
    }
    lastTap = { x: event.clientX, y: event.clientY };
    if (event.target.closest('button, dialog') && sync()) {
      event.preventDefault();
      return;
    }
    // الضغط خارج النافذة يغلقها.
    if (event.target instanceof HTMLDialogElement) {
      const box = event.target.getBoundingClientRect();
      const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
      if (!inside) {
        if (event.target === roundModal) closeSheet();
        else event.target.close();
      }
      return;
    }
    const el = event.target.closest('[data-act]');
    if (!el || el.disabled) return;
    actions[el.dataset.act](el.dataset, el);
    if (SCREEN_ACTIONS.has(el.dataset.act)) screenChanged();
  });

  roundModal.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (sheet && Number.isInteger(sheet.picker)) {
      sheet.picker = null;
      renderSheet();
    } else closeSheet();
  });

  // زر «التالي» في لوحة المفاتيح ينتقل إلى الاسم التالي، ولا يبدأ المباراة.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || !event.target.matches('.name-field input[type="text"]')) return;
    event.preventDefault();
    const fields = [...event.target.form.querySelectorAll('input[type="text"]')];
    const next = fields[fields.indexOf(event.target) + 1];
    if (next) next.focus();
    else event.target.blur();
  });

  window.addEventListener('storage', sync);
  window.addEventListener('pageshow', sync);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sync();
  });

  document.addEventListener('submit', (event) => {
    event.preventDefault();
    if (sync()) return;
    const form = event.target;
    const names = readNames(form);
    if (!names) return;
    if (form.dataset.form === 'names') {
      names.forEach((value, id) => { state.players[id].name = value; });
      namesModal.close();
    } else {
      state = {
        id: newId(),
        players: names.map((value, id) => ({ id, name: value })),
        rounds: [R.createRound(1, Number(form.elements.dealer.value))],
      };
    }
    save();
    render();
    screenChanged();
  });

  // مباراة بدأت قبل إضافة السجل: يُحفظ رقمها الجديد، وإذا كانت منتهية تُسجّل.
  if (state && !stored.includes(`"id":"${state.id}"`)) save();
  render();
  if (entered && state) restoreEdit();

  // يحفظ ملفات التطبيق في الهاتف ليفتح بدون إنترنت.
  try {
    if (navigator.serviceWorker) navigator.serviceWorker.register('sw.js').catch(() => {});
  } catch { /* المتصفح لا يسمح، والتطبيق يعمل عاديًا مع الإنترنت */ }
})();
