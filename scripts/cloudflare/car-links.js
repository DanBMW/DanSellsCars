/* Cloudflare build only: build.mjs inlines this, with the list of car pages it just built, into stock.html and
 * finder/index.html. GitHub Pages has no /cars/<REG>/ pages, so it never gets this file and its pages are unchanged.
 * Links each stock card and Finder result to its own car page when there is one; a car with no page (a car from another
 * site, a brand new car, one that arrived since the last build) keeps exactly what it had. */
(function () {
  var P = window.DS_CAR_PAGES; if (!P || !P.length) return;
  var S = {}; for (var i = 0; i < P.length; i++) S[P[i]] = 1;
  function url(r) { r = String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return S[r] ? '/cars/' + r + '/' : null; }
  function link(u, cls, text) { var a = document.createElement('a'); a.className = cls; a.href = u; a.textContent = text;
    /* the Finder card opens its overlay on click/Enter; a tap on the link should only follow the link */
    a.addEventListener('click', function (e) { e.stopPropagation(); }); a.addEventListener('keydown', function (e) { e.stopPropagation(); });
    return a; }
  function stock() {
    var cards = document.querySelectorAll('article.sl-card:not([data-cp])');
    for (var i = 0; i < cards.length; i++) { var c = cards[i]; c.setAttribute('data-cp', '');
      var h = c.querySelector('[data-aos-reg]'), u = h && url(h.getAttribute('data-aos-reg'));
      if (!u) { var m = c.querySelector('.sl-meta'); if (m) u = url((m.textContent.split('\u00b7')[1] || '').trim()); }
      var act = c.querySelector('.sl-actions'); if (!u || !act) continue;
      act.insertBefore(link(u, 'sl-sec sl-page', 'Car details'), act.children[1] || null); }
  }
  function finder() {
    var cards = document.querySelectorAll('#cards li.car:not([data-cp])');
    for (var i = 0; i < cards.length; i++) { var li = cards[i]; li.setAttribute('data-cp', '');
      var u = url(li.getAttribute('data-id')), cb = li.querySelector('.cb'); if (!u || !cb) continue;
      cb.appendChild(link(u, 'cp-link', 'Full car details \u2192')); }
    var cta = document.getElementById('dCta');
    if (cta && !cta.querySelector('.cp-link')) { var b = cta.querySelector('[data-enq]'), u2 = b && url(b.getAttribute('data-enq'));
      if (u2) cta.appendChild(link(u2, 'cp-link', 'Open this car\u2019s own page \u2192')); }
  }
  var st = document.createElement('style');
  st.textContent = '.cp-link{display:inline-block;margin-top:10px;font-weight:600;text-decoration:underline;text-underline-offset:3px;color:inherit}';
  document.head.appendChild(st);
  var queued = false;
  function run() { queued = false; stock(); finder(); }
  function soon() { if (!queued) { queued = true; (window.requestAnimationFrame || setTimeout)(run); } }
  new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
