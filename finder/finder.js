/* Dan Sells Finder: requirements, ranked matches, car detail, lead hand off and the tracker.
   Reads the same stock files as SwipeToDrive (see loadStock). PREVIEW mode writes nothing anywhere but this browser. */
(function () {
  'use strict';
  var CFG = window.DS_FINDER || {}, M = window.ctMatch, FS = window.dsFinderScore, B = window.ctBrand || { cleanCar: function (c) { return c; }, cleanDesc: function () { return []; } };
  var BASE = CFG.DATA_BASE || '..', WA = CFG.DAN_WA || '447827138197';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var gbp = function (n) { return '\u00a3' + Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 }); };
  var gbp2 = function (n) { return '\u00a3' + Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }

  /* ---------- requirements ---------- */
  var DEF = { budget_type: 'monthly', monthly_gbp: 450, cash_gbp: 30000, flexible: false, body: [], body_must: false, fuel: [], fuel_must: false,
    models: [], models_must: false, specs: [], specs_must: [], year_from: 0, max_miles: 0, new_used: 'either', deposit_gbp: null };
  var R = Object.assign({}, DEF, store('dsf_req_v1') || {});
  function fromQuery() { try { var q = new URLSearchParams(location.search).get('s'); if (q) { R = Object.assign({}, DEF, JSON.parse(decodeURIComponent(escape(atob(q))))); return true; } } catch (e) {} return false; }
  var fromLink = fromQuery();
  /* the requirement set the scorer sees (the flexible tick drops the budget) */
  function req() { var r = Object.assign({}, R); if (r.flexible) { r.monthly_gbp = 0; r.cash_gbp = 0; } if (r.budget_type === 'cash') r.monthly_gbp = 0; else r.cash_gbp = 0; return r; }
  function saveR() { store('dsf_req_v1', R); }

  var BODIES = [['suv', 'SUV'], ['hatchback', 'Hatchback'], ['saloon', 'Saloon'], ['estate', 'Estate'], ['coupe', 'Coup\u00e9 or convertible'], ['mpv', 'MPV']];
  var FUELS = [['electric', 'Electric'], ['phev', 'Plug in hybrid'], ['hybrid', 'Hybrid'], ['petrol', 'Petrol'], ['diesel', 'Diesel']];
  var TOP_SPECS = ['feat:heated', 'sp:carplay', 'feat:revcam', 'feat:pano', 'feat:hud', 'feat:acc', 'sp:leather', 'feat:sound', 'trim:M Sport', 'feat:xdrive', 'feat:towbar', 'sp:wireless'];

  /* ---------- data: the same files SwipeToDrive reads ---------- */
  var S = { cars: [], generated: '', ready: false, shown: 12, list: [], last: null };
  function getJSON(u) { return fetch(BASE + '/' + u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function loadStock() {
    var used = getJSON('lookup/std-stock.json').catch(function () { return getJSON('lookup/stock.json'); }).then(function (d) {
      S.generated = d.generated_at;
      return Object.keys(d.cars).map(function (k) { var c = B.cleanCar(d.cars[k]); c.kind = 'used'; if (!c.series) c.series = M.seriesOf(c); var y = M.carYear(c); if (y) c.year = y; c.id = c.reg; return c; })
        .filter(function (c) { return (!c.status || c.status === 'in_stock') && !c.removed_at; }); });
    var ns = getJSON('lookup/new-stock-lite.json').then(function (d) {
      var cars = (d.cars || []).filter(function (c) { return c.order_number && !c.on_hold && c.price_gbp; }).map(M.fromNewStock);
      return getJSON('lookup/new-stock-quotes.json').catch(function () { return null; }).then(function (q) { M.applyLenderQuotes(cars, q, window.dsFin); })
        .then(function () { return getJSON('lookup/new-offers.json').catch(function () { return null; }); }).then(function (o) { if (o && M.applyOffers) M.applyOffers(cars, o); return cars; }); }).catch(function () { return []; });
    var det = getJSON('automation/car-details.json').then(function (d) { window.ctDetails = d; }).catch(function () { window.ctDetails = null; });
    var arr = getJSON('automation/stock-arrivals.json').catch(function () { return null; });
    getJSON('automation/car-descriptions.json').then(function (d) { window.ctDesc = d; }).catch(function () {});
    var lad = getJSON('automation/stock-finance-ladder.json').then(function (d) { LAD = d || {}; }).catch(function () { LAD = {}; });
    return Promise.all([used, ns, det, arr, lad]).then(function (a) { a[0].forEach(function (c) { c._fin0 = c.finance; }); S.cars = a[0].concat(a[1]); applyDeposit(true); if (a[3] && M.stampArrivals) M.stampArrivals(a[0], a[3]); M.stampEstimates(S.cars); S.ready = true; });
  }

  /* ---------- requirement UI ---------- */
  function chip(label, k, v, state, extra) { return '<button type="button" class="chip" data-k="' + k + '" data-v="' + esc(v) + '" data-s="' + state + '" aria-pressed="' + (state > 0) + '">' + esc(label) + (extra ? ' <small>' + extra + '</small>' : '') + '</button>'; }
  function seriesCounts() { var n = {}; S.cars.forEach(function (c) { var s = M.seriesOf(c); if (s) n[s] = (n[s] || 0) + 1; }); return n; }
  function seriesSort(a, b) { var o = function (s) { var m = /^(\d) Series$/.exec(s); if (m) return 'a' + m[1]; m = /^i(\d)$/.exec(s); if (m) return 'b' + m[1]; m = /^X(\d)$/.exec(s); if (m) return 'c' + m[1]; return 'd' + s; }; return o(a) < o(b) ? -1 : 1; }
  /* Mobile friendly caps: the model and spec lists show about two rows, plus anything picked, until Show all is tapped */
  var showAll = { models: false, specs: false };
  function capChips(box, btn, key, label) {
    var chips = $$('.chip', box); chips.forEach(function (c) { c.hidden = false; });
    if (!chips.length || box.offsetParent === null) { btn.hidden = true; return; }
    var tops = []; chips.forEach(function (c) { if (tops.indexOf(c.offsetTop) === -1) tops.push(c.offsetTop); });
    tops.sort(function (a, b) { return a - b; });
    if (tops.length <= 2) { btn.hidden = true; return; }
    btn.hidden = false;
    var limit = tops[1], extra = 0;
    if (!showAll[key]) chips.forEach(function (c) { if (c.offsetTop > limit && c.dataset.s === '0') { c.hidden = true; extra++; } });
    else extra = 0;
    btn.textContent = showAll[key] ? 'Show fewer ' + label : 'Show all ' + label + ' (' + chips.length + ')';
    btn.setAttribute('aria-expanded', String(!!showAll[key]));
  }
  function caps() { capChips($('#modelChips'), $('#moreModels'), 'models', 'models'); capChips($('#specChips'), $('#moreSpecs'), 'specs', 'specs'); }
  function drawReq() {
    $$('.seg button').forEach(function (b) { b.setAttribute('aria-pressed', String(R[b.dataset.k] === b.dataset.v)); });
    $('#budgetMonthly').hidden = R.budget_type !== 'monthly'; $('#budgetCash').hidden = R.budget_type !== 'cash';
    $('#monthly').value = R.monthly_gbp; $('#monthlyOut').textContent = gbp(R.monthly_gbp); $('#cash').value = R.cash_gbp; $('#cashOut').textContent = gbp(R.cash_gbp);
    $('#noBudget').checked = !!R.flexible; $('#budgetMonthly').style.opacity = $('#budgetCash').style.opacity = R.flexible ? .4 : 1;
    $('#bodyChips').innerHTML = BODIES.map(function (b) { return chip(b[1], 'body', b[0], R.body.indexOf(b[0]) !== -1 ? 1 : 0); }).join('');
    $('#fuelChips').innerHTML = FUELS.map(function (f) { return chip(f[1], 'fuel', f[0], R.fuel.indexOf(f[0]) !== -1 ? 1 : 0); }).join('');
    var sc = seriesCounts(), ser = Object.keys(sc).sort(seriesSort);
    R.models.forEach(function (m) { if (ser.indexOf(m) === -1) ser.push(m); });
    $('#modelChips').innerHTML = ser.length ? ser.map(function (s) { return chip(s, 'models', s, R.models.indexOf(s) !== -1 ? 1 : 0, sc[s] || ''); }).join('') : '<span class="hint">Loading models</span>';
    var specs = TOP_SPECS.concat(M.specOptions().map(function (o) { return o.key; }).filter(function (k) { return TOP_SPECS.indexOf(k) === -1; }));
    R.specs.forEach(function (k) { if (specs.indexOf(k) === -1) specs.push(k); });
    $('#specChips').innerHTML = specs.map(function (k) { return chip(FS.specLabel(k), 'specs', k, R.specs_must.indexOf(k) !== -1 ? 2 : R.specs.indexOf(k) !== -1 ? 1 : 0); }).join('');
    caps();
    $('#bodyMust').checked = !!R.body_must; $('#fuelMust').checked = !!R.fuel_must; $('#modelMust').checked = !!R.models_must;
    var ys = $('#yearFrom'); if (ys.options.length < 3) { var y0 = new Date().getFullYear(); for (var y = y0; y >= y0 - 9; y--) ys.insertAdjacentHTML('beforeend', '<option value="' + y + '">' + y + ' or newer</option>'); }
    ys.value = R.year_from || ''; $('#maxMiles').value = R.max_miles || ''; $('#deposit').value = R.deposit_gbp != null ? R.deposit_gbp : '';
    liveCount();
  }
  function liveCount() {
    if (!S.ready) { $('#goText').innerHTML = 'Show my matches'; return; }
    setTimeout(placeFab, 0);
    var r = rankNow(), n = r.list.length, strong = r.list.filter(function (x) { return x.s.pct == null || x.s.pct >= 80; }).length;
    $('#goText').innerHTML = n ? 'Show my <b>' + n + '</b> match' + (n === 1 ? '' : 'es') + (FS.setCount(req()) ? '<span class="sub2">' + strong + ' at 80% or more</span>' : '') : 'No exact matches yet, see what is close';
    window.dispatchEvent(new CustomEvent('dsf:req', { detail: { count: n } }));
  }
  function onChip(b) {
    var k = b.dataset.k, v = b.dataset.v, s = +b.dataset.s;
    if (k === 'specs') { var n = (s + 1) % 3; R.specs = R.specs.filter(function (x) { return x !== v; }); R.specs_must = R.specs_must.filter(function (x) { return x !== v; });
      if (n >= 1) R.specs.push(v); if (n === 2) R.specs_must.push(v); }
    else { var a = R[k], i = a.indexOf(v); if (i === -1) a.push(v); else a.splice(i, 1); }
    saveR(); drawReq();
  }
  function bindReq() {
    $('#reqForm').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (b) return onChip(b);
      var sg = e.target.closest('.seg button'); if (sg) { R[sg.dataset.k] = sg.dataset.v; saveR(); drawReq(); } });
    $('#monthly').addEventListener('input', function () { R.monthly_gbp = +this.value; R.flexible = false; $('#monthlyOut').textContent = gbp(R.monthly_gbp); $('#noBudget').checked = false; this.parentNode.style.opacity = 1; saveR(); liveCount(); });
    $('#cash').addEventListener('input', function () { R.cash_gbp = +this.value; R.flexible = false; $('#cashOut').textContent = gbp(R.cash_gbp); $('#noBudget').checked = false; this.parentNode.style.opacity = 1; saveR(); liveCount(); });
    $('#noBudget').addEventListener('change', function () { R.flexible = this.checked; saveR(); drawReq(); });
    [['#bodyMust', 'body_must'], ['#fuelMust', 'fuel_must'], ['#modelMust', 'models_must']].forEach(function (p) { $(p[0]).addEventListener('change', function () { R[p[1]] = this.checked; saveR(); liveCount(); }); });
    $('#yearFrom').addEventListener('change', function () { R.year_from = +this.value || 0; saveR(); liveCount(); });
    $('#maxMiles').addEventListener('change', function () { R.max_miles = +this.value || 0; saveR(); liveCount(); });
    $('#deposit').addEventListener('input', function () { var d = this.value.replace(/[^\d]/g, ''); if (this.value !== d) this.value = d; R.deposit_gbp = d === '' ? null : Math.min(+d, 9999999); saveR(); applyDeposit(); liveCount(); });
    $('#moreSpecs').addEventListener('click', function () { showAll.specs = !showAll.specs; caps(); });
    $('#moreModels').addEventListener('click', function () { showAll.models = !showAll.models; caps(); });
    var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { caps(); placeFab(); }, 120); });
    $('#goBtn').addEventListener('click', function () { showResults(); });
    $('#heroRevvy').addEventListener('click', function () { window.dsfRevvy && window.dsfRevvy.open('setup'); });
  }
  /* the sticky bar's real height, so the Revvy button sits above it and the form ends clear of both */
  /* one Revvy button, never floating over content: on the form it sits in the sticky bar (label only at the very top,
     a round icon once you scroll); on results it is a round icon in the sticky header beside WhatsApp Dan */
  function placeFab() { var f = $('#revvyFab'); if (!f) return; var res = document.body.classList.contains('res');
    var host = res ? $('.top-act') : $('.sticky-go'), before = res ? $('#topWa') : $('#goBtn');
    if (f.parentNode !== host) host.insertBefore(f, before);
    var ic = res || window.scrollY > 40 || window.innerWidth < 340;
    if (!ic) { f.classList.remove('ic'); ic = !fits(f); }
    if (f.classList.contains('ic') !== ic) f.classList.toggle('ic', ic); barSpace(); }
  /* the label only shows where it covers nothing: wholly inside the solid bar, with Show my matches still on one line */
  function fits(f) { var a = f.getBoundingClientRect(), b = $('.sticky-go').getBoundingClientRect(), g = $('#goBtn').getBoundingClientRect();
    return a.top >= b.top && a.bottom <= b.bottom && a.right <= g.left && g.height <= 70; }
  window.addEventListener('scroll', function () { placeFab(); }, { passive: true });
  function barSpace() { var b = $('.sticky-go'); if (b) document.documentElement.style.setProperty('--bar-h', b.offsetHeight + 'px'); }
  /* The deposit box. A used car's monthly is the lender's own at that deposit: an exact rung from
     stock-finance-ladder.json verbatim, or between rungs the lender's own line (dsfinance.js, the
     same rule stock.html keeps). Past the most the lender will take, or with no ladder for the car,
     it keeps its standard example, whose own deposit is stated in it. Blank = the standard example.
     Brand new cars keep BMW's own quote, which is on BMW's fixed deposit. */
  var LAD = {};
  function applyDeposit(quiet) { var d = R.deposit_gbp, F = window.dsFin;
    S.cars.forEach(function (c) { if (c.kind !== 'used') return; var f0 = c._fin0;
      if (d == null || !f0 || !F) { c.finance = f0; return; }
      var f = F.at(f0, LAD[c.listing_id], d);
      c.finance = f ? Object.assign({}, f0, f, { representative_example: F.repExample(f), at_deposit: true }) : f0; });
    S.rankKey = null; if (!quiet && !$('#viewRes').hidden && S.ready) showResults({ keep: true }); }
  function monthlyOf(c) { var f = M.finance(c); return f ? c.finance.monthly : null; }
  function carTitle(c) { return c.kind === 'new_stock' ? (c.description ? 'BMW ' + String(c.description).replace(/^BMW\s+/i, '') : c.model) : c.model; }
  function carMeta(c) { if (c.kind === 'new_stock') return ['Brand new', c.colour, c.fuel, c.lead_min != null ? 'Ready in ' + (c.lead_min === c.lead_max ? c.lead_min : c.lead_min + ' to ' + c.lead_max) + ' weeks' : ''].filter(Boolean).join(' \u00b7 ');
    return [c.year, c.mileage_miles != null ? Number(c.mileage_miles).toLocaleString('en-GB') + ' miles' : c.mileage, c.fuel, c.gearbox].filter(Boolean).join(' \u00b7 '); }
  /* keep the last two words together so a heading never ends on one word alone */
  function nb(t) { return esc(t).replace(/ (\S+)$/, '\u00a0$1'); }
  function img(c) { return c.image || (c.images && c.images[0]) || ''; }
  function ringHTML(p, cls) { if (p == null) return ''; var col = p >= 85 ? 'var(--good)' : p >= 65 ? 'var(--gold)' : 'var(--warn)';
    return '<div class="ring ' + (cls || '') + '" style="--p:' + p + ';--rc:' + col + '"><span>' + p + '%<small>MATCH</small></span></div>'; }
  function priceHTML(c, s) { var m = monthlyOf(c);
    var right = m ? '<span class="mo"><b>' + gbp2(m) + '</b> a month<br/><small>Representative example</small></span>' : '<span class="ask">' + (s && s.maybe ? 'May fit your monthly. Ask for a quote' : 'Ask for a quote') + '</span>';
    return '<div class="price"><b>' + (c.price_gbp ? gbp(c.price_gbp) : 'Price on request') + '</b>' + right + '</div>'; }
  function sorted(list) { var k = $('#sortBy').value, a = list.slice();
    var by = { price: function (x) { return x.car.price_gbp || 9e9; }, monthly: function (x) { return monthlyOf(x.car) || 9e9; }, miles: function (x) { return x.car.kind === 'new_stock' ? 0 : (x.car.mileage_miles == null ? 9e9 : x.car.mileage_miles); }, year: function (x) { return -(x.car.kind === 'new_stock' ? 9999 : (x.car.year || 0)); } }[k];
    if (by) a.sort(function (p, q) { return by(p) - by(q); }); return a; }
  function summary() { var r = req(), o = [];
    if (FS.hasBudget(r)) o.push(['Up to ' + (r.budget_type === 'cash' ? gbp(r.cash_gbp) : gbp(r.monthly_gbp) + ' a month'), 0]); else o.push(['Any budget', 0]);
    if (r.budget_type === 'monthly' && R.deposit_gbp != null) o.push([gbp(R.deposit_gbp) + ' deposit', 0]);
    r.body.forEach(function (b) { o.push([FS.BODY_LABEL[b], r.body_must]); }); r.fuel.forEach(function (f) { o.push([FS.FUEL_LABEL[f], r.fuel_must]); });
    r.models.forEach(function (m) { o.push([m, r.models_must]); }); r.specs.forEach(function (k) { o.push([FS.specLabel(k), r.specs_must.indexOf(k) !== -1]); });
    if (r.year_from) o.push([r.year_from + ' or newer', 1]); if (r.max_miles) o.push(['Under ' + Number(r.max_miles).toLocaleString('en-GB') + ' miles', 1]);
    if (r.new_used !== 'either') o.push([r.new_used === 'new' ? 'Brand new' : 'Used', 1]); return o; }
  /* ONE ranking for the page and Revvy: the results, the go button, the car sheet and Revvy all read this, so a car
     shows the same match % everywhere. It is recomputed only when the search or the stock changes. */
  function rankNow() { var r = req(), k = FS.searchKey(r) + '|' + S.cars.length + '|' + (R.deposit_gbp != null ? R.deposit_gbp : '');
    if (S.rankKey !== k) { S.rankRes = FS.rank(S.cars, r); S.rankKey = k; } return S.rankRes; }
  function entryFor(c) { var l = rankNow().list; for (var i = 0; i < l.length; i++) if (l[i].car === c) return l[i]; return null; }
  function showResults(opts) {
    opts = opts || {}; var y0 = window.scrollY, wasReq = !$('#viewReq').hidden; if (!S.ready) { $('#goText').textContent = 'Loading stock, one moment'; return loading.then(function () { showResults(opts); }); }
    var res = rankNow(); S.last = res; S.list = res.list; S.shown = 12;
    $('#viewReq').hidden = true; $('#viewRes').hidden = false; document.body.classList.add('res'); window.scrollTo(0, opts.keep ? y0 : 0); placeFab();
    var n = res.list.length, top = n && res.list[0].s.pct;
    var strong = res.list.filter(function (x) { return x.s.pct != null && x.s.pct >= 80; }).length, scored = FS.setCount(req()) > 0;
    $('#resTitle').textContent = !n ? 'Nothing matches every must have' : scored && strong ? strong + ' strong match' + (strong === 1 ? '' : 'es') : n + ' car' + (n === 1 ? '' : 's') + ' for you';
    $('#resSub').textContent = n ? (top != null ? 'Best match ' + top + '%. ' : '') + n + ' cars fit your must haves, ranked from ' + res.total + ' in Dan\u2019s live stock.' : 'Here is what is holding it back.';
    $('#sumChips').innerHTML = summary().map(function (x) { return '<span' + (x[1] ? ' class="m"' : '') + '>' + esc(x[0]) + '</span>'; }).join('');
    $('#sumChips').scrollLeft = 0; sumCue();
    drawCards(); drawNone(res); trackState(); newBanner();
    /* a real history entry for the results, so the phone's Back returns to the requirements rather than leaving */
    if (history.pushState) { if (wasReq && location.hash !== '#matches') history.pushState({ dsf: 'res' }, '', '#matches'); else history.replaceState(history.state, '', '#matches'); }
    window.dispatchEvent(new CustomEvent('dsf:results', { detail: res }));
  }
  function cardHTML(x, i) { var c = x.car, s = x.s, ph = img(c);
    var chips = s.why.slice(0, 4).map(function (w) { return '<span>' + esc(w) + '</span>'; }).concat(s.miss.slice(0, 2).map(function (w) { return '<span class="miss">' + esc(w) + '</span>'; }), s.notes.slice(0, 1).map(function (w) { return '<span class="u">' + esc(w) + '</span>'; })).join('');
    var badge = c.kind === 'new_stock' ? '<span class="badge new">Brand new</span>' : (M.justArrived && M.justArrived(c) ? '<span class="badge">Just arrived</span>' : '');
    return '<li class="car" data-id="' + esc(c.id || c.reg) + '" tabindex="0"><div class="ph' + (ph ? '' : ' noimg') + '"' + (ph ? ' style="background-image:url(\'' + esc(ph) + '\')"' : '') + '>' + (ph ? '' : '<span class="nophoto">Photos coming soon</span>') + badge + ringHTML(s.pct) + '<span class="rank">#' + (i + 1) + '</span></div>' +
      '<div class="cb"><h3>' + nb(carTitle(c)) + '</h3><p class="meta">' + esc(carMeta(c)) + '</p>' + priceHTML(c, s) + '<div class="why">' + chips + '</div></div></li>'; }
  function drawCards() { var l = sorted(S.list); $('#cards').innerHTML = l.slice(0, S.shown).map(cardHTML).join(''); $('#moreCars').hidden = l.length <= S.shown; checkPhotos($('#cards')); }
  // A photo address can be dead (Hedin re-process pictures) or the car not photographed yet: show words, never a blank box.
  window.dsGalCheck = function () { var g = $('#dGal'); if (g && !g.querySelector('img')) g.innerHTML = '<div class="nophoto gal">Photos coming soon</div>'; };
  function noPhoto(el) { el.classList.add('noimg'); el.style.backgroundImage = ''; if (!el.querySelector('.nophoto')) el.insertAdjacentHTML('afterbegin', '<span class="nophoto">Photos coming soon</span>'); }
  function checkPhotos(root) { root.querySelectorAll('.ph').forEach(function (el) { var m = /url\(['"]?(.*?)['"]?\)/.exec(el.style.backgroundImage || ''); if (!m) { noPhoto(el); return; } var i = new Image(); i.onerror = function () { noPhoto(el); }; i.onload = function () { if (!i.naturalWidth) noPhoto(el); }; i.src = m[1]; }); }
  function drawNone(res) { var box = $('#none'); if (res.list.length) { box.hidden = true; return; }
    var outs = Object.keys(res.out).sort(function (a, b) { return res.out[b] - res.out[a]; }).slice(0, 4);
    box.hidden = false; box.innerHTML = '<h3>Close, but not quite</h3><p>These are the things ruling cars out:</p><ul>' + outs.map(function (o) { return '<li>' + esc(o) + ' (' + res.out[o] + ' cars)</li>'; }).join('') + '</ul>' +
      '<p>Loosen one, or track this search and Dan will tell you when the right car lands. Dan can also source one for you. Dan replies within 3 hours, Tuesday to Saturday, and within 24 hours otherwise.</p>' +
      '<div class="none-act"><a class="wa-sm" target="_blank" rel="noopener" href="' + waHref(null) + '">WhatsApp Dan</a><button class="back" type="button" id="noneTrack">Track this search</button><button class="back" type="button" id="noneEdit">Change requirements</button></div>';
    $('#noneTrack').onclick = openTrack; $('#noneEdit').onclick = backToReq; }
  /* summary chips scroll sideways: a right edge fade and a More cue while there is more to see */
  function sumCue() { var el = $('#sumChips'), w = $('#sumWrap'), more = el.scrollWidth - el.clientWidth - el.scrollLeft > 4;
    w.classList.toggle('more', more); $('#sumMore').hidden = !more;
    var hidden = $$('span', el).filter(function (s) { return s.offsetLeft + s.offsetWidth > el.scrollLeft + el.clientWidth + 2; }).length;
    $('#sumMore').textContent = hidden ? '+' + hidden + ' more' : 'More'; }
  function backToReq() { if (history.state && history.state.dsf === 'res') { history.back(); return; } reqView(); if (history.replaceState) history.replaceState(null, '', location.pathname + location.search); }
  function reqView() { $('#viewRes').hidden = true; $('#viewReq').hidden = false; document.body.classList.remove('res'); drawReq(); placeFab(); }

  /* ---------- lead hand off: WhatsApp first, then a call request on WhatsApp, then the enquiry form ---------- */
  function waText(c, s) {
    if (!c) return 'Hi Dan, I have been using Dan Sells Finder. I am after ' + summary().map(function (x) { return x[0]; }).join(', ') + '. Can you help me find one?';
    var t = c.kind === 'new_stock' ? 'Hi Dan, I like the brand new ' + carTitle(c) + (c.colour ? ' in ' + c.colour : '') + ' (stock ' + c.order_number + ') on Dan Sells Finder'
      : 'Hi Dan, I like the ' + c.model + (c.year ? ' (' + c.year + ')' : '') + ', reg ' + M.normReg(c.reg) + ', on Dan Sells Finder';
    return t + (s && s.pct != null ? '. It came up as a ' + s.pct + '% match' : '') + '. Is it still available?'; }
  function waHref(c, s) { return 'https://wa.me/' + WA + '?text=' + encodeURIComponent(waText(c, s)); }
  /* Book a call: WhatsApp with a call request (Dan, 1 Dec 2026). Ends with 'Best time: ' for the customer to fill in. */
  function callText(c) { return 'Hi Dan, could you give me a call about ' + (c ? 'the ' + carTitle(c) + (c.kind !== 'new_stock' ? ', reg ' + M.normReg(c.reg) : '') : 'my search: ' + FS.searchLabel(req())) + '? Best time: '; }
  function callHref(c) { return 'https://wa.me/' + WA + '?text=' + encodeURIComponent(callText(c)); }
  var WA_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 14.1c-.2.6-1.3 1.2-1.8 1.2s-1 .3-3.4-.7a11.8 11.8 0 0 1-4.6-4.1c-.4-.5-1-1.5-1-2.8s.7-2 1-2.3a1 1 0 0 1 .7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.4c-.1.2-.3.3-.1.6a8.6 8.6 0 0 0 4.3 3.7c.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.6-.1l2 1c.3.1.5.2.5.3s.1.7-.1 1.3Z"/></svg>';
  function ctaHTML(c, s) {
    return '<a class="c-wa" target="_blank" rel="noopener" data-lead="whatsapp" href="' + waHref(c, s) + '">' + WA_SVG + 'WhatsApp Dan about this car</a>' +
      '<div class="row"><a target="_blank" rel="noopener" data-lead="call" href="' + callHref(c) + '">Book a call</a><button type="button" data-lead="enquiry" data-enq="' + esc(c.id || c.reg) + '">Send an enquiry</button></div>' +
      '<a class="c-tel" href="tel:+442082958552">Call Dan on 020 8295 8552</a>' +
      '<p class="cta-note">Dan at Hedin Ruxley BMW replies to every message personally, within 3 hours Tuesday to Saturday and within 24 hours otherwise. From purchase to handover, you&rsquo;ll deal with Dan.</p>'; }

  /* ---------- car detail ---------- */
  function findCar(id) { for (var i = 0; i < S.cars.length; i++) if ((S.cars[i].id || S.cars[i].reg) === id) return S.cars[i]; return null; }
  function openCar(id) {
    var c = findCar(id); if (!c) return; var e = entryFor(c), s = e ? e.s : FS.score(c, req()); S.open = { car: c, s: s };
    var pics = (c.images && c.images.length ? c.images : [img(c)]).filter(Boolean);
    $('#dGal').innerHTML = pics.length ? pics.slice(0, 12).map(function (u, i) { return '<img src="' + esc(u) + '" alt="' + esc(carTitle(c)) + ' photo ' + (i + 1) + '"' + (i ? ' loading="lazy"' : '') + ' onerror="this.remove();dsGalCheck()"/>'; }).join('') : ''; dsGalCheck();
    $('#dGal').hidden = !pics.length;
    $('#dTitle').innerHTML = nb(carTitle(c)); $('#dMeta').textContent = carMeta(c); $('#dRing').outerHTML = '<div id="dRing">' + ringHTML(s.pct, 'big') + '</div>';
    var m = monthlyOf(c);
    $('#dPrice').innerHTML = '<b>' + (c.price_gbp ? gbp(c.price_gbp) : 'Price on request') + '</b>' + (m ? '<span class="mo"><b>' + gbp2(m) + '</b> a month, ' + esc(c.finance.product || 'representative example') + '. See the example below.</span>' : '<span class="mo">' + (s.maybe ? 'May fit your monthly budget. ' : '') + 'Ask for a quote</span>');
    $('#dCta').innerHTML = ctaHTML(c, s);
    var rows = s.parts.map(function (p) { var w = p.max ? Math.round(100 * p.got / p.max) : 0;
      return '<tr><td><b>' + esc(p.label) + '</b>' + (p.text ? ' \u00b7 ' + esc(p.text) : '') + '<span class="bar"><i style="width:' + w + '%"></i></span></td><td>' + (Math.round(p.got * 10) / 10) + ' of ' + p.max + '</td></tr>'; });
    $('#dBreak').innerHTML = rows.length ? rows.join('') + '<tr class="tot"><td>Match</td><td>' + s.pct + '%</td></tr>' : '<tr><td>Set a budget or a must have and we will score this car against it.</td><td></td></tr>';
    $('#dNotes').innerHTML = s.notes.map(function (n) { return '<p class="note">' + esc(n) + '. Dan will check this for you.</p>'; }).join('');
    var f = [['Year', c.kind === 'new_stock' ? 'Brand new' : c.year], ['Mileage', c.kind === 'new_stock' ? 'Brand new' : (c.mileage_miles != null ? Number(c.mileage_miles).toLocaleString('en-GB') + ' miles' : c.mileage)], ['Fuel', c.fuel], ['Gearbox', c.gearbox || c.transmission], ['Body', window.dsStock.stockBodyLabel(c)], ['Colour', c.colour], ['Power', c.power], ['Seats', c.seats], ['Drive', c.drive ? String(c.drive).replace(/([a-z])([A-Z])/g, '$1 $2') : ''], ['Trim', c.trim]];
    $('#dFacts').innerHTML = f.filter(function (x) { return x[1]; }).map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('');
    var det = c.kind === 'new_stock' ? { equipment: (c.standard || []).concat(c.options || []) } : (window.ctDetails || {})[c.listing_id];
    var kit = det && det.equipment ? det.equipment.filter(function (x) { return !window.ctBrand || !window.ctBrand.BANNED.test(x); }) : [];
    $('#dKit').innerHTML = kit.length ? '<h3>Equipment</h3><ul class="kit">' + kit.slice(0, 24).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' + (kit.length > 24 ? '<p class="hint">And ' + (kit.length - 24) + ' more. Ask Dan for the full list.</p>' : '') : '';
    var about = c.kind !== 'new_stock' && window.ctDesc && window.ctDesc[c.listing_id] ? B.cleanDesc(typeof window.ctDesc[c.listing_id] === 'string' ? window.ctDesc[c.listing_id] : (window.ctDesc[c.listing_id].text || window.ctDesc[c.listing_id].description)) : [];
    $('#dAbout').innerHTML = about.length ? '<h3>About this car</h3><div class="about">' + about.slice(0, 3).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>' : '';
    var fin = M.finance(c);
    $('#dFin').innerHTML = (fin ? '<p><b>Representative example.</b> ' + esc(fin.example) + '</p>' : '<p><b>Finance.</b> We do not have a full representative example for this car yet, so we do not show a monthly figure. Ask Dan for a personal quote.</p>') + '<p>' + esc(M.STD_BROKER) + '</p>';
    openSheet('#detail');
    /* and one for the car itself, so Back closes it rather than leaving the Finder */
    if (history.pushState && !(history.state && history.state.dsf === 'car')) history.pushState({ dsf: 'car' }, '', location.href);
    window.dispatchEvent(new CustomEvent('dsf:car', { detail: S.open }));
  }
  function openSheet(sel) { var el = $(sel); el.hidden = false; el.scrollTop = 0; var inn = $('.sheet-in', el); if (inn) inn.scrollTop = 0; document.body.style.overflow = 'hidden'; }
  function closeSheet(el, popped) { if (!popped && el.id === 'detail' && !el.hidden && history.state && history.state.dsf === 'car') { history.back(); return; } el.hidden = true; if (!$$('.sheet').some(function (s) { return !s.hidden; })) document.body.style.overflow = ''; }

  /* ---------- the SwipeToDrive lead flow, reused ----------
     Live, a lead goes two ways at once, exactly as SwipeToDrive's guest lead (swipe-drive/app.js guestLead):
     1) an email to Dan through Formspree, 2) Dan's customer record through the funnel-lead function (guest action), which
     puts it in New enquiries on the team screen, into the follow up system and into the daily match alerts.
     The funnel-lead guest action today accepts source 'swipetodrive-guest' only and stamps SwipeToDrive's own consent
     wording, so FINDER_SRC needs the small backend change in TRACKER-BACKEND.md before go live. */
  var GUEST_SRC = 'swipetodrive-guest', FINDER_SRC = 'dan-sells-finder';
  var G_BODY = { suv: 'suv', hatchback: 'hatchback', saloon: 'saloon', estate: 'estate', coupe: 'coupe', mpv: 'family' };
  function answers(r) { return { pay: r.flexible ? 'monthly' : r.budget_type, mo: !r.flexible && r.budget_type === 'monthly' ? r.monthly_gbp : undefined, cash: !r.flexible && r.budget_type === 'cash' ? r.cash_gbp : undefined,
    fuel: r.fuel.slice(), body: r.body.map(function (b) { return G_BODY[b]; }).filter(Boolean).slice(0, 1), body_must: !!r.body_must && r.body.length === 1, interest: r.new_used === 'either' ? 'both' : r.new_used,
    /* finder extras: ignored by today's funnel-lead, stored once the backend change is in */
    models: r.models.slice(), models_must: r.models_must ? r.models.slice() : [], specs: r.specs.slice(), specs_must: r.specs_must.slice(), year_from: r.year_from || undefined, max_miles: r.max_miles || undefined, fuel_must: r.fuel_must ? r.fuel.slice() : [], deposit: r.budget_type === 'monthly' && R.deposit_gbp != null ? R.deposit_gbp : undefined }; }
  function leadPayloads(why, ct, c, extra) {
    var r = R, lead = 'DSF-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    var e = c ? entryFor(c) : null, s = c ? (e ? e.s : FS.score(c, req())) : null;
    var formspree = Object.assign({ _subject: 'Dan Sells Finder: ' + ct.name + (c ? ', ' + carTitle(c) : '') + (s && s.pct != null ? ' (' + s.pct + '% match)' : ''), form_page: 'finder', lead_id: lead, name: ct.name, phone: ct.phone || '', email: ct.email || '',
      reason: { enquiry: 'Sent an enquiry', track: 'Tracked a search', call: 'Asked for a call' }[why] || why, car: c ? carTitle(c) + (c.kind !== 'new_stock' ? ' ' + M.normReg(c.reg) + ' ' + (c.price || '') : ' (new, stock ' + c.order_number + ')') : '',
      match: s && s.pct != null ? s.pct + '%' : '', requirements: summary().map(function (x) { return x[0] + (x[1] ? ' (must)' : ''); }).join(', '), message: ct.message || '', px_reg: ct.px ? ct.px.reg : '', px_mileage: ct.px ? ct.px.miles : '',
      consent: ct.consent_text, consent_at: ct.consent_at, owner_staff_name: 'Dan', submitted_by: 'guest', app_mode: CFG.PREVIEW ? 'preview' : 'live' }, extra || {});
    var record = { source: CFG.FINDER_SOURCE_READY ? FINDER_SRC : GUEST_SRC, name: ct.name, phone: ct.phone || '', email: ct.email || '', alert_consent: !!ct.consent_at, answers: answers(r),
      likes: c && c.kind !== 'new_stock' ? [{ reg: M.normReg(c.reg), shortlisted: true }] : [], finder: extra && extra.tracker ? extra.tracker : undefined, px: ct.px || undefined };
    return { formspree: formspree, record: record };
  }
  function sendLead(p) {
    if (CFG.PREVIEW) { console.info('[preview] lead not sent', p); return Promise.resolve({ ok: true, preview: true }); }
    var fs = fetch(CFG.FORMSPREE, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(p.formspree) }).then(function (r) { return r.ok; }).catch(function () { return false; });
    var fl = fetch(CFG.SUPABASE_URL + '/functions/v1/funnel-lead', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p.record) })
      .then(function (r) { return r.json().catch(function () { return {}; }); }).then(function (j) { return !!(j && j.ok); }).catch(function () { return false; });
    return Promise.all([fs, fl]).then(function (x) { return { ok: x[0] || x[1], email: x[0], record: x[1] }; });
  }
  function previewBox(p) { return '<details class="pv-pay"><summary>Preview: what would be sent</summary><pre>' + esc(JSON.stringify(p, null, 1)) + '</pre></details>'; }

  /* ---------- enquiry form (Formspree, as SwipeToDrive). PREVIEW: never posted ---------- */
  function openEnq(id) { var c = findCar(id); S.enqCar = c; $('#eCar').textContent = c ? carTitle(c) + (c.kind !== 'new_stock' ? ', ' + M.normReg(c.reg) : '') : 'General enquiry'; $('#enqMsg').textContent = ''; openSheet('#enq'); }
  var ENQ_CONSENT = 'Dan at Hedin Ruxley BMW can reply to me about this car by WhatsApp, phone or text.';
  function sendEnq(e) { e.preventDefault(); var f = e.target, d = new FormData(f), c = S.enqCar;
    var ct = { name: String(d.get('name') || '').trim(), phone: String(d.get('phone') || '').replace(/\s+/g, ''), message: String(d.get('message') || ''), consent_text: ENQ_CONSENT, consent_at: new Date().toISOString() };
    /* optional part exchange: reg and rough mileage. Photos cannot ride the JSON lead path, so they go by WhatsApp once Dan replies. */
    var pxReg = String(d.get('px_reg') || '').toUpperCase().replace(/\s/g, ''), pxMi = String(d.get('px_miles') || '').replace(/\D/g, '').slice(0, 7);
    if (pxReg && !/^[A-Z0-9]{2,8}$/.test(pxReg)) { $('#enqMsg').textContent = 'That reg does not look quite right. Check it, or leave it blank.'; return; }
    if (pxReg || pxMi) { ct.px = { reg: pxReg, miles: pxMi }; ct.message = (ct.message ? ct.message + '\n' : '') + 'Part exchange: ' + (pxReg || 'reg not given') + (pxMi ? ', about ' + Number(pxMi).toLocaleString('en-GB') + ' miles' : ''); }
    var p = leadPayloads('enquiry', ct, c);
    if (CFG.PREVIEW) { $('#enqMsg').innerHTML = 'Preview: nothing was sent. Live, this goes to Dan by email and into his customer list with the car and your requirements.' + previewBox(p); sendLead(p); return; }
    $('#enqMsg').textContent = 'Sending';
    sendLead(p).then(function (r) { if (!r.ok) throw 0; $('#enqMsg').textContent = 'Sent. Dan replies within 3 hours, Tuesday to Saturday, and within 24 hours otherwise.' + (ct.px ? ' He will text you a realistic range for your car.' : ''); f.reset(); })
      .catch(function () { $('#enqMsg').innerHTML = 'That did not send. Please <a target="_blank" rel="noopener" href="' + waHref(c) + '">WhatsApp Dan</a> instead.'; }); }

  /* ---------- tracker: saved searches ----------
     On this device: each saved search keeps the cars it has already shown, so a return visit lists the new matches.
     Live alerts (WhatsApp or email when a new match lands) need the backend changes in TRACKER-BACKEND.md. */
  var SKEY = 'dsf_saved_v1';
  function savedAll() { return store(SKEY) || []; }
  function savedPut(a) { store(SKEY, a); trackState(); }
  var CONSENT = 'I agree that Dan at Hedin Ruxley BMW can contact me by WhatsApp or phone when a car that matches this search comes into stock. I can stop at any time by replying STOP on WhatsApp.';
  function matchIds(r, min) { return (FS.searchKey(r) === FS.searchKey(req()) ? rankNow() : FS.rank(S.cars, r)).list.filter(function (x) { return x.s.pct == null || x.s.pct >= min; }).map(function (x) { return x.car.id || x.car.reg; }); }
  function defaultLabel() { return FS.searchLabel(req()); }
  function openTrack() { $('#tLabel').value = defaultLabel(); $('#tSum').innerHTML = summary().map(function (x) { return '<span>' + esc(x[0]) + '</span>'; }).join('');
    $('#tConsentText').textContent = CONSENT; $('#trackMsg').textContent = ''; $('#tMin').textContent = $('#tMinSel').value + '%'; openSheet('#track'); }
  function saveTrack(e) { e.preventDefault(); var d = new FormData(e.target), phone = String(d.get('phone') || '').replace(/\s+/g, '');
    if (phone && !d.get('consent')) { $('#trackMsg').textContent = 'Please tick the box so Dan can message you, or leave the number blank.'; return; }
    var r = req(), min = +d.get('min') || 80, key = FS.searchKey(r), all = savedAll().filter(function (x) { return x.key !== key; });
    var item = { id: 's' + Date.now().toString(36), key: key, label: String(d.get('label') || defaultLabel()).slice(0, 40), req: r, min: min, seen: matchIds(r, min), created: new Date().toISOString(), checked: new Date().toISOString(),
      name: String(d.get('name') || '').slice(0, 40), phone: phone, consent_at: phone ? new Date().toISOString() : '', consent_text: phone ? CONSENT : '', source: 'finder' };
    all.unshift(item); savedPut(all.slice(0, 10));
    var p = phone ? leadPayloads('track', { name: item.name || 'Finder guest', phone: phone, consent_text: CONSENT, consent_at: item.consent_at }, null, { tracker: { key: key, label: item.label, req: r, min: min, seen: item.seen } }) : null;
    if (p) sendLead(p);
    $('#trackMsg').innerHTML = CFG.PREVIEW ? 'Saved on this device. Preview: no alert has been set up with Dan and your number has not left this browser.' + (p ? previewBox(p) : '') : phone ? 'Tracking. Dan will message you when a new match lands.' : 'Tracking on this device. New matches will be marked next time you visit.';
    window.dispatchEvent(new CustomEvent('dsf:tracked', { detail: item })); }
  function trackState() { var all = savedAll(), key = FS.searchKey(req()), on = all.some(function (x) { return x.key === key; });
    var b = $('#saveSearch'); if (b) { b.classList.toggle('on', on); b.lastChild.textContent = on ? 'Tracking this search' : 'Track this search'; }
    $('#openSaved').hidden = !all.length; $('#savedCount').textContent = all.length; }
  function newFor(item) { if (!S.ready) return []; var ids = matchIds(item.req, item.min); return ids.filter(function (id) { return item.seen.indexOf(id) === -1; }); }
  function newBanner() { var key = FS.searchKey(req()), it = savedAll().filter(function (x) { return x.key === key; })[0], b = $('#newBanner');
    if (!it) { b.hidden = true; return; } var n = newFor(it); b.hidden = !n.length;
    if (n.length) { b.innerHTML = '<b>' + n.length + ' new match' + (n.length === 1 ? '' : 'es') + '</b> since you last looked at \u201c' + esc(it.label) + '\u201d. They are marked in your list.';
      n.forEach(function (id) { var li = $('.car[data-id="' + id + '"] .ph'); if (li && !$('.badge', li)) li.insertAdjacentHTML('beforeend', '<span class="badge new">New match</span>'); });
      it.seen = it.seen.concat(n); it.checked = new Date().toISOString(); savedPut(savedAll().map(function (x) { return x.key === key ? it : x; })); } }
  function openSaved() { var all = savedAll();
    $('#savedList').innerHTML = all.map(function (x) { var n = newFor(x).length;
      return '<li data-sid="' + x.id + '"><b>' + esc(x.label) + '</b><small>' + (n ? '<span class="newn">' + n + ' new match' + (n === 1 ? '' : 'es') + '</span> \u00b7 ' : '') + 'Alerts at ' + x.min + '% or more' + (x.phone ? ' \u00b7 WhatsApp alerts' : ' \u00b7 this device only') + '</small>' +
        '<div class="sl-act"><button type="button" data-act="view">View matches</button><button type="button" data-act="del">Stop tracking</button></div></li>'; }).join('') || '<li>No tracked searches yet.</li>';
    openSheet('#saved'); }
  function savedAct(e) { var b = e.target.closest('button[data-act]'); if (!b) return; var id = b.closest('li').dataset.sid, all = savedAll(), it = all.filter(function (x) { return x.id === id; })[0]; if (!it) return;
    if (b.dataset.act === 'del') { savedPut(all.filter(function (x) { return x.id !== id; })); openSaved(); return; }
    R = Object.assign({}, DEF, it.req); saveR(); closeSheet($('#saved')); showResults(); }

  /* ---------- wiring ---------- */
  var loading;
  function init() {
    if (CFG.PREVIEW) $('#pvRibbon').hidden = false;
    $('#topWa').href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent('Hi Dan, I am using Dan Sells Finder and would like some help.');
    $('#brokerLine').textContent = M.STD_BROKER;
    bindReq(); drawReq(); placeFab();
    $('#cards').addEventListener('click', function (e) { var li = e.target.closest('.car'); if (li) openCar(li.dataset.id); });
    $('#cards').addEventListener('keydown', function (e) { if (e.key === 'Enter') { var li = e.target.closest('.car'); if (li) openCar(li.dataset.id); } });
    $('#moreCars').addEventListener('click', function () { S.shown += 12; drawCards(); });
    $('#sortBy').addEventListener('change', drawCards);
    $('#sumChips').addEventListener('scroll', sumCue, { passive: true });
    $('#sumMore').addEventListener('click', function () { var el = $('#sumChips'); el.scrollBy({ left: el.clientWidth * 0.7, behavior: 'smooth' }); });
    $('#editReq').addEventListener('click', backToReq);
    $('#saveSearch').addEventListener('click', openTrack);
    $('#tMinSel').addEventListener('change', function () { $('#tMin').textContent = this.value + '%'; });
    $('#trackForm').addEventListener('submit', saveTrack);
    $('#enqForm').addEventListener('submit', sendEnq);
    $('#openSaved').addEventListener('click', openSaved); $('#savedList').addEventListener('click', savedAct);
    document.addEventListener('click', function (e) { var c = e.target.closest('[data-close]'); if (c) closeSheet(c.closest('.sheet'));
      var q = e.target.closest('[data-enq]'); if (q) openEnq(q.dataset.enq);
      var sh = e.target.classList && e.target.classList.contains('sheet') ? e.target : null; if (sh) closeSheet(sh); });
    window.addEventListener('popstate', function () { var st = history.state;
      if (!$('#detail').hidden && !(st && st.dsf === 'car')) closeSheet($('#detail'), true);
      if (location.hash === '#matches') { if ($('#viewRes').hidden && S.ready) showResults(); }
      else if (!$('#viewRes').hidden) reqView(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $$('.sheet').forEach(function (s) { if (!s.hidden) closeSheet(s); }); });
    loading = loadStock().then(function () {
      $('#stockCount').textContent = S.cars.length + ' cars in stock';
      drawReq(); trackState();
      if (fromLink || location.hash === '#matches') showResults();
      /* deep link from an alert or an old SwipeToDrive email: /finder/?car=AB12CDE (or ?reg=) opens that car */
      var q = new URLSearchParams(location.search), want = M.normReg(q.get('car') || q.get('reg') || '');
      if (want) { var hit = S.cars.filter(function (c) { return M.normReg(c.id || c.reg) === want || M.normReg(c.reg) === want; })[0];
        if (hit) { if (!fromLink) showResults(); openCar(hit.id || hit.reg); } else { showResults(); $('#newBanner').hidden = false; $('#newBanner').innerHTML = 'That car has now gone, sorry. Here are the closest matches to what you asked for, or <a target="_blank" rel="noopener" href="' + waHref(null) + '">ask Dan</a> what is coming in.'; } }
    }).catch(function () { $('#stockCount').textContent = 'Stock did not load. Please refresh'; });
  }
  window.dsFinder = { get R() { return R; }, setReq: function (p) { Object.assign(R, p); saveR(); drawReq(); if (!$('#viewRes').hidden && S.ready) showResults({ keep: true }); }, rank: rankNow, label: function () { return FS.searchLabel(req()); }, req: req, results: showResults, back: backToReq, openCar: openCar, openTrack: openTrack, openEnq: openEnq,
    waHref: waHref, callHref: callHref, callText: callText, summary: summary, state: S, ready: function () { return loading; }, carTitle: carTitle, gbp: gbp, gbp2: gbp2, monthlyOf: monthlyOf, BODIES: BODIES, FUELS: FUELS, TOP_SPECS: TOP_SPECS, savedAll: savedAll, newFor: newFor };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
