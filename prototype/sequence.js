(function () {
  var S = AP.S();
  AP.nav({ 'Sequences': 'sequence.html', 'Sequence': 'sequence.html', 'Email Accounts': 'accounts.html', 'Settings': 'index.html' });
  var seq = /b2/.test(location.hash) ? 2 : 1;
  var IDS = { 1: ['jordan', 'ravi', 'priya', 'ananya', 'marcus'], 2: ['ravi'] }[seq];
  var f = document.querySelector('.frame[data-frame="' + (seq === 2 ? 'b2' : 'main') + '"]');
  var tbody = f.querySelector('.sequence-email-account-table-body');
  var tpl = Array.prototype.slice.call(tbody.querySelectorAll('tr:not(.reason-row)'));
  var reasonTpl = (document.querySelector('.reason-row') || {}).outerHTML;
  var icon = tpl[0].querySelector('img.shd-image-icon').getAttribute('src');
  var anyPaused = IDS.some(function (id) { return !S.acc[id].on; });
  var expanded = false;

  function initials(n) { return n.split(' ').map(function (w) { return w[0]; }).join(''); }
  function build() {
    tbody.innerHTML = '';
    IDS.forEach(function (id, i) {
      var a = AP.byId(id), x = S.acc[id], tr = tpl[i < tpl.length ? i : 0].cloneNode(true);
      tr.querySelector('.popover-arrow-color-txt').textContent = a.name;
      tr.querySelector('.gray-txt-15.mr-1').textContent = a.email;
      tr.querySelector('img.shd-image-icon').setAttribute('src', icon);
      var tip = tr.querySelector('[data-tip]');
      tip.setAttribute('data-tip', x.on ? 'Email account is connected' : 'Email account is paused');
      tr.querySelector('sup').className = x.on ? 'badge-dot-success' : 'badge-dot-secondary';
      tr.querySelector('.deliverability-score-cell span').textContent = x.score == null ? '-' : x.score + '%';
      tr.querySelector('.shd-avatar span').textContent = initials(a.name);
      var l = AP.line(id);
      if (l && (AP.isAuto(id) || AP.S().acc[id].st === 'you') && AP.SEQWAIT[seq][id]) l += ' ' + AP.SEQWAIT[seq][id] + ' prospects are waiting.';
      tr.className = l ? 'has-reason' : '';
      tr.dataset.n = i;
      tbody.appendChild(tr);
      if (l) {
        var wrap = document.createElement('tbody'); wrap.innerHTML = reasonTpl;
        var r = wrap.firstElementChild; r.querySelector('span').textContent = l; r.dataset.n = i; tbody.appendChild(r);
      }
    });
  }
  function collapse() {
    var hide = !anyPaused && !expanded && IDS.length > 3;
    tbody.querySelectorAll('tr').forEach(function (tr) { tr.style.display = hide && Number(tr.dataset.n) >= 3 ? 'none' : ''; });
    var host = f.querySelector('.sequence-email-account-table-list'), more = f.querySelector('.pagination-btn');
    if (more) more.remove();
    if (hide) {
      host.insertAdjacentHTML('afterend', '<div class="d-flex justify-content-center align-items-end pagination-btn"><span class="regular-2 font-medium blue-txt-11 pointer pb-2" role="button" tabindex="0">See more email accounts</span></div>');
      var sp = f.querySelector('.pagination-btn span');
      sp.onclick = function () { expanded = true; collapse(); };
      sp.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sp.click(); } };
    }
  }
  build(); collapse();

  if (seq === 2) {
    var x = S.acc.ravi, auto = AP.isAuto('ravi');
    var al = f.querySelector('.sender-alert'); if (al) al.style.display = auto ? '' : 'none';
    var cb = f.querySelector('#p-t__active-sequence input[type=checkbox]');
    if (cb) cb.checked = x.on;
    var holder = f.querySelector('#p-t__active-sequence [data-tip-open]');
    if (holder && !auto) { holder.removeAttribute('data-tip-open'); holder.removeAttribute('data-tip'); }
  }
  AP.demo();
})();
