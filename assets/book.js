(function () {
  var D = window.FINCA;
  var API = 'https://www.huurkalender.nl/api/calendar/';
  var T = window.T || function (s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v && k in v ? v[k] : m; }); };
  var LANG = (document.documentElement.lang || 'en').slice(0, 2);
  var MONTHS = Array.apply(null, Array(12)).map(function (x, i) { var n = new Date(2026, i, 1).toLocaleDateString(LANG, { month: 'long' }); return n.charAt(0).toUpperCase() + n.slice(1); });
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- dates and prices ---------- */
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function nice(d) { return LANG === 'en' ? MONTHS[d.getMonth()] + ' ' + d.getDate() : d.getDate() + (LANG === 'de' ? '. ' : ' ') + (LANG === 'es' ? 'de ' : '') + (LANG === 'de' ? MONTHS[d.getMonth()] : MONTHS[d.getMonth()].toLowerCase()); }
  function today() { var t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
  function rate(d) {
    var md = (d.getMonth() + 1) * 100 + d.getDate();
    var i = md <= 515 ? 0 : md <= 630 ? 1 : md <= 815 ? 2 : md <= 1115 ? 3 : md <= 1219 ? 4 : 5;
    return D.seasons[i];
  }
  function crc(n) { return '₡ ' + Math.round(n).toLocaleString('de-DE'); }
  var PRICES = {};                       // night prices from Huurkalender (dollars), per apartment and date
  var USD_CRC = D.usdToCrc || 455;       // exchange rate used to show those prices in colones
  // the night price of one apartment in colones: Huurkalender's price when known, otherwise the season rate
  function nightCrc(id, date) {
    var usd = id && PRICES[id] && PRICES[id][iso(date)];
    return usd ? usd * USD_CRC : rate(date)[1];
  }
  function perNight(start, nights, guests, id) {
    var c = 0;
    for (var i = 0; i < nights; i++) c += nightCrc(id, addDays(start, i));
    if (guests > 2) c += 10000 * nights;
    // same discounts as Huurkalender: 15% from 7 nights
    var f = nights >= 28 ? 0.75 : nights >= 7 ? 0.85 : 1;
    return { avg: Math.round(c * f / nights / 500) * 500, total: Math.round(c * f / 500) * 500, note: nights >= 28 ? T('month discount included') : nights >= 7 ? T('week discount included') : '' };
  }
  // load the months of a stay first, so the prices come from Huurkalender
  function pricesFor(ci, co) {
    var a = parse(ci), z = parse(co), list = [];
    for (var d = new Date(a.getFullYear(), a.getMonth(), 1); d < z; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) list.push(month(d.getFullYear(), d.getMonth()).catch(function () {}));
    return Promise.all(list);
  }
  function lowest() { return Math.min.apply(null, D.seasons.map(function (s) { return s[1]; })); }
  // Huurkalender's booking form follows the site language via &lang= (gb, nl, de, es, fr)
  var HK_LANG = { en: 'gb', nl: 'nl', de: 'de', es: 'es', fr: 'fr' }[(document.documentElement.lang || 'en').slice(0, 2)] || 'gb';
  function withLang(url) {
    if (!url) return url;
    url = url.replace(/([?&])lang=[a-z]+&?/, '$1').replace(/[?&]$/, '');
    return url + (url.indexOf('?') > -1 ? '&' : '?') + 'lang=' + HK_LANG;
  }
  function bookUrl(id, a, b) {
    return withLang('https://www.huurkalender.nl/vacancy/booking/nieuw-' + id + '.html?book_start=' + a + '&book_end=' + b);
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
      // remember Huurkalender's own night prices, so the site shows what the booking form will charge
      cache[key].then(function (res) {
        Object.keys((res && res.rooms) || {}).forEach(function (id) {
          var p = res.rooms[id].prices || {};
          PRICES[id] = PRICES[id] || {};
          Object.keys(p).forEach(function (d) { PRICES[id][d] = p[d]; });
        });
      }, function () {});
      cache[key].catch(function () { delete cache[key]; });
    }
    return cache[key];
  }

  /* ---------- cards (know your dates) ---------- */
  var state = { results: {} };
  var multi = { picked: [] };
  function roomsWanted() { return $('rooms') ? +$('rooms').value : 1; }
  function renderCards() {
    var browse = !$('checkin');
    var ci = browse ? '' : $('checkin').value, co = browse ? '' : $('checkout').value, g = browse ? 2 : +$('guests').value;
    var nights = ci && co ? Math.round((parse(co) - parse(ci)) / 864e5) : 0;
    $('cards').innerHTML = '';
    D.rooms.forEach(function (room, idx) {
      var res = state.results[room.id], el_state = '';
      var badge = '<span class="badge">' + T('Choose your dates') + '</span>';
      var cta = '<a class="btn btn-soft" href="#dates">' + T('Choose dates') + '</a>';
      var price = '<small class="price-note">' + T('Price on the next step') + '</small>';
      if (browse) {
        cta = '<a class="btn taupe" href="book.html?room=' + room.id + '#dates">' + T('Check availability') + '</a>';
        price = '';
      }
      if (browse) badge = '';
      else if (res === 'loading') badge = '<span class="badge">' + T('Checking…') + '</span>';
      else if (res && res.available) {
        badge = '<span class="badge ok"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' + T('Available for your dates') + '</span>';
        cta = '<a class="btn taupe" href="' + (res.booking_url ? withLang(res.booking_url) : bookUrl(room.id, ci, co)) + '">' + T('Book now') + '</a>';
        if (roomsWanted() > 1) {
          var on = multi.picked.indexOf(room.id) > -1;
          cta = '<button class="btn ' + (on ? 'taupe' : 'btn-soft') + ' pick-btn" type="button" aria-pressed="' + on + '">' + (on ? '&#10003; ' + T('Selected') : T('Select this apartment')) + '</button>';
        }
        var p = perNight(parse(ci), nights, Math.ceil(g / roomsWanted()), room.id);
        price = '<span class="from">' + crc(p.avg) + ' <small class="from-pre">' + T('a night') + '</small></span><small>' + T('{n} nights, about ₡ {t} in total', { n: nights, t: p.total.toLocaleString('de-DE') }) + (p.note ? ', ' + p.note : '') + '</small>';
      } else if (res && res.error) {
        badge = '<span class="badge no"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>' + (res.error.code === 'UNAVAILABLE' ? T('Not available on these dates') : T('Not possible:') + ' ' + res.error.message) + '</span>';
        cta = '<button class="btn btn-soft rc-open" type="button">' + T('See other dates') + '</button>'; price = ''; el_state = 'is-unavailable';
      } else if (res === 'offline') {
        badge = '<span class="badge">' + T('Check on the next step') + '</span>';
        cta = '<a class="btn taupe" href="' + bookUrl(room.id, ci, co) + '">' + T('Book now') + '</a>';
      }
      var el = document.createElement('article');
      el.className = 'card' + (el_state ? ' ' + el_state : '');
      el.innerHTML =
        '<button class="photo" type="button" aria-label="' + T('Open photo gallery of {name}', { name: room.name }) + '"><img src="' + room.img + '" alt="' + room.name + '" loading="lazy">' +
        '<span class="chip"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>' + T('{n} photos', { n: photosOf(room).length }) + '</span></button>' +
        '<div class="body">' + badge + '<h3>' + room.name + '</h3><p class="sub">' + room.view + '</p>' +
        '<p class="sub room-text">' + room.text + '</p>' +
        '<p class="sub rating"><span class="stars" aria-hidden="true">&#9733;&#9733;&#9733;&#9733;&#9733;</span> ' + room.rating + '</p>' +
        '<ul class="mini">' +
        '<li><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6M3 18h18M3 21v-3M21 21v-3M6 10V7a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3M12 10V7a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/></svg>' + T('King-size bed') + '</li>' +
        '<li><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M15 14.5c3 0 5 1.8 5.5 5"/></svg>' + T('2 + 1 guests') + '</li>' +
        '<li><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16"/><path d="M4 9h5V4"/></svg>54 m&sup2;</li>' +
        '<li><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5a10 10 0 0 1 14 0M8 15.5a6 6 0 0 1 8 0"/><circle cx="12" cy="19" r="1"/></svg>' + T('Fast wifi') + '</li>' +
        '</ul>' +
        '<button class="more-btn" type="button">' + T('Show description') + '</button>' +
        '<div class="foot">' + (price ? '<div class="price">' + price + '</div>' : '') + cta + '</div></div>';
      el.querySelector('.photo').addEventListener('click', function () { openGallery(idx, 0); });
      el.querySelector('.more-btn').addEventListener('click', function () { openDetail(idx); });
      var rco = el.querySelector('.rc-open'); if (rco) rco.addEventListener('click', function () { openRoomCal(idx, ci); });
      var pk = el.querySelector('.pick-btn'); if (pk) pk.addEventListener('click', function () { togglePick(room.id); });
      $('cards').appendChild(el);
    });
  }

  function togglePick(id) {
    var i = multi.picked.indexOf(id), want = roomsWanted();
    if (i > -1) multi.picked.splice(i, 1);
    else { if (multi.picked.length >= want) multi.picked.shift(); multi.picked.push(id); }
    renderCards(); drawMultiBar();
  }
  function drawMultiBar() {
    var bar = $('multi-bar'); if (!bar) return;
    var want = roomsWanted();
    if (want < 2) { bar.hidden = true; return; }
    var free = D.rooms.filter(function (r) { var x = state.results[r.id]; return x && x.available; });
    multi.picked = multi.picked.filter(function (id) { return free.some(function (r) { return r.id === id; }); });
    bar.hidden = false;
    var names = multi.picked.map(function (id) { return D.rooms.filter(function (r) { return r.id === id; })[0].name; });
    $('multi-t').textContent = T('{n} of {want} apartments selected', { n: multi.picked.length, want: want }) + (names.length ? ': ' + names.join(' + ') : '');
    $('multi-s').textContent = free.length < want ? T('Only {n} apartments are free on these dates. Choose other dates or fewer apartments.', { n: free.length }) : multi.picked.length < want ? T('Click Select this apartment on the cards below.') : T('Ready. You book each apartment in its own short form.');
    var ok = multi.picked.length === want;
    $('multi-book').setAttribute('aria-disabled', ok ? 'false' : 'true');
    $('multi-book').textContent = T('Book {n} apartments', { n: want });
  }
  function openMultiBook() {
    var want = roomsWanted();
    if (multi.picked.length !== want) return;
    var ci = $('checkin').value, co = $('checkout').value, g = +$('guests').value;
    var m = $('multibook');
    if (!m) {
      m = document.createElement('div'); m.className = 'modal'; m.id = 'multibook'; m.hidden = true;
      m.innerHTML = '<div class="sheet mb-sheet" role="dialog" aria-modal="true" aria-labelledby="mb-title"><div class="rc-top"><div><h3 id="mb-title"></h3><p class="muted" id="mb-sub"></p></div><button class="close" type="button" data-close aria-label="' + T('Close') + '">&times;</button></div><ol class="mb-steps" id="mb-steps"></ol><div class="mb-alt" id="mb-alt"></div></div>';
      document.body.appendChild(m);
      m.addEventListener('click', function (ev) {
        if (ev.target === m || ev.target.closest('[data-close]')) { hide(m); return; }
        var a = ev.target.closest('.mb-go'); if (a) a.closest('li').classList.add('done');
      });
      m.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') hide(m); });
    }
    var names = [];
    $('mb-title').textContent = T('Book {n} apartments', { n: want });
    $('mb-sub').textContent = T('Arrive {a}, leave {b}', { a: nice(parse(ci)), b: nice(parse(co)) }) + ' · ' + T('{n} guests', { n: g }) + '. ' + T('Our booking system takes one apartment per form, so you fill in a short form for each apartment. Each one opens in a new tab.');
    $('mb-steps').innerHTML = multi.picked.map(function (id, i) {
      var r = D.rooms.filter(function (x) { return x.id === id; })[0]; names.push(r.name);
      return '<li><span class="mb-num">' + (i + 1) + '</span><div class="mb-txt"><b>' + r.name + '</b><span>' + r.view + '</span></div>' +
        '<a class="btn taupe mb-go" target="_blank" rel="noopener" href="' + bookUrl(id, ci, co) + '">' + T('Book {room}', { room: r.name }) + '</a><span class="mb-done">&#10003; ' + T('Opened') + '</span></li>';
    }).join('');
    var msg = T('Hi Jan, I would like to book {rooms} from {a} to {b} for {n} guests.', { rooms: names.join(' + '), a: nice(parse(ci)), b: nice(parse(co)), n: g });
    $('mb-alt').innerHTML = T('Prefer one message?') + ' <a class="link" target="_blank" rel="noopener" href="https://wa.me/50685833526?text=' + encodeURIComponent(msg) + '">' + T('Send Jan your request on WhatsApp') + '</a>';
    show(m);
  }

  function search(ev) {
    if (ev) ev.preventDefault();
    var ci = $('checkin').value, co = $('checkout').value, st = $('search-status');
    if (!ci || !co || co <= ci) { st.innerHTML = '<span class="error">' + T('Choose a check-out date after your check-in date.') + '</span>'; return; }
    if (parse(ci) < today()) { st.innerHTML = '<span class="error">' + T('Choose a check-in date from today.') + '</span>'; return; }
    st.textContent = T('Checking availability…');
    D.rooms.forEach(function (r) { state.results[r.id] = 'loading'; });
    renderCards();
    Promise.all(D.rooms.map(function (r) {
      return check(r.id, ci, co).then(function (j) { state.results[r.id] = j; }, function () { state.results[r.id] = 'offline'; });
    }).concat([pricesFor(ci, co)])).then(function () {
      var free = D.rooms.filter(function (r) { var x = state.results[r.id]; return x && x.available; }).length;
      var off = D.rooms.some(function (r) { return state.results[r.id] === 'offline'; });
      st.textContent = off ? T('Live availability could not be loaded. You can still continue: availability is checked on the next step.')
        : free ? T('{free} of {all} apartments are free from {a} to {b}.', { free: free, all: D.rooms.length, a: nice(parse(ci)), b: nice(parse(co)) })
        : T('No apartment is free on these dates. Try the calendar below to find other dates.');
      renderCards(); drawMultiBar();
    });
  }

  /* ---------- month overview ---------- */
  var ov = { y: 0, m: 0, nights: {}, sel: null, ro: false, data: {} };
  var MIN_NIGHTS = 2;
  function ym(y, m) { return y + '-' + String(m + 1).padStart(2, '0'); }
  // is the night starting on this date free? unknown months count as free (Huurkalender checks again on the next step)
  function nightFree(id, key) {
    var res = ov.data[key.slice(0, 7)];
    if (!res || ov.failed) return true;
    var info = (res.rooms || {})[id] || {};
    return (info.booked || []).indexOf(key) < 0;
  }
  function loadMonth() {
    var dim = new Date(ov.y, ov.m + 1, 0).getDate();
    $('month-label').textContent = MONTHS[ov.m] + ' ' + ov.y;
    ov.nights = {}; ov.marks = {}; ov.failed = false;
    drawOverview(true);
    var token = ov.y * 12 + ov.m;
    month(ov.y, ov.m).then(function (res) {
      if (token !== ov.y * 12 + ov.m) return;
      ov.data[ym(ov.y, ov.m)] = res;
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
        if (date < t) { cls += ' past'; label += ', ' + T('past'); }
        else if (loading) { cls += ' loading'; }
        else if (ov.failed) { cls += ' unknown'; label += ', ' + T('unknown'); }
        else if (!ov.nights[room.id][d]) { cls += ' booked'; if (ov.marks && ov.marks[room.id] && ov.marks[room.id][d] === 'a') cls += ' arrive'; label += ', ' + T('booked'); }
        else { if (ov.marks && ov.marks[room.id] && ov.marks[room.id][d] === 'm') cls += ' depart'; label += ', ' + T('free'); }
        var k = iso(date), s = ov.sel;
        if (s && s.id === room.id) {
          if (k === s.a && !s.z) cls += ' sel sel-in';
          else if (s.z && k >= s.a && k < s.z) cls += ' sel' + (k === s.a ? ' sel-in' : '');
          else if (s.z && k === s.z) cls += ' sel-out';
        }
        h += ov.ro ? '<span class="' + cls + '" role="img" aria-label="' + label + '"></span>' : '<button type="button" class="' + cls + '" data-id="' + room.id + '" data-d="' + d + '" aria-label="' + label + '"></button>';
      }
      h += '</div></div>';
    });
    $('overview').innerHTML = h;
    if ($('ov-note')) $('ov-note').hidden = !ov.failed;
    if (ov.failed && $('sum-e')) $('sum-e').textContent = T('Live availability could not be loaded right now. You can still choose nights: they are checked on the next step.');
  }
  // fits a departure day to the rules: at least MIN_NIGHTS, and it ends where the next booked night starts
  function fitStay(free, a, k) {
    var target = k, note = '';
    if (Math.round((parse(k) - parse(a)) / 864e5) < MIN_NIGHTS) {
      target = iso(addDays(parse(a), MIN_NIGHTS));
      note = T('The minimum stay is {n} nights, so we chose {date} as your departure day.', { n: MIN_NIGHTS, date: nice(parse(target)) });
    }
    for (var x = parse(a); x < parse(target); x = addDays(x, 1)) {
      if (!free(iso(x))) {
        var n = Math.round((x - parse(a)) / 864e5);
        if (n >= MIN_NIGHTS) return { z: iso(x), note: T('The night of {date} is already booked, so your stay now ends on {date}.', { date: nice(x) }) };
        return { err: T('From {date} only {n} night is free, and the minimum stay is {min} nights. Choose another arrival day.', { date: nice(parse(a)), n: n, min: MIN_NIGHTS }) };
      }
    }
    return { z: target, note: note };
  }
  function bookedMsg(k) { return T('{date} is already booked. Choose a green day to arrive.', { date: nice(parse(k)) }); }

  function pickNight(id, d) {
    var date = new Date(ov.y, ov.m, d), k = iso(date), err = $('sum-e'), s = ov.sel;
    err.textContent = ''; err.className = 'error';
    if (date < today()) return;
    var same = s && s.id === id;
    if (same && k === s.a) { ov.sel = null; drawOverview(false); summarize(); return; }
    if (same && !s.z && k > s.a) {
      var r = fitStay(function (x) { return nightFree(id, x); }, s.a, k);
      if (r.err) { ov.sel = null; drawOverview(false); summarize(); err.textContent = r.err; return; }
      s.z = r.z;
      drawOverview(false); summarize();
      if (r.note) { err.className = 'note'; err.textContent = r.note; }
      return;
    }
    // a new arrival day (keeps the departure when it still fits)
    if (!nightFree(id, k)) { err.textContent = bookedMsg(k); return; }
    var keep = same && s.z && s.z > k && Math.round((parse(s.z) - parse(k)) / 864e5) >= MIN_NIGHTS;
    if (keep) for (var y = parse(k); y < parse(s.z); y = addDays(y, 1)) if (!nightFree(id, iso(y))) { keep = false; break; }
    ov.sel = { id: id, a: k, z: keep ? s.z : null };
    drawOverview(false);
    summarize();
  }
  function summarize() {
    var s = ov.sel, link = $('sum-book');
    if (!s) {
      $('sum-t').textContent = T('No dates selected yet'); $('sum-s').textContent = T('Click your arrival day, then your departure day.');
      link.href = '#flexible'; link.setAttribute('aria-disabled', 'true'); return;
    }
    var room = D.rooms.filter(function (r) { return r.id === s.id; })[0];
    if (!s.z) {
      $('sum-t').textContent = T('{room}, arrive {date}', { room: room.name, date: nice(parse(s.a)) });
      $('sum-s').textContent = T('Now click your departure day. The minimum stay is {n} nights.', { n: MIN_NIGHTS }); $('sum-e').className = $('sum-e').className || 'error';
      link.href = '#flexible'; link.setAttribute('aria-disabled', 'true');
      return;
    }
    var n = Math.round((parse(s.z) - parse(s.a)) / 864e5);
    $('sum-t').textContent = T('{room}, {n} nights', { room: room.name, n: n });
    var showPrice = function () {
      var p = perNight(parse(s.a), n, 2, s.id);
      $('sum-s').textContent = T('Arrive {a}, leave {b}. About ₡ {p} a night for 2 guests', { a: nice(parse(s.a)), b: nice(parse(s.z)), p: p.avg.toLocaleString('de-DE') }) + (p.note ? ', ' + p.note : '') + '. ' + T('Exact price on the next step.');
    };
    showPrice();
    pricesFor(s.a, s.z).then(function () { if (ov.sel === s) showPrice(); });
    link.href = bookUrl(room.id, s.a, s.z);
    link.removeAttribute('aria-disabled');
    check(room.id, s.a, s.z).then(function (j) {
      if (j && !j.available && j.error) $('sum-e').textContent = j.error.code === 'UNAVAILABLE' ? T('These dates cannot be booked together. Try other dates.') : j.error.message;
    }, function () {});
  }

  /* ---------- pop-ups ---------- */
  var g = { room: 0, i: 0 }, lastFocus = null;
  function show(m) { lastFocus = document.activeElement; m.hidden = false; var c = m.querySelector('[data-close]'); if (c) c.focus(); document.body.style.overflow = 'hidden'; }
  function hide(m) { m.hidden = true; document.body.style.overflow = ''; if (lastFocus) lastFocus.focus(); }
  // each apartment has its own photos; D.photos is only a fallback
  function photosOf(r) { return (r && r.photos && r.photos.length) ? r.photos : D.photos; }
  function drawGallery() {
    var P = photosOf(D.rooms[g.room]), p = P[g.i];
    $('g-name').textContent = D.rooms[g.room].name;
    $('g-count').textContent = T(p.label) + ' · ' + T('{i} of {n}', { i: g.i + 1, n: P.length });
    $('g-img').src = p.src; $('g-img').alt = T(p.label);
    $('g-thumbs').innerHTML = P.map(function (x, i) {
      return '<button type="button" class="' + (i === g.i ? 'on' : '') + '" data-i="' + i + '" aria-label="' + x.label + '"><img src="' + x.src + '" alt=""></button>';
    }).join('');
  }
  function openGallery(room, i) { hide($('detail')); g.room = room; g.i = i; drawGallery(); show($('gallery')); }
  function openDetail(idx) {
    var r = D.rooms[idx];
    $('d-img').src = r.img; $('d-img').alt = r.name;
    $('d-name').textContent = r.name;
    $('d-sub').textContent = T('1 bedroom · 2 guests + extra bed') + ' · ' + r.view + ' · ' + r.rating;
    $('d-view').textContent = r.view;
    $('d-gal').onclick = function () { openGallery(idx, 0); };
    if ($('checkin')) $('d-book').onclick = function () { hide($('detail')); };
    else $('d-book').href = 'book.html?room=' + r.id + '#dates';
    show($('detail'));
  }

  /* ---------- availability pop-up for one apartment ---------- */
  var rc = { idx: -1, y: 0, m: 0, a: '', z: '', step: 'a', data: {} };
  function rcModal() {
    var m = $('roomcal');
    if (m) return m;
    m = document.createElement('div');
    m.className = 'modal'; m.id = 'roomcal'; m.hidden = true;
    m.innerHTML = '<div class="sheet rc-sheet" role="dialog" aria-modal="true" aria-labelledby="rc-name">' +
      '<div class="rc-top"><div><h3 id="rc-name"></h3><p class="muted" id="rc-hint"></p></div>' +
      '<button class="close" type="button" data-close aria-label="' + T('Close') + '">&times;</button></div>' +
      '<div class="rc-steps" id="rc-steps"></div>' +
      '<div class="rc-nav"><button type="button" class="dp-nav" id="rc-prev" aria-label="' + T('Previous month') + '">&#8249;</button>' +
      '<button type="button" class="dp-nav" id="rc-next" aria-label="' + T('Next month') + '">&#8250;</button></div>' +
      '<div class="rc-months" id="rc-months"></div>' +
      '<div class="legend rc-legend"><span><i class="lg-free"></i>' + T('Free') + '</span><span><i class="lg-booked"></i>' + T('Booked') + '</span><span><i class="lg-sel"></i>' + T('Your stay') + '</span></div>' +
      '<div class="rc-foot"><div><div class="t" id="rc-t"></div><div class="error" id="rc-e" role="alert"></div></div>' +
      '<a class="btn taupe" id="rc-book" href="#" aria-disabled="true">' + T('Book now') + '</a></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (ev) {
      if (ev.target === m || ev.target.closest('[data-close]')) { hide(m); return; }
      var st = ev.target.closest('.rc-step');
      if (st && !st.disabled) { rc.step = st.dataset.step; $('rc-e').textContent = ''; rcDraw(); return; }
      var d = ev.target.closest('.rc-day');
      if (d && !d.disabled) rcPick(d.dataset.d);
    });
    m.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') hide(m); });
    m.addEventListener('mouseover', function (ev) {
      var d = ev.target.closest('.rc-day'), on = rc.step === 'z' && rc.a && d && d.dataset.d > rc.a ? d.dataset.d : '';
      m.querySelectorAll('.rc-day').forEach(function (b) { b.classList.toggle('hov', !!on && b.dataset.d > rc.a && b.dataset.d <= on); });
    });
    m.querySelector('#rc-prev').addEventListener('click', function () { var t = today(); if (rc.y === t.getFullYear() && rc.m === t.getMonth()) return; rc.m--; if (rc.m < 0) { rc.m = 11; rc.y--; } rcLoad(); });
    m.querySelector('#rc-next').addEventListener('click', function () { rc.m++; if (rc.m > 11) { rc.m = 0; rc.y++; } rcLoad(); });
    m.querySelector('#rc-book').addEventListener('click', function (ev) { if (!rc.z) { ev.preventDefault(); $('rc-e').textContent = rc.a ? T('Now click your departure day in the calendar.') : T('Click your arrival day in the calendar first.'); } });
    return m;
  }
  function rcInfo(key) {
    var res = rc.data[key.slice(0, 7)];
    if (!res) return null;
    return (res.rooms || {})[D.rooms[rc.idx].id] || {};
  }
  function rcFree(key) { var i = rcInfo(key); return !i || (i.booked || []).indexOf(key) < 0; }
  function rcLoad() {
    var y2 = rc.m === 11 ? rc.y + 1 : rc.y, m2 = (rc.m + 1) % 12;
    rcDraw();
    [[rc.y, rc.m], [y2, m2]].forEach(function (p) {
      var k = ym(p[0], p[1]);
      if (rc.data[k]) return;
      month(p[0], p[1]).then(function (res) { rc.data[k] = res; rcDraw(); }, function () { rc.data[k] = { failed: true }; rcDraw(); });
    });
    var t = today(); $('rc-prev').disabled = rc.y === t.getFullYear() && rc.m === t.getMonth();
  }
  function rcMonth(y, m) {
    var dim = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1).getDay() + 6) % 7, t = today();
    var res = rc.data[ym(y, m)];
    var h = '<div class="rc-month"><div class="dp-title">' + MONTHS[m] + ' ' + y + '</div><div class="rc-grid">';
    for (var w = 0; w < 7; w++) h += '<span class="dp-wd">' + (function (i) { var s = new Date(2026, 0, 5 + i).toLocaleDateString(LANG, { weekday: 'short' }); return (s.charAt(0).toUpperCase() + s.slice(1)).slice(0, 2); })(w) + '</span>';
    for (var i = 0; i < lead; i++) h += '<span></span>';
    for (var d = 1; d <= dim; d++) {
      var date = new Date(y, m, d), k = iso(date), cls = 'rc-day cell', dis = false;
      if (date < t) { cls += ' past'; dis = true; }
      else if (!res) cls += ' loading';
      else if (res.failed) cls += ' unknown';
      else {
        var info = (res.rooms || {})[D.rooms[rc.idx].id] || {}, mark = (info.days || {})[k] || '';
        if ((info.booked || []).indexOf(k) > -1) { cls += ' booked' + (mark === 'a' ? ' arrive' : ''); }
        else if (mark === 'm') cls += ' depart';
      }
      if (rc.a && !rc.z && k === rc.a) cls += ' sel sel-in';
      else if (rc.a && rc.z && k >= rc.a && k < rc.z) cls += ' sel' + (k === rc.a ? ' sel-in' : '');
      else if (rc.z && k === rc.z) cls += ' sel-out';
      h += '<button type="button" class="' + cls + '" data-d="' + k + '"' + (dis ? ' disabled' : '') + ' aria-label="' + nice(date) + '"><span>' + d + '</span></button>';
    }
    return h + '</div></div>';
  }
  function rcDraw() {
    var y2 = rc.m === 11 ? rc.y + 1 : rc.y, m2 = (rc.m + 1) % 12, room = D.rooms[rc.idx];
    $('rc-months').innerHTML = rcMonth(rc.y, rc.m) + rcMonth(y2, m2);
    $('rc-steps').innerHTML = rcSteps();
    $('rc-hint').textContent = rc.step === 'z' ? T('Now choose your departure date.') + ' ' + T('Minimum stay 2 nights') + '.' : rc.step === 'done' ? T('Your dates are set. Click Arrival or Departure to change them.') : T('First choose your arrival date.');
    var link = $('rc-book');
    if (rc.z) {
      var n = Math.round((parse(rc.z) - parse(rc.a)) / 864e5), p = perNight(parse(rc.a), n, 2, D.rooms[rc.idx].id);
      $('rc-t').textContent = T('Arrive {a}, leave {b}', { a: nice(parse(rc.a)), b: nice(parse(rc.z)) }) + ' · ' + T('{n} nights', { n: n }) + ' · ' + crc(p.avg) + ' ' + T('a night');
      link.href = bookUrl(room.id, rc.a, rc.z); link.removeAttribute('aria-disabled');
    } else {
      $('rc-t').textContent = rc.a ? T('{room}, arrive {date}', { room: room.name, date: nice(parse(rc.a)) }) : T('No dates selected yet');
      link.href = '#'; link.setAttribute('aria-disabled', 'true');
    }
  }
  // two clear steps: first the arrival date, then the departure date; click a step box to change it
  function rcPick(k) {
    var e = $('rc-e'); e.textContent = ''; e.className = 'error';
    if (k === rc.a) { rc.a = ''; rc.z = ''; rc.step = 'a'; rcDraw(); return; }
    if (rc.step === 'z' && rc.a && k > rc.a) {
      var r = fitStay(rcFree, rc.a, k);
      if (r.err) { rc.a = ''; rc.z = ''; rc.step = 'a'; rcDraw(); e.textContent = r.err; return; }
      rc.z = r.z; rc.step = 'done';
      rcDraw();
      if (r.note) { e.className = 'note'; e.textContent = r.note; }
      return;
    }
    if (!rcFree(k)) { e.textContent = bookedMsg(k); return; }
    var keep = rc.z && rc.z > k && Math.round((parse(rc.z) - parse(k)) / 864e5) >= MIN_NIGHTS;
    if (keep) for (var y = parse(k); y < parse(rc.z); y = addDays(y, 1)) if (!rcFree(iso(y))) { keep = false; break; }
    rc.a = k; if (!keep) rc.z = '';
    rc.step = rc.z ? 'done' : 'z';
    rcDraw();
  }
  function rcSteps() {
    var box = function (key, label, val) {
      var on = rc.step === key || (key === 'a' && !rc.a);
      return '<button type="button" class="rc-step' + (on ? ' on' : '') + '" data-step="' + key + '"' + (key === 'z' && !rc.a ? ' disabled' : '') + '>' +
        '<small>' + label + '</small><span>' + (val ? nice(parse(val)) : T('Choose a date')) + '</span></button>';
    };
    return box('a', T('Arrival'), rc.a) + '<span class="rc-arrow" aria-hidden="true">&#8594;</span>' + box('z', T('Departure'), rc.z);
  }
  function openRoomCal(idx, start) {
    var m = rcModal(), base = start ? parse(start) : today();
    if (rc.idx !== idx) { rc.a = ''; rc.z = ''; }
    rc.step = rc.a && rc.z ? 'done' : rc.a ? 'z' : 'a';
    rc.idx = idx; rc.y = base.getFullYear(); rc.m = base.getMonth();
    $('rc-name').textContent = T('When is {room} free?', { room: D.rooms[idx].name });
    $('rc-e').textContent = '';
    rcLoad(); show(m);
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
    ['checkin', 'checkout'].forEach(function (k) { $(k).addEventListener('change', function () { search(); }); });
    // guests and apartments keep each other sensible: at most 3 guests per apartment
    $('guests').addEventListener('change', function () {
      var need = Math.ceil(+$('guests').value / 3);
      if ($('rooms') && +$('rooms').value < need) $('rooms').value = String(Math.min(3, need));
      multi.picked = []; renderCards(); drawMultiBar();
    });
    if ($('rooms')) $('rooms').addEventListener('change', function () {
      var max = +$('rooms').value * 3;
      if (+$('guests').value > max) $('guests').value = String(max);
      multi.picked = []; renderCards(); drawMultiBar();
    });
    if ($('multi-book')) $('multi-book').addEventListener('click', function () {
      if (multi.picked.length !== roomsWanted()) { $('multi-s').textContent = T('Click Select this apartment on the cards below.'); return; }
      openMultiBook();
    });
    renderCards();
    search();
  }
  if ($('gallery')) {
    $('g-prev').addEventListener('click', function () { var n = photosOf(D.rooms[g.room]).length; g.i = (g.i + n - 1) % n; drawGallery(); });
    $('g-next').addEventListener('click', function () { g.i = (g.i + 1) % photosOf(D.rooms[g.room]).length; drawGallery(); });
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
  if ($('cards') && !$('search')) renderCards();
  if ($('overview')) {
    ov.ro = $('overview').hasAttribute('data-view-only');
    if (!ov.ro) {
      $('overview').addEventListener('click', function (ev) { var b = ev.target.closest('.cell'); if (b) pickNight(+b.dataset.id, +b.dataset.d); });
      $('sum-book').addEventListener('click', function (ev) { if (!ov.sel || !ov.sel.z) { ev.preventDefault(); $('sum-e').textContent = ov.sel ? T('Now click your departure day in the calendar.') : T('Click your arrival day in the calendar first.'); } });
    }
    $('prev').addEventListener('click', function () {
      if (ov.y === t.getFullYear() && ov.m === t.getMonth()) return;
      ov.m--; if (ov.m < 0) { ov.m = 11; ov.y--; } if ($('sum-e')) $('sum-e').textContent = ''; loadMonth();
    });
    $('next').addEventListener('click', function () { ov.m++; if (ov.m > 11) { ov.m = 0; ov.y++; } if ($('sum-e')) $('sum-e').textContent = ''; loadMonth(); });
    ov.y = t.getFullYear(); ov.m = t.getMonth();
    loadMonth();
  }
  var room = new URLSearchParams(location.search).get('room');
  if (room && $('detail') && $('checkin') && location.hash !== '#dates') { var i = D.rooms.findIndex(function (r) { return String(r.id) === room; }); if (i >= 0) openDetail(i); }
})();
