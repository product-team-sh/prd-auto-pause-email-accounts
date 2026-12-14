/* Auto-pause prototype: shared state, rules and the Demo control. No product styling lives here except the Demo control and the toast. */
(function () {
  var KEY = 'ap-proto-v1';
  var ACC = [
    { id: 'jordan', email: 'jordan@acme.io', name: 'Jordan Lee', score: 97, on: true },
    { id: 'ravi', email: 'ravi@acme.io', name: 'Ravi Kumar', score: 62, on: true },
    { id: 'priya', email: 'priya@acme.io', name: 'Priya Nair', score: 83, on: true },
    { id: 'tom', email: 'tom@acme.io', name: 'Tom Becker', score: 84, on: true },
    { id: 'ananya', email: 'ananya@tryacme.io', name: 'Ananya Rao', score: 71, on: true },
    { id: 'daniel', email: 'daniel@acmehq.com', name: 'Daniel Osei', score: null, on: true },
    { id: 'sofia', email: 'sofia@acmehq.com', name: 'Sofia Marin', score: 58, on: true },
    { id: 'marcus', email: 'marcus@acme.io', name: 'Marcus Hale', score: 91, on: false, st: 'you' },
    { id: 'elena', email: 'elena@acme.io', name: 'Elena Petrova', score: 96, on: true },
    { id: 'kofi', email: 'kofi@acmehq.com', name: 'Kofi Mensah', score: 94, on: true },
    { id: 'lucia', email: 'lucia@tryacme.io', name: 'Lucia Ferrari', score: 93, on: true },
    { id: 'noah', email: 'noah@tryacme.io', name: 'Noah Lindqvist', score: 95, on: true }
  ];
  /* prospects waiting, sequences, other accounts on the same domain, domain */
  var META = {
    ravi: { wait: 140, seqs: 3, sib: 2, dom: 'acme.io' },
    ananya: { wait: 96, seqs: 2, sib: 1, dom: 'tryacme.io' },
    sofia: { wait: 74, seqs: 1, sib: 2, dom: 'acmehq.com' },
    priya: { wait: 60, seqs: 1, sib: 2, dom: 'acme.io' }
  };
  /* prospects waiting inside the sender list of each sequence (approved copy: "46 prospects are waiting.") */
  var SEQWAIT = { 1: { ravi: 46, priya: 31, ananya: 18 }, 2: { ravi: 128 } };

  function fresh() {
    var s = { on: false, limit: 80, days: 3, mass: false, acc: {} };
    ACC.forEach(function (a) { s.acc[a.id] = { on: a.on, score: a.score, st: a.st || 'ok' }; });
    return s;
  }
  var S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  if (!S || !S.acc) S = fresh();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  function byId(id) { return ACC.filter(function (a) { return a.id === id; })[0]; }
  function isAuto(id) { var st = S.acc[id].st; return st === 'auto' || st === 'recov' || st === 'nulled'; }
  function autoList() { return ACC.filter(function (a) { return isAuto(a.id); }); }
  function belowList() {
    return ACC.filter(function (a) { var x = S.acc[a.id]; return x.on && x.score != null && x.score < S.limit && x.st !== 'forced'; });
  }
  function dd() { return '3 days'; } /* resume period is fixed at 3 days */
  function line(id) {
    var a = S.acc[id], L = S.limit;
    switch (a.st) {
      case 'auto': return 'Auto-paused at ' + a.score + '%. Resumes after ' + dd() + ' at ' + L + '% or above.';
      case 'recov': return 'Auto-paused. Resumes on 14 Dec if the score stays at ' + L + '% or above.';
      case 'resumed': return 'Auto-resumed on 9 Dec.';
      case 'forced': if (!S.on) return ''; return 'Turned on by you. Auto-pause skips it until the score reaches ' + L + '%.';
      case 'nulled': return "Auto-paused. No warm-up data now, so it won't resume on its own.";
      case 'you': return 'Paused by you.';
      case 'kept': return 'Paused while auto-pause was on.';
    }
    if (S.on && a.score == null && a.on) return 'No warm-up data, so auto-pause skips it.';
    return '';
  }
  function plural(n, one, many) { return n === 1 ? one : many; }

  var AP = {
    S: function () { return S; }, ACC: ACC, META: META, SEQWAIT: SEQWAIT, byId: byId, line: line, isAuto: isAuto,
    autoList: autoList, belowList: belowList, save: save, plural: plural,
    enableRule: function () {
      belowList().forEach(function (a) { var x = S.acc[a.id]; x.on = false; x.st = 'auto'; });
      S.on = true; S.mass = false; save();
    },
    disableRule: function (mode) {
      autoList().forEach(function (a) {
        var x = S.acc[a.id];
        if (mode === 'now') { x.on = true; x.st = 'ok'; }
        else { x.st = 'kept'; }
      });
      S.on = false; S.mass = false; save();
    },
    dd: dd,
    setSettings: function (limit, days) {
      limit = Math.round(Number(limit)); days = Math.round(Number(days));
      if (!(limit >= 1 && limit <= 99)) return null;
      var changed = limit !== S.limit;
      S.limit = limit; save();
      return changed;
    },
    setLimit: function (v) {
      v = Math.round(Number(v));
      if (!(v >= 1 && v <= 99) || v === S.limit) return null;
      S.limit = v; save();
      return '';
    },
    /* 'instant' when it can switch on at once, 'warn' when the minimal warning must open first */
    turnOnKind: function (id) {
      var x = S.acc[id];
      return S.on && x.score != null && x.score < S.limit ? 'warn' : 'instant';
    },
    turnOn: function (id, anyway) {
      var x = S.acc[id]; x.on = true; x.st = anyway ? 'forced' : 'ok'; save();
    },
    turnOff: function (id) { var x = S.acc[id]; x.on = false; x.st = 'you'; save(); },
    advance: function () {
      var rec = ACC.filter(function (a) { return S.acc[a.id].st === 'recov'; });
      if (rec.length) { rec.forEach(function (a) { var x = S.acc[a.id]; x.on = true; x.st = 'resumed'; }); save(); return true; }
      var au = autoList();
      if (au.length) {
        var pick = au.filter(function (a) { return a.id === 'ananya'; })[0] || au[0];
        var x = S.acc[pick.id]; x.score = Math.max(x.score, S.limit + 3); x.st = 'recov'; save(); return true;
      }
      return false;
    },
    nextAdvance: function () {
      if (ACC.some(function (a) { return S.acc[a.id].st === 'recov'; })) return 'Advance time: auto-resume';
      if (autoList().length) return 'Advance time: score recovers';
      return null;
    },
    massDrop: function () {
      S.on = true; S.mass = true; save(); /* already auto-paused accounts stay paused */
    },
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} },
    nav: function (map) {
      document.addEventListener('click', function (e) {
        var a = e.target.closest('a[href="#"], a[href^="#/"], .app-sidebar__nav-item, .settings-navigation--item, .single-sequence-header--title');
        if (!a) return;
        var t = (a.getAttribute('aria-label') || a.textContent || '').trim();
        if (a.tagName === 'A') e.preventDefault();
        if (map[t]) { e.preventDefault(); location.href = map[t]; }
      });
    },
    toast: function (msg) {
      var w = document.querySelector('.ap-toast-wrap');
      if (!w) { w = document.createElement('div'); w.className = 'ap-toast-wrap'; document.body.appendChild(w); }
      var t = document.createElement('div');
      t.className = 'shd-toast shd-toast--success';
      t.innerHTML = '<div role="status"><div class="shd-toast--content"><i class="sh-circle-check" aria-hidden="true"></i><span></span></div><button type="button" class="shd-toast--close-btn" aria-label="Close"><i class="sh-close"></i></button></div>';
      t.querySelector('span').textContent = msg;
      t.querySelector('button').onclick = function () { t.remove(); };
      w.appendChild(t);
      setTimeout(function () { t.remove(); }, 4000);
    },
    demo: function () {
      var css = document.createElement('style');
      css.textContent = '.ap-toast-wrap{position:fixed;top:16px;right:16px;z-index:3000;display:flex;flex-direction:column;gap:8px}.ap-toast-wrap .shd-toast{min-width:300px;font-family:Inter,sans-serif}' +
        '.apd{position:fixed;right:16px;bottom:64px;z-index:5000;font:500 12px/16px Inter,sans-serif;color:#f9fafb}' +
        '.apd *{box-sizing:border-box}.apd-pill{display:flex;align-items:center;gap:6px;height:28px;padding:0 12px;border:1px dashed #9ca3af;border-radius:14px;background:#111827;color:#f9fafb;font:600 12px Inter,sans-serif;cursor:pointer}' +
        '.apd-pill i{width:6px;height:6px;border-radius:50%;background:#fbbf24}' +
        '.apd-panel{position:absolute;right:0;bottom:36px;width:248px;padding:12px;border:1px dashed #9ca3af;border-radius:8px;background:#111827;box-shadow:0 8px 24px rgba(0,0,0,.35)}' +
        '.apd-panel[hidden]{display:none}.apd-h{margin:0 0 2px;font:600 12px Inter,sans-serif;color:#f9fafb}.apd-s{margin:0 0 8px;color:#9ca3af;font-weight:400}' +
        '.apd-panel button,.apd-panel a{display:block;width:100%;margin:0 0 6px;padding:6px 8px;border:1px solid #4b5563;border-radius:4px;background:#1f2937;color:#f9fafb;font:500 12px Inter,sans-serif;text-align:left;text-decoration:none;cursor:pointer}' +
        '.apd-panel button:hover,.apd-panel a:hover{background:#374151}.apd-panel button:disabled{opacity:.45;cursor:default}.apd-panel :last-child{margin-bottom:0}' +
        '.apd-panel button:focus-visible,.apd-panel a:focus-visible,.apd-pill:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}.apd-sep{height:1px;margin:8px 0;background:#374151}';
      document.head.appendChild(css);
      var d = document.createElement('div'); d.className = 'apd';
      var adv = AP.nextAdvance();
      d.innerHTML = '<div class="apd-panel" hidden><p class="apd-h">Prototype demo</p><p class="apd-s">Not part of the product</p>' +
        '<button type="button" data-a="reset">Reset</button>' +
        '<button type="button" data-a="mass">Trigger mass drop</button>' +
        '<button type="button" data-a="adv"' + (adv ? '' : ' disabled') + '>' + (adv || 'Advance time') + '</button>' +
        '<div class="apd-sep"></div>' +
        '<a href="sequence.html">Open sequence 1</a><a href="sequence.html#b2">Open sequence 2 (only sender auto-paused)</a></div>' +
        '<button type="button" class="apd-pill" aria-expanded="false"><i></i>Demo</button>';
      document.body.appendChild(d);
      var panel = d.querySelector('.apd-panel'), pill = d.querySelector('.apd-pill');
      pill.onclick = function () {
        var nb = d.querySelector('[data-a=adv]'), lab = AP.nextAdvance();
        nb.disabled = !lab; nb.textContent = lab || 'Advance time';
        panel.hidden = !panel.hidden; pill.setAttribute('aria-expanded', String(!panel.hidden));
      };
      d.querySelector('[href="sequence.html#b2"]').addEventListener('click', function () { setTimeout(function () { location.reload(); }, 0); });
      panel.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-a]'); if (!b) return;
        var a = b.dataset.a;
        if (a === 'reset') AP.reset(); else if (a === 'mass') AP.massDrop(); else if (a === 'adv') AP.advance();
        location.reload();
      });
    }
  };
  window.AP = AP;
})();
