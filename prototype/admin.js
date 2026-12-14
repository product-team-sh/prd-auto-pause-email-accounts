(function () {
  var S = AP.S();
  var box = document.querySelector('#email-accounts .admin-setting-section--children');
  var note = ''; /* "Applies from the next check..." line, lives until the page is left */
  AP.nav({ 'Sequences': 'sequence.html', 'Email Accounts': 'accounts.html' });

  function pausedLabel(n) { return APT.PAUSED.replace('{{N}}', n); }
  function render() {
    var n = AP.autoList().length, nested = '';
    if (S.on) {
      if (S.mass) nested = APT.GUARD;
      else nested = note ? APT.EDIT.replace('{{NOTE}}', note) : '';
    }
    box.innerHTML = APT.ROW.replace('{{CHK}}', S.on ? ' checked' : '').replace('{{VAL}}', S.limit).replace('{{NESTED}}', nested);
    var sw = box.querySelector('input[type=checkbox]'), inp = box.querySelector('.bs-input-number-input');
    sw.addEventListener('click', function (e) { e.preventDefault(); S.on ? askOff() : askOn(); });
    function commit(v) { var r = AP.setLimit(v); if (r !== null) { note = ''; AP.toast(S.on ? 'Auto-pause limit updated. It applies from the next check.' : 'Auto-pause limit updated.'); } render(); }
    inp.addEventListener('change', function () { commit(inp.value); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); });
    box.querySelector('.bs-input-number-handler-up').addEventListener('click', function () { commit(Math.min(99, S.limit + 1)); });
    box.querySelector('.bs-input-number-handler-down').addEventListener('click', function () { commit(Math.max(1, S.limit - 1)); });
    var pl = box.querySelector('.admin-setting-toggle--nested a');
    if (pl) pl.addEventListener('click', function (e) { e.preventDefault(); location.href = S.mass ? 'accounts.html' : 'accounts.html#filter=auto-paused'; });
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
        '<p>' + AP.plural(n, 'It resumes', 'Each resumes') + ' after 3 days at ' + L + '% or above.</p>';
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
      sub.textContent = (pros ? pros + ' prospects in ' + seqs + ' ' + AP.plural(seqs, 'sequence is', 'sequences are') + ' waiting on ' + AP.plural(n, 'it', 'them') + '. ' : '') +
        'With scores below ' + L + '%, more of ' + AP.plural(n, 'its', 'their') + ' emails may land in spam and hurt other email accounts on ' + AP.plural(n, 'its domain', 'their domains') + '.';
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
