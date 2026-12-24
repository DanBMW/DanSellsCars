/* Live lease deals strip for the local area pages (bmw-deals-*.html).
   Same checks as lease-deals.html: fresh quote file, not on hold, price
   matches the quote, at least 10% off the recommended OTR, and BMW FS's own
   quotes at each lease page initial rental. Shows the three biggest savings,
   one per model, at a £3,000 initial rental. Fails quietly to a plain link. */
(function(){
  var box = document.getElementById('adDeals');
  if (!box) return;
  var town = box.getAttribute('data-town') || '';
  var UP = 3000, MIN_OFF = 0.10;
  function gbp(n, dp){ return '\u00a3' + Number(n).toLocaleString('en-GB', {minimumFractionDigits: dp ? 2 : 0, maximumFractionDigits: dp ? 2 : 0}); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  Promise.all([
    fetch('lookup/new-stock-lite.json', {cache: 'no-cache'}).then(function(r){ return r.json(); }),
    fetch('lookup/new-stock-pch.json', {cache: 'no-cache'}).then(function(r){ return r.json(); })
  ]).then(function(a){
    var lite = a[0], pch = a[1], now = Date.now();
    var cars = Array.isArray(lite) ? lite : (lite.cars || lite.items || []);
    var n = document.getElementById('adNew');
    if (n && cars.length) n.textContent = cars.length;
    if (!pch || !pch.deals || !(now - Date.parse(pch.generated_at) < 3 * 864e5)) throw 0;
    var out = [], seen = {};
    cars.forEach(function(c){
      var q = pch.deals[c.order_number];
      if (!q || String(c.on_hold) === 'True' || c.on_hold === true) return;
      if (!(Date.parse(q.valid_to) > now) || !(q.recommended_otr > 0) || !q.options || !q.options[UP]) return;
      var price = q.otr - (q.retailer_contribution || 0) - (q.manufacturer_contribution || 0);
      if (Math.abs(price - Number(c.price_gbp)) > 1.5) return;
      var saving = q.recommended_otr - price;
      if (saving / q.recommended_otr < MIN_OFF) return;
      out.push({ c: c, q: q, saving: saving });
    });
    out.sort(function(x, y){ return y.saving - x.saving; });
    var top = out.filter(function(d){ var k = d.c.description; if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 3);
    if (!top.length) throw 0;
    var cnt = document.getElementById('adLease');
    if (cnt) cnt.textContent = out.length;
    box.innerHTML = top.map(function(d){
      var c = d.c, q = d.q;
      return '<a class="ad-card" href="lease-deals.html">'
        + (c.image ? '<img loading="lazy" alt="' + esc(c.colour + ' ' + c.range) + '" src="' + esc(c.image) + '"/>' : '')
        + '<span class="ad-off">' + gbp(Math.round(d.saving)) + ' off</span>'
        + '<b>' + esc(c.range) + '</b>'
        + '<span class="ad-m">' + gbp(q.options[UP].monthly, 1) + ' a month inc. VAT</span>'
        + '<small>' + gbp(UP) + ' initial rental, ' + q.term_months + ' months, ' + Number(q.annual_mileage).toLocaleString('en-GB') + ' miles a year. BMW Financial Services Contract Hire, subject to status.</small>'
        + '</a>';
    }).join('');
    if (window.gtag) gtag('event', 'area_deals_shown', {town: town});
  }).catch(function(){
    box.innerHTML = '<p class="ad-fallback"><b>Ask me what&rsquo;s on offer.</b> Offers change regularly and not every opportunity appears online. <a href="https://wa.me/447827138197?text=' + encodeURIComponent('Hi Dan, what do you have on offer at the moment?') + '" target="_blank" rel="noopener">Ask Dan on WhatsApp</a>, <a href="#contact">contact Dan</a>, or see the <a href="lease-deals.html">lease deals page</a>.</p>';
  });
})();
