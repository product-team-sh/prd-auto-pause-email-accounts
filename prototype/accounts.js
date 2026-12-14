(function () {
  var S = AP.S(), body = document.body;
  AP.nav({ 'Sequences': 'sequence.html', 'Settings': 'index.html', 'Change in Admin Settings': 'index.html#email-accounts' });
  var tbody = document.querySelector('.table-organism-body');
  var rows = {};
  var lineTpl = document.querySelector('tr.ap-line-row').outerHTML;
  var connected = '';
  Array.prototype.forEach.call(tbody.querySelectorAll('tr:not(.ap-line-row)'), function (tr) {
    var em = tr.querySelector('.fromEmail'); if (!em) return;
    var a = AP.ACC.filter(function (x) { return x.email === em.textContent.trim(); })[0];
    if (!a) return;
    rows[a.id] = tr; tr.dataset.acc = a.id;
    if (!connected && em.nextElementSibling) connected = em.nextElementSibling.outerHTML;
  });
  document.querySelectorAll('tr.ap-line-row').forEach(function (r) { r.remove(); });
  var ruleEl = document.querySelector('.ap-rule'), alertEl = document.querySelector('.ap-page-alert');
  var filter = null; /* null | 'Active' | 'Disconnected' | 'Paused' | 'Auto-paused' */
  if (/filter=auto-paused/.test(location.hash)) filter = 'Auto-paused';

  function matches(a) {
    var x = S.acc[a.id];
    if (filter === 'Active') return x.on;
    if (filter === 'Paused') return !x.on;
    if (filter === 'Auto-paused') return AP.isAuto(a.id);
    if (filter === 'Disconnected') return false;
    if (filter === 'Below limit') return x.score != null && x.score < S.limit;
    return true;
  }
  function render() {
    body.classList.toggle('ap-mass', !!(S.on && S.mass));
    var n = AP.autoList().length;
    ruleEl.style.display = 'none';
    var strip = document.querySelector('.ap-strip');
    if (!strip) { document.querySelector('.email-account-container').insertAdjacentHTML('afterbegin', '<div class="ap-strip" role="status"><div class="ap-strip__content"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M12 7.5v5.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="16.5" r="1.2" fill="currentColor"/></svg><span class="ap-strip__text"></span></div></div>'); strip = document.querySelector('.ap-strip'); }
    strip.style.display = (S.on && !S.mass && n) ? '' : 'none';
    strip.querySelector('.ap-strip__text').innerHTML = n + ' email ' + AP.plural(n, 'account is', 'accounts are') + ' auto-paused because ' + AP.plural(n, 'its Deliverability Score is', 'their Deliverability Score is') + ' below ' + S.limit + '%. <a href="#" class="ap-strip__link" data-go="paused">View ' + AP.plural(n, 'it', 'them') + '</a>';
    /* rows */
    tbody.querySelectorAll('tr.ap-line-row, tr.ap-empty').forEach(function (r) { r.remove(); });
    var shown = 0;
    AP.ACC.forEach(function (a) {
      var tr = rows[a.id]; if (!tr) return;
      var x = S.acc[a.id], on = x.on, vis = matches(a);
      tr.style.display = vis ? '' : 'none';
      if (!vis) return; shown++;
      var sw = tr.querySelector('.switchToggle'), cb = sw.querySelector('input');
      sw.classList.toggle('connected-status', on); sw.classList.toggle('disconnected-status', !on);
      cb.checked = on; cb.setAttribute('aria-label', (on ? 'Pause ' : 'Activate ') + a.email);
      var em = tr.querySelector('.fromEmail');
      if (em.nextElementSibling) em.nextElementSibling.remove();
      if (on) em.insertAdjacentHTML('afterend', connected);
      var sc = tr.querySelector('.deliverability-score-cell');
      sc.innerHTML = x.score == null ? '<span>-</span>' : '<span class="font-weight-medium">' + x.score + '%</span>';
      var l = AP.line(a.id);
      tr.classList.toggle('ap-has-line', !!l);
      if (l) {
        tr.insertAdjacentHTML('afterend', lineTpl);
        tr.nextElementSibling.querySelector('.ap-line').textContent = l;
      }
    });
    if (!shown) {
      var cols = tbody.parentNode.querySelectorAll('thead th').length;
      tbody.insertAdjacentHTML('beforeend', '<tr class="ap-empty"><td colspan="' + cols + '" style="padding:2rem 1rem;color:#4b5563;font-size:.875rem">No email accounts match this filter.</td></tr>');
    }
    /* filter badge */
    var ic = document.querySelector('.icon-container'), b = ic.querySelector('.filter-count-badge');
    if (filter && !b) ic.insertAdjacentHTML('beforeend', '<span class="filter-count-badge">1</span>');
    if (!filter && b) b.remove();
  }

  var open = function (html, onMount) {
    var wrap = document.createElement('div'); wrap.innerHTML = html.trim();
    var els = Array.prototype.slice.call(wrap.children);
    els.forEach(function (e) { document.body.appendChild(e); });
    var prev = document.activeElement;
    function close() { els.forEach(function (e) { e.remove(); }); document.removeEventListener('keydown', esc); if (prev && prev.focus) prev.focus(); }
    function esc(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', esc);
    onMount(els, close);
    return close;
  };

  function warn(id) {
    var a = AP.byId(id), x = S.acc[id], m = AP.META[id] || {};
    var html = APT.M_WARN;
    open(html, function (els, close) {
      var el = els[0]; el.style.display = 'block'; el.removeAttribute('data-s');
      el.querySelector('h2').textContent = 'Turn on ' + a.email + '?';
      var ps = [];
      ps.push('Its Deliverability Score is ' + x.score + '%, so more of its emails may land in spam' + (m.sib ? ' and hurt the ' + m.sib + ' other email ' + AP.plural(m.sib, 'account', 'accounts') + ' on ' + m.dom : '') + '.');
      if (m.wait) ps.push(m.wait + ' prospects in ' + m.seqs + ' ' + AP.plural(m.seqs, 'sequence is', 'sequences are') + ' waiting on it.');
      ps.push('Auto-pause skips it until the score reaches ' + S.limit + '%.');
      el.querySelector('.confirmation-modal-v3--body__contents').innerHTML = ps.map(function (t) { return '<p>' + t + '</p>'; }).join('');
      var btns = el.querySelectorAll('.modal-footer button');
      function done() { close(); render(); }
      btns[0].onclick = done;
      el.querySelector('.close').onclick = done;
      el.querySelector('.modal-backdrop').onclick = done;
      btns[1].onclick = function () { AP.turnOn(id, true); done(); };
      var mo = el.querySelector('.modal'); if (mo) { mo.setAttribute('tabindex', '-1'); mo.style.outline = 'none'; mo.focus(); }
    });
  }

  function openFilter() {
    var chosen = filter;
    open(APT.M_FILTER, function (els, close) {
      var m = els[1];
      var ctl = m.querySelectorAll('.ap-select')[3], control = ctl.querySelector('.ap-select-control'), menu = ctl.querySelector('.ap-select-menu');
      var vc = control.querySelector('.multi-select__value-container');
      function paint(openMenu) {
        menu.style.display = openMenu ? '' : 'none';
        control.classList.toggle('ap-select-control--open', openMenu);
        vc.innerHTML = chosen ? '<div class="multi-select__single-value" style="color:#1f2937;font-size:.875rem;line-height:1.25rem">' + chosen + '</div>' : '<div class="multi-select__placeholder">Select Status</div>';
        menu.querySelectorAll('.ap-select-option').forEach(function (o) { o.classList.toggle('ap-select-option--focus', o.textContent === chosen); });
      }
      menu.querySelectorAll('.ap-select-option').forEach(function (o) {
        o.removeAttribute('data-new'); o.style.cursor = 'pointer';
        o.addEventListener('mouseenter', function () { menu.querySelectorAll('.ap-select-option').forEach(function (p) { p.classList.toggle('ap-select-option--focus', p === o); }); });
        o.addEventListener('click', function () { chosen = o.textContent; paint(false); });
      });
      control.style.cursor = 'pointer';
      control.addEventListener('click', function () { paint(menu.style.display === 'none'); });
      paint(false);
      m.querySelector('.close').onclick = close;
      m.querySelector('.ap-btn-cancel').onclick = close;
      els[0].onclick = close;
      m.querySelector('.rst-btn').onclick = function () { chosen = null; paint(false); };
      m.querySelector('.ap-btn-apply').onclick = function () { filter = chosen; close(); render(); };
    });
  }

  document.addEventListener('click', function (e) {
    var g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); if (g.dataset.go === 'admin') location.href = 'index.html#email-accounts'; else { filter = 'Auto-paused'; render(); } return; }
    var show = e.target.closest('.ap-page-alert a'); if (show) { e.preventDefault(); filter = 'Below limit'; render(); return; }
    var f = e.target.closest('.icon-container .icon');
    if (f) { openFilter(); }
  });
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.icon-container .icon')) { e.preventDefault(); openFilter(); }
  });

  /* row switches */
  tbody.addEventListener('click', function (e) {
    var lab = e.target.closest('.switchToggle'); if (!lab) return;
    e.preventDefault();
    var tr = lab.closest('tr'), id = tr.dataset.acc, x = S.acc[id];
    if (x.on) { AP.turnOff(id); render(); return; }
    if (AP.turnOnKind(id) === 'warn') { warn(id); return; }
    AP.turnOn(id, false); render(); AP.toast('Email Account enabled successfully.');
  });

  render();
  AP.demo();
})();
