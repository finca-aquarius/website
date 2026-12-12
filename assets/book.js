(function () {
  var D = window.FINCA;
  var API = 'https://www.huurkalender.nl/api/calendar/';
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- dates and prices ---------- */
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function nice(d) { return MONTHS[d.getMonth()] + ' ' + d.getDate(); }
  function today() { var t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
  function rate(d) {
    var md = (d.getMonth() + 1) * 100 + d.getDate();
    var i = md <= 515 ? 0 : md <= 630 ? 1 : md <= 815 ? 2 : md <= 1115 ? 3 : md <= 1219 ? 4 : 5;
    return D.seasons[i];
  }
  function total(start, nights, guests) {
    var usd = 0, crc = 0;
    for (var i = 0; i < nights; i++) { var r = rate(addDays(start, i)); usd += r[2]; crc += r[1]; }
    if (guests > 2) { usd += 20 * nights; crc += 10000 * nights; }
    var f = nights >= 28 ? 0.75 : nights >= 7 ? 6 / 7 : 1;
    var note = nights >= 28 ? ', month discount included' : nights >= 7 ? ', week discount included' : '';
    return '$ ' + Math.round(usd * f).toLocaleString('en-US') + ' (₡ ' + Math.round(crc * f).toLocaleString('de-DE') + ')' + note;
  }
  function bookUrl(id, a, b) {
    return 'https://www.huurkalender.nl/vacancy/booking/nieuw-' + id + '.html?book_start=' + a + '&book_end=' + b;
  }

  /* ---------- Huurkalender, via our own availability function ---------- */
  // On the live site D.api points to /.netlify/functions/availability, which
  // asks Huurkalender once and caches the answer. Without it (local preview)
  // a single stay is still checked directly; the month overview then shows
  // as "unknown" instead of sending dozens of requests.
  var cache = {};
  function getJSON(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
  }
  function check(id, checkin, checkout) {
    var key = id + checkin + checkout;
    if (!cache[key]) {
      var direct = function () { return getJSON(API + id + '.json?checkin=' + checkin + '&checkout=' + checkout); };
      cache[key] = D.api
        ? getJSON(D.api + '?room=' + id + '&checkin=' + checkin + '&checkout=' + checkout).catch(direct)
        : direct();
    }
    return cache[key];
  }
  function month(y, m) {
    var key = 'm' + y + '-' + m;
    if (!cache[key]) {
      var ym = y + '-' + String(m + 1).padStart(2, '0');
      cache[key] = D.api ? getJSON(D.api + '?month=' + ym) : Promise.reject(new Error('no api'));
      cache[key].catch(function () { delete cache[key]; });
    }
    return cache[key];
  }

  /* ---------- cards (know your dates) ---------- */
  var state = { results: {} };
  function renderCards() {
    var ci = $('checkin').value, co = $('checkout').value, g = +$('guests').value;
    var nights = ci && co ? Math.round((parse(co) - parse(ci)) / 864e5) : 0;
    $('cards').innerHTML = '';
    D.rooms.forEach(function (room, idx) {
      var res = state.results[room.id];
      var badge = '<span class="badge">Choose your dates</span>';
      var cta = '<a class="btn btn-soft" href="#dates">Choose dates</a>';
      var price = '<small class="price-note">Price on the next step</small>';
      if (res === 'loading') badge = '<span class="badge">Checking…</span>';
      else if (res && res.available) {
        badge = '<span class="badge ok">Available for your dates</span>';
        cta = '<a class="btn taupe" href="' + (res.booking_url || bookUrl(room.id, ci, co)) + '">Book now</a>';
        price = '<span class="from">' + nights + (nights === 1 ? ' night' : ' nights') + '</span><small>Price on the next step</small>';
      } else if (res && res.error) {
        badge = '<span class="badge no">' + (res.error.code === 'UNAVAILABLE' ? 'Not available on these dates' : 'Not possible: ' + res.error.message) + '</span>';
        cta = '<a class="btn btn-soft" href="#flexible">See other dates</a>';
      } else if (res === 'offline') {
        badge = '<span class="badge">Check on the next step</span>';
        cta = '<a class="btn taupe" href="' + bookUrl(room.id, ci, co) + '">Book now</a>';
      }
      var el = document.createElement('article');
      el.className = 'card';
      el.innerHTML =
        '<button class="photo" type="button" aria-label="Open photo gallery of ' + room.name + '"><img src="' + room.img + '" alt="' + room.name + '" loading="lazy">' +
        '<span class="chip"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>' + D.photos.length + ' photos</span></button>' +
        '<div class="body">' + badge + '<h3>' + room.name + '</h3><p class="sub">' + room.view + '</p>' +
        '<p class="sub room-text">' + room.text + '</p>' +
        '<p class="sub rating"><span class="stars" aria-hidden="true">&#9733;&#9733;&#9733;&#9733;&#9733;</span> ' + room.rating + '</p>' +
        '<ul class="mini">' +
        '<li><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6M3 18h18M3 21v-3M21 21v-3M6 10V7a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3M12 10V7a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/></svg>King-size bed</li>' +
        '<li><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M15 14.5c3 0 5 1.8 5.5 5"/></svg>2 + 1 guests</li>' +
        '<li><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16"/><path d="M4 9h5V4"/></svg>54 m&sup2;</li>' +
        '<li><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5a10 10 0 0 1 14 0M8 15.5a6 6 0 0 1 8 0"/><circle cx="12" cy="19" r="1"/></svg>Fast wifi</li>' +
        '</ul>' +
        '<button class="more-btn" type="button">Show description</button>' +
        '<div class="foot"><div class="price">' + price + '</div>' + cta + '</div></div>';
      el.querySelector('.photo').addEventListener('click', function () { openGallery(idx, 0); });
      el.querySelector('.more-btn').addEventListener('click', function () { openDetail(idx); });
      $('cards').appendChild(el);
    });
  }

  function search(ev) {
    if (ev) ev.preventDefault();
    var ci = $('checkin').value, co = $('checkout').value, st = $('search-status');
    if (!ci || !co || co <= ci) { st.innerHTML = '<span class="error">Choose a check-out date after your check-in date.</span>'; return; }
    if (parse(ci) < today()) { st.innerHTML = '<span class="error">Choose a check-in date from today.</span>'; return; }
    st.textContent = 'Checking availability…';
    D.rooms.forEach(function (r) { state.results[r.id] = 'loading'; });
    renderCards();
    Promise.all(D.rooms.map(function (r) {
      return check(r.id, ci, co).then(function (j) { state.results[r.id] = j; }, function () { state.results[r.id] = 'offline'; });
    })).then(function () {
      var free = D.rooms.filter(function (r) { var x = state.results[r.id]; return x && x.available; }).length;
      var off = D.rooms.some(function (r) { return state.results[r.id] === 'offline'; });
      st.textContent = off ? 'Live availability could not be loaded. You can still continue: availability is checked on the next step.'
        : free ? free + ' of ' + D.rooms.length + ' apartments are free from ' + nice(parse(ci)) + ' to ' + nice(parse(co)) + '.'
        : 'No apartment is free on these dates. Try the calendar below to find other dates.';
      renderCards();
    });
  }

  /* ---------- month overview ---------- */
  var ov = { y: 0, m: 0, nights: {}, sel: null, ro: false };
  function loadMonth() {
    var dim = new Date(ov.y, ov.m + 1, 0).getDate();
    $('month-label').textContent = MONTHS[ov.m] + ' ' + ov.y;
    ov.nights = {}; ov.marks = {}; ov.failed = false;
    drawOverview(true);
    var token = ov.y * 12 + ov.m;
    month(ov.y, ov.m).then(function (res) {
      if (token !== ov.y * 12 + ov.m) return;
      D.rooms.forEach(function (room) {
        var info = (res.rooms || {})[room.id] || {}, booked = info.booked || [], marks = info.days || {};
        ov.nights[room.id] = {}; ov.marks = ov.marks || {}; ov.marks[room.id] = {};
        for (var d = 1; d <= dim; d++) {
          var key = iso(new Date(ov.y, ov.m, d));
          ov.nights[room.id][d] = booked.indexOf(key) < 0;
          ov.marks[room.id][d] = marks[key] || '';
        }
      });
      drawOverview(false);
    }, function () {
      if (token !== ov.y * 12 + ov.m) return;
      ov.failed = true;
      drawOverview(false);
    });
  }
  function drawOverview(loading) {
    var dim = new Date(ov.y, ov.m + 1, 0).getDate(), t = today();
    var cols = 'repeat(' + dim + ',minmax(0,1fr))';
    var h = '<div class="ov-row"><div></div><div class="ov-days" style="grid-template-columns:' + cols + '">';
    for (var d = 1; d <= dim; d++) { var wd = new Date(ov.y, ov.m, d).getDay(); h += '<div class="d' + (wd === 0 || wd === 6 ? ' we' : '') + '">' + d + '</div>'; }
    h += '</div></div>';
    D.rooms.forEach(function (room) {
      h += '<div class="ov-row"><div>' + room.name + '<div class="small muted">' + room.view + '</div></div><div class="ov-days" style="grid-template-columns:' + cols + '">';
      for (var d = 1; d <= dim; d++) {
        var date = new Date(ov.y, ov.m, d), cls = 'cell', label = room.name + ', ' + nice(date);
        if (date < t) { cls += ' past'; label += ', past'; }
        else if (loading) { cls += ' loading'; }
        else if (ov.failed) { cls += ' unknown'; label += ', unknown'; }
        else if (!ov.nights[room.id][d]) { cls += ' booked'; if (ov.marks && ov.marks[room.id] && ov.marks[room.id][d] === 'a') cls += ' arrive'; label += ', booked'; }
        else { if (ov.marks && ov.marks[room.id] && ov.marks[room.id][d] === 'm') cls += ' depart'; label += ', free'; }
        if (ov.sel && ov.sel.id === room.id && d >= ov.sel.a && d <= (ov.sel.z || ov.sel.a)) cls += ' sel';
        h += ov.ro ? '<span class="' + cls + '" role="img" aria-label="' + label + '"></span>' : '<button type="button" class="' + cls + '" data-id="' + room.id + '" data-d="' + d + '" aria-label="' + label + '"></button>';
      }
      h += '</div></div>';
    });
    $('overview').innerHTML = h;
    if ($('ov-note')) $('ov-note').hidden = !ov.failed;
    if (ov.failed && $('sum-e')) $('sum-e').textContent = 'Live availability could not be loaded right now. You can still choose nights: they are checked on the next step.';
  }
  function pickNight(id, d) {
    var date = new Date(ov.y, ov.m, d), err = $('sum-e');
    err.textContent = '';
    if (date < today()) return;
    var free = function (x) { return ov.failed || (ov.nights[id] && ov.nights[id][x]); };
    if (!free(d)) { err.textContent = 'That night is already booked.'; return; }
    var s = ov.sel;
    if (!s || s.id !== id || s.z || d < s.a) { ov.sel = { id: id, a: d, z: null }; }
    else {
      for (var i = s.a; i <= d; i++) if (!free(i)) { err.textContent = 'There is a booked night in between. Choose a shorter stay.'; return; }
      s.z = d;
    }
    drawOverview(false);
    summarize();
  }
  function summarize() {
    var s = ov.sel, link = $('sum-book');
    if (!s) return;
    var room = D.rooms.filter(function (r) { return r.id === s.id; })[0];
    var last = s.z || s.a, n = last - s.a + 1, start = new Date(ov.y, ov.m, s.a), out = new Date(ov.y, ov.m, last + 1);
    $('sum-t').textContent = room.name + ', ' + n + (n === 1 ? ' night' : ' nights');
    $('sum-s').textContent = 'Arrive ' + nice(start) + ', leave ' + nice(out) + '. You see the price on the next step' + (n >= 28 ? ', with month discount.' : n >= 7 ? ', with week discount.' : '.');
    link.href = bookUrl(room.id, iso(start), iso(out));
    link.removeAttribute('aria-disabled');
    check(room.id, iso(start), iso(out)).then(function (j) {
      if (j && !j.available && j.error) $('sum-e').textContent = j.error.code === 'UNAVAILABLE' ? 'These nights cannot be booked together (the minimum stay may apply). Try adding a night.' : j.error.message;
    }, function () {});
  }

  /* ---------- pop-ups ---------- */
  var g = { room: 0, i: 0 }, lastFocus = null;
  function show(m) { lastFocus = document.activeElement; m.hidden = false; var c = m.querySelector('[data-close]'); if (c) c.focus(); document.body.style.overflow = 'hidden'; }
  function hide(m) { m.hidden = true; document.body.style.overflow = ''; if (lastFocus) lastFocus.focus(); }
  function drawGallery() {
    var p = D.photos[g.i];
    $('g-name').textContent = D.rooms[g.room].name;
    $('g-count').textContent = p.label + ' · ' + (g.i + 1) + ' of ' + D.photos.length;
    $('g-img').src = p.src; $('g-img').alt = p.label;
    $('g-thumbs').innerHTML = D.photos.map(function (x, i) {
      return '<button type="button" class="' + (i === g.i ? 'on' : '') + '" data-i="' + i + '" aria-label="' + x.label + '"><img src="' + x.src + '" alt=""></button>';
    }).join('');
  }
  function openGallery(room, i) { hide($('detail')); g.room = room; g.i = i; drawGallery(); show($('gallery')); }
  function openDetail(idx) {
    var r = D.rooms[idx];
    $('d-img').src = r.img; $('d-img').alt = r.name;
    $('d-name').textContent = r.name;
    $('d-sub').textContent = '1 bedroom · 2 guests + extra bed · ' + r.view + ' · ' + r.rating;
    $('d-view').textContent = r.view;
    $('d-gal').onclick = function () { openGallery(idx, 0); };
    $('d-book').onclick = function () { hide($('detail')); };
    show($('detail'));
  }

  /* ---------- wire up (each part only when it is on the page) ---------- */
  var t = today(), ci = addDays(t, 14);
  if ($('search')) {
    $('checkin').value = iso(ci); $('checkin').min = iso(t);
    $('checkout').value = iso(addDays(ci, 3)); $('checkout').min = iso(addDays(t, 1));
    $('search').addEventListener('submit', search);
    $('checkin').addEventListener('change', function () {
      var a = $('checkin').value;
      if (a) { $('checkout').min = iso(addDays(parse(a), 1)); if (!$('checkout').value || $('checkout').value <= a) $('checkout').value = iso(addDays(parse(a), 3)); }
    });
    ['checkin', 'checkout', 'guests'].forEach(function (k) { $(k).addEventListener('change', function () { search(); }); });
    renderCards();
    search();
  }
  if ($('gallery')) {
    $('g-prev').addEventListener('click', function () { g.i = (g.i + D.photos.length - 1) % D.photos.length; drawGallery(); });
    $('g-next').addEventListener('click', function () { g.i = (g.i + 1) % D.photos.length; drawGallery(); });
    $('g-thumbs').addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (b) { g.i = +b.dataset.i; drawGallery(); } });
  }
  document.querySelectorAll('.modal').forEach(function (m) {
    m.addEventListener('click', function (ev) { if (ev.target === m || ev.target.closest('[data-close]')) hide(m); });
    m.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') hide(m);
      if (m.id === 'gallery' && ev.key === 'ArrowRight') $('g-next').click();
      if (m.id === 'gallery' && ev.key === 'ArrowLeft') $('g-prev').click();
    });
  });
  if ($('overview')) {
    ov.ro = $('overview').hasAttribute('data-view-only');
    if (!ov.ro) {
      $('overview').addEventListener('click', function (ev) { var b = ev.target.closest('.cell'); if (b) pickNight(+b.dataset.id, +b.dataset.d); });
      $('sum-book').addEventListener('click', function (ev) { if (!ov.sel) { ev.preventDefault(); $('sum-e').textContent = 'Choose your nights in the calendar first.'; } });
    }
    $('prev').addEventListener('click', function () {
      if (ov.y === t.getFullYear() && ov.m === t.getMonth()) return;
      ov.m--; if (ov.m < 0) { ov.m = 11; ov.y--; } ov.sel = null; if ($('sum-e')) $('sum-e').textContent = ''; loadMonth();
    });
    $('next').addEventListener('click', function () { ov.m++; if (ov.m > 11) { ov.m = 0; ov.y++; } ov.sel = null; if ($('sum-e')) $('sum-e').textContent = ''; loadMonth(); });
    ov.y = t.getFullYear(); ov.m = t.getMonth();
    loadMonth();
  }
  var room = new URLSearchParams(location.search).get('room');
  if (room && $('detail')) { var i = D.rooms.findIndex(function (r) { return String(r.id) === room; }); if (i >= 0) openDetail(i); }
})();
