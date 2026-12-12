(function () {
  var btn = document.querySelector('.menu-toggle');
  var nav = document.getElementById('nav');
  if (btn && nav) {
    var shade = document.getElementById('nav-shade');
    var setMenu = function (open) {
      nav.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (shade) shade.hidden = !open;
      document.body.classList.toggle('menu-open', open);
      if (open) { var c = nav.querySelector('.nav-close'); if (c) c.focus(); } else btn.focus();
    };
    btn.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
    var cl = nav.querySelector('.nav-close');
    if (cl) cl.addEventListener('click', function () { setMenu(false); });
    if (shade) shade.addEventListener('click', function () { setMenu(false); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && nav.classList.contains('open')) setMenu(false); });
  }
  document.addEventListener('click', function (ev) {
    document.querySelectorAll('details.lang[open]').forEach(function (d) {
      if (!d.contains(ev.target)) d.removeAttribute('open');
    });
  });
  var rs = document.getElementById('rev-scroll');
  if (rs) {
    document.querySelectorAll('.slider-nav button').forEach(function (b) {
      b.addEventListener('click', function () { rs.scrollBy({ left: +b.dataset.dir * (rs.clientWidth * 0.9), behavior: 'smooth' }); });
    });
    rs.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowRight') rs.scrollBy({ left: rs.clientWidth * 0.9, behavior: 'smooth' });
      if (ev.key === 'ArrowLeft') rs.scrollBy({ left: -rs.clientWidth * 0.9, behavior: 'smooth' });
    });
  }
  document.querySelectorAll('.gcard').forEach(function (c) {
    var t = c.querySelector('.gc-text'), m = c.querySelector('.gc-more');
    if (t && m && t.scrollHeight > t.clientHeight + 4) {
      m.hidden = false;
      m.addEventListener('click', function () { var o = c.classList.toggle('open'); m.textContent = o ? 'Show less' : 'Read more'; });
    }
  });
})();

// activity filter
document.querySelectorAll('.filters button').forEach(function (b) {
  b.addEventListener('click', function () {
    var f = b.dataset.f;
    document.querySelectorAll('.filters button').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    document.querySelectorAll('.act').forEach(function (a) { a.hidden = f !== 'all' && a.dataset.cat !== f; });
  });
});

// home hero photo slider
(function () {
  var box = document.getElementById('hero-slides');
  if (!box) return;
  var n = box.children.length, cnt = document.getElementById('hs-count');
  var cur = function () { return Math.round(box.scrollLeft / box.clientWidth); };
  var go = function (i) { i = (i + n) % n; box.scrollTo({ left: i * box.clientWidth, behavior: 'smooth' }); };
  document.getElementById('hs-prev').addEventListener('click', function () { go(cur() - 1); });
  document.getElementById('hs-next').addEventListener('click', function () { go(cur() + 1); });
  box.addEventListener('scroll', function () { cnt.textContent = (cur() + 1) + ' / ' + n; });
  box.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(cur() + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur() - 1); }
  });
})();
