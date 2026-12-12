// Date range picker for the booking search, in the site's own style.
// It writes ISO dates into the hidden #checkin / #checkout inputs and fires
// "change" on them, so book.js keeps working exactly as with date inputs.
(function () {
  var pop = document.getElementById('dp-pop');
  if (!pop) return;
  var ci = document.getElementById('checkin'), co = document.getElementById('checkout');
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var iso = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var parse = function (s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
  var today = function () { var t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };
  var nice = function (s) { if (!s) return 'Choose a date'; var d = parse(s); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + SHORT[d.getMonth()] + ' ' + d.getFullYear(); };
  var state = { field: 'checkin', y: 0, m: 0, a: '', b: '' };

  function syncText() {
    document.getElementById('ci-txt').textContent = nice(ci.value);
    document.getElementById('co-txt').textContent = nice(co.value);
  }
  function monthHTML(y, m) {
    var first = new Date(y, m, 1), dim = new Date(y, m + 1, 0).getDate(), t = today();
    var lead = (first.getDay() + 6) % 7; // weeks start on Monday
    var h = '<div class="dp-month"><div class="dp-title">' + MONTHS[m] + ' ' + y + '</div><div class="dp-grid">';
    ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].forEach(function (w) { h += '<span class="dp-wd">' + w + '</span>'; });
    for (var i = 0; i < lead; i++) h += '<span></span>';
    for (var d = 1; d <= dim; d++) {
      var date = new Date(y, m, d), k = iso(date), cls = 'dp-day';
      var past = date < t;
      if (past) cls += ' is-past';
      if (k === state.a) cls += ' is-start';
      if (k === state.b) cls += ' is-end';
      if (state.a && state.b && k > state.a && k < state.b) cls += ' is-between';
      if (k === iso(t)) cls += ' is-today';
      h += '<button type="button" class="' + cls + '" data-d="' + k + '"' + (past ? ' disabled' : '') + ' aria-label="' + nice(k) + '">' + d + '</button>';
    }
    return h + '</div></div>';
  }
  function draw() {
    var y2 = state.m === 11 ? state.y + 1 : state.y, m2 = (state.m + 1) % 12;
    var t = today(), atStart = state.y === t.getFullYear() && state.m === t.getMonth();
    var hint = state.field === 'checkin' ? 'Choose your arrival date' : 'Choose your departure date';
    pop.innerHTML =
      '<div class="dp-head"><button type="button" class="dp-nav" data-step="-1" aria-label="Previous month"' + (atStart ? ' disabled' : '') + '>&#8249;</button>' +
      '<span class="dp-hint">' + hint + '</span>' +
      '<button type="button" class="dp-nav" data-step="1" aria-label="Next month">&#8250;</button></div>' +
      '<div class="dp-months">' + monthHTML(state.y, state.m) + monthHTML(y2, m2) + '</div>' +
      '<div class="dp-foot"><span>' + (state.a && state.b ? Math.round((parse(state.b) - parse(state.a)) / 864e5) + ' nights' : 'Minimum stay 2 nights') + '</span>' +
      '<button type="button" class="dp-close">Close</button></div>';
  }
  function open(field) {
    state.field = field; state.a = ci.value; state.b = co.value;
    var base = parse((field === 'checkout' && co.value) ? co.value : (ci.value || iso(today())));
    state.y = base.getFullYear(); state.m = base.getMonth();
    draw(); pop.hidden = false;
    document.querySelectorAll('.dp-btn').forEach(function (b) { b.classList.toggle('is-open', b.dataset.for === field); });
  }
  function close() {
    pop.hidden = true;
    document.querySelectorAll('.dp-btn').forEach(function (b) { b.classList.remove('is-open'); });
  }
  function commit() {
    ci.value = state.a; co.value = state.b;
    syncText(); close();
    co.dispatchEvent(new Event('change'));
  }

  document.querySelectorAll('.dp-btn').forEach(function (b) {
    b.addEventListener('click', function (ev) { ev.stopPropagation(); if (!pop.hidden && b.classList.contains('is-open')) close(); else open(b.dataset.for); });
  });
  pop.addEventListener('click', function (ev) {
    ev.stopPropagation();
    var nav = ev.target.closest('.dp-nav'), day = ev.target.closest('.dp-day');
    if (ev.target.closest('.dp-close')) { close(); return; }
    if (nav && !nav.disabled) { state.m += +nav.dataset.step; if (state.m < 0) { state.m = 11; state.y--; } if (state.m > 11) { state.m = 0; state.y++; } draw(); return; }
    if (!day || day.disabled) return;
    var k = day.dataset.d;
    if (state.field === 'checkin' || !state.a || k <= state.a) {
      state.a = k; state.b = ''; state.field = 'checkout';
      document.querySelectorAll('.dp-btn').forEach(function (b) { b.classList.toggle('is-open', b.dataset.for === 'checkout'); });
      draw();
    } else {
      state.b = k; draw(); commit();
    }
  });
  document.addEventListener('click', function () { if (!pop.hidden) close(); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !pop.hidden) close(); });
  [ci, co].forEach(function (i) { i.addEventListener('change', syncText); });
  syncText();
})();
