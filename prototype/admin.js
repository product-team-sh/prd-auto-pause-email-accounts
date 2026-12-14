(function () {
  var S = AP.S();
  var box = document.querySelector('#email-accounts .admin-setting-section--children');
  var note = ''; /* "Applies from the next check..." line, lives until the page is left */
  AP.nav({ 'Sequences': 'sequence.html', 'Email Accounts': 'accounts.html' });

  var TIP_LIMIT = 'Email accounts below this warm-up Deliverability Score pause, and resume after 3 days at or above it. Email accounts without warm-up data are not covered.';
  function num(cls, val, min, max, label) {
    return '<div class="bs-input-number-container ' + cls + '"><div class="bs-input-number-inner"><div class="bs-input-number bs-input-number-md"><div class="bs-input-number-handler-wrap"><span class="bs-input-number-handler bs-input-number-handler-up"><span class="bs-input-number-handler-up-inner"><i class="sh-chevron-up"></i></span></span><span class="bs-input-number-handler bs-input-number-handler-down"><span class="bs-input-number-handler-down-inner"><i class="sh-chevron-down"></i></span></span></div><div class="bs-input-number-input-wrap"><input type="number" class="bs-input-number-input" min="' + min + '" max="' + max + '" value="' + val + '" aria-label="' + label + '"></div></div></div></div>';
  }
  function field(key, label, tip, val, min, max, unit) {
    return '<div class="smart-reverification__input-field" data-f="' + key + '"><div class="smart-reverification__input-label-wrapper"><p class="smart-reverification__input-label-text">' + label + '</p><span class="ap-i ap-i--sm smart-reverification__info-icon" tabindex="0" role="img" aria-label="' + tip + '" data-tip="' + tip + '"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M12 11v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="8" r="1.2" fill="currentColor"/></svg></span></div><div class="smart-reverification__input-container">' + num('smart-reverification__number-input', val, min, max, label) + '<p class="smart-reverification__input-unit">' + unit + '</p></div><div class="smart-reverification__input-error" hidden><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><p></p></div></div>';
  }
  function render() {
    var nested = (S.on && S.mass) ? APT.GUARD : '';
    box.innerHTML = '<div class="admin-setting-toggle"><div class="d-flex align-items-center gap-4"><div class="switchToggle switch-small admin-setting-toggle--switch"><input type="checkbox" id="sw2"' + (S.on ? ' checked' : '') + ' aria-label="Auto-pause"><label for="sw2"><span></span></label></div><div class="admin-setting-toggle--label"><span>When an email account\'s Deliverability Score drops below the limit, pause it until the score recovers</span></div></div>' +
      '<div class="smart-reverification__container"><div class="smart-reverification__content"><div class="smart-reverification__divider"></div>' +
      field('limit', 'Deliverability Score limit', TIP_LIMIT, S.limit, 1, 99, '%') +
      '</div><button type="button" class="shd-button shd-button--primary ap-save" disabled><span>Save</span></button></div>' +
      '<div class="admin-setting-toggle--nested">' + nested + '</div></div>';
    var sw = box.querySelector('input[type=checkbox]');
    sw.addEventListener('click', function (e) { e.preventDefault(); S.on ? askOff() : askOn(); });
    var save = box.querySelector('.ap-save');
    var f = { limit: box.querySelector('[data-f=limit]') };
    var rules = { limit: [1, 99, 'Enter 1 to 99.'] };
    function val(k) { return f[k].querySelector('input').value; }
    function check(k) {
      var v = Number(val(k)), r = rules[k], ok = v >= r[0] && v <= r[1] && Math.round(v) === v;
      var err = f[k].querySelector('.smart-reverification__input-error');
      err.hidden = ok; err.querySelector('p').textContent = ok ? '' : r[2];
      return ok;
    }
    function dirty() {
      var ok = check('limit');
      save.disabled = !ok || Number(val('limit')) === S.limit;
    }
    ['limit'].forEach(function (k) {
      var inp = f[k].querySelector('input'), r = rules[k];
      inp.addEventListener('input', dirty);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !save.disabled) save.click(); });
      f[k].querySelector('.bs-input-number-handler-up').addEventListener('click', function () { inp.value = Math.min(r[1], (Number(inp.value) || 0) + 1); dirty(); });
      f[k].querySelector('.bs-input-number-handler-down').addEventListener('click', function () { inp.value = Math.max(r[0], (Number(inp.value) || 0) - 1); dirty(); });
    });
    save.addEventListener('click', function () {
      var changed = AP.setSettings(val('limit'), 3);
      if (changed === null) return;
      var k = S.on ? AP.belowList().length : 0;
      AP.toast(!S.on ? 'Auto-pause limit updated.' : k ? 'Auto-pause limit updated. ' + k + ' email ' + AP.plural(k, 'account', 'accounts') + ' will pause at the next check.' : 'Auto-pause limit updated. It applies from the next check.');
      render();
    });
    var pl = box.querySelector('.admin-setting-toggle--nested a');
    if (pl) pl.addEventListener('click', function (e) { e.preventDefault(); location.href = 'accounts.html'; });
  }

  function open(html, onMount) {
    var wrap = document.createElement('div'); wrap.innerHTML = html.trim();
    var el = wrap.firstElementChild; document.body.appendChild(el);
    var prev = document.activeElement;
    function close() { el.remove(); document.removeEventListener('keydown', esc); if (prev && prev.focus) prev.focus(); }
    function esc(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', esc);
    el.querySelector('.close').onclick = close;
    el.querySelector('.btn-ghost').onclick = close;
    el.querySelector('.modal-backdrop').onclick = close;
    el.querySelector('.modal').addEventListener('click', function (e) { if (e.target === e.currentTarget) close(); });
    onMount(el, close);
    var mo = el.querySelector('.modal'); mo.setAttribute('tabindex', '-1'); mo.style.outline = 'none'; mo.focus();
    return el;
  }

  function askOn() {
    var below = AP.belowList();
    if (!below.length) { AP.enableRule(); note = ''; render(); return; }
    var n = below.length, L = S.limit;
    open(APT.M_ON, function (el, close) {
      var items = below.map(function (a) { return '<li><span>' + a.email + '</span><span>' + S.acc[a.id].score + '%</span></li>'; }).join('');
      el.querySelector('.confirmation-modal-v3--body__contents').innerHTML =
        '<p>' + n + ' email ' + AP.plural(n, 'account is', 'accounts are') + ' below ' + L + '% and ' + AP.plural(n, 'pauses', 'pause') + ' now.</p><ul class="ap-list">' + items + '</ul>' +
        '<p>' + AP.plural(n, 'It resumes', 'Each resumes') + ' after ' + AP.dd() + ' at ' + L + '% or above.</p>';
      var pb = el.querySelector('.shd-button--primary span'); pb.textContent = 'Turn on and pause ' + n;
      el.querySelector('.shd-button--primary').onclick = function () { AP.enableRule(); note = ''; close(); render(); };
    });
  }

  function askOff() {
    var paused = AP.autoList(), n = paused.length;
    if (!n) { AP.disableRule('keep'); note = ''; render(); return; }
    var L = S.limit, pros = 0, seqs = 0;
    paused.forEach(function (a) { var m = AP.META[a.id]; if (m) { pros += m.wait; seqs += m.seqs; } });
    open(APT.M_OFF, function (el, close) {
      el.querySelector('.confirmation-modal-v3--body__contents p').textContent = n + ' email ' + AP.plural(n, 'account is', 'accounts are') + ' auto-paused.';
      var sub = el.querySelector('.ap-sub');
      sub.textContent = AP.plural(n, 'Its score is', 'Their scores are') + ' below ' + L + '%, so more emails may land in spam.';
      var radios = el.querySelectorAll('.ap-radio'), mode = 'keep';
      function pick(i) {
        mode = i ? 'now' : 'keep';
        radios.forEach(function (r, j) {
          r.querySelector('.bs-radio').classList.toggle('bs-radio-checked', j === i);
          r.querySelector('input').checked = j === i;
        });
      }
      radios.forEach(function (r, i) { r.addEventListener('click', function (e) { e.preventDefault(); pick(i); }); });
      pick(0);
      el.querySelector('.shd-button--primary').onclick = function () { AP.disableRule(mode); note = ''; close(); render(); };
    });
  }

  render();
  if (location.hash === '#email-accounts') { var t = document.getElementById('email-accounts'); if (t) t.scrollIntoView(); }
  AP.demo();
})();
