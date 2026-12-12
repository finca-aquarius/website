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
    var navBtns = document.querySelectorAll('.slider-nav button');
    var edge = function () {
      navBtns.forEach(function (b) {
        b.disabled = +b.dataset.dir < 0 ? rs.scrollLeft < 10 : rs.scrollLeft + rs.clientWidth > rs.scrollWidth - 10;
      });
    };
    rs.addEventListener('scroll', edge); window.addEventListener('resize', edge); edge();
  }
  document.querySelectorAll('.gcard').forEach(function (c) {
    var t = c.querySelector('.gc-text'), m = c.querySelector('.gc-more');
    if (t && m && t.scrollHeight > t.clientHeight + 4) {
      m.hidden = false;
      m.addEventListener('click', function () { var o = c.classList.toggle('open'); m.setAttribute('aria-expanded', o); m.setAttribute('aria-label', o ? 'Show less' : 'Read more'); });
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

