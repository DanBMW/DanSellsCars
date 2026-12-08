/* Dan Sells Finder: transparent match scoring. Pure functions, used by the page (finder.js) and by node tests, and
   written so the daily alerts job can import it and score a saved search exactly as the customer saw it.
   It reads the same car rows SwipeToDrive reads (lookup/std-stock.json and lookup/new-stock-lite.json) and leans on
   the shared helpers in stock-core.js (dsStock: body and fuel keys) and swipe-drive/match-core.js (ctMatch: series,
   year, spec catalogue, lender quotes, the rough monthly estimate that is never shown).

   HOW A CAR IS SCORED
   1. Hard filters. A car is left out when it breaks something the customer marked as a must, or is plainly outside
      the limits they set: new or used, more than 10% over a cash budget or a quoted monthly, a must have fuel, shape
      or model it is not, a must have spec its own data says it lacks, over the maximum mileage, older than the
      oldest year. Unknown is never a no: a spec the data cannot confirm keeps the car with a "Not confirmed" note.
   2. Soft score. Each requirement the customer actually set carries a weight. The car earns all, part or none of it.
      Match % = points earned / points available for the requirements they set. Nothing set = no percentage.
   3. Order. Match % first, then confirmed specs before unconfirmed, cars with photos first, just arrived, then price. */
(function (root) {
  'use strict';
  var W = { budget: 25, model: 20, body: 15, fuel: 15, specs: 20, mileage: 10, age: 10 };
  var FUEL_OK = { petrol: ['petrol', 'mhev-petrol'], diesel: ['diesel', 'mhev-diesel'], hybrid: ['phev', 'mhev-petrol', 'mhev-diesel'], phev: ['phev'], electric: ['electric'] };
  var FUEL_LABEL = { petrol: 'Petrol', diesel: 'Diesel', hybrid: 'Hybrid', phev: 'Plug in hybrid', electric: 'Electric' };
  var BODY_OK = { suv: ['suv'], hatchback: ['hatchback'], saloon: ['saloon', 'gran_coupe'], estate: ['touring'], coupe: ['coupe', 'gran_coupe', 'convertible'], mpv: ['mpv'] };
  var BODY_LABEL = { suv: 'SUV', hatchback: 'Hatchback', saloon: 'Saloon', estate: 'Estate', coupe: 'Coup\u00e9 or convertible', mpv: 'MPV' };
  var LEEWAY = 1.10;
  function M() { return root.ctMatch; }
  function St() { return root.dsStock; }
  function gbp(n) { return '\u00a3' + Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 }); }
  function miles(c) { var m = c.mileage_miles; if (m == null) m = M().carMiles(c); return m == null ? null : +m; }
  function fuelKeys(c) { var k = St().fuelKey(c); return k ? [k] : []; }
  function bodyKeys(c) { return St().bodyKeys(c) || []; }
  function isNewCar(c) { return c.kind === 'new_stock'; }
  /* a requirement set: { budget_type:'cash'|'monthly', cash_gbp, monthly_gbp, body:[], body_must, fuel:[], fuel_must,
     models:[], models_must, specs:[], specs_must:[], max_miles, year_from, new_used:'new'|'used'|'either', postcode, radius } */
  /* spec names as the finder shows them: the shared catalogue's words with no hyphens ('Head-up display' reads 'Head up display') */
  function specLabel(k) { return M().specLabel(k).replace(/(\w)-(\w)/g, '$1 $2'); }
  function hasBudget(r) { return (r.budget_type === 'cash' && r.cash_gbp > 0) || (r.budget_type === 'monthly' && r.monthly_gbp > 0); }
  function setCount(r) { var n = 0; if (hasBudget(r)) n++; ['models', 'body', 'fuel', 'specs'].forEach(function (k) { if ((r[k] || []).length) n++; });
    if (r.max_miles > 0) n++; if (r.year_from > 0) n++; return n; }

  function score(car, r) {
    r = r || {}; var Mx = M(), got = 0, avail = 0, why = [], miss = [], notes = [], ok = true, unconf = false, maybe = false, out = '';
    var parts = [], a0 = 0, g0 = 0, w0 = 0, m0 = 0, o0 = 0;
    function snap() { a0 = avail; g0 = got; w0 = why.length; m0 = miss.length; o0 = out; }
    function done(label) { if (avail > a0) parts.push({ label: label, max: avail - a0, got: Math.round((got - g0) * 10) / 10, hit: got - g0 > 0 && (why.length > w0 || label === 'Spec'), text: why.slice(w0)[0] || miss.slice(m0)[0] || (out !== o0 ? out : '') || (got - g0 < avail - a0 ? 'Not confirmed' : '') }); }
    function no(reason) { ok = false; if (!out) out = reason; }
    var ns = isNewCar(car);
    if (car.removed_at || (car.status && car.status !== 'in_stock') || car.on_hold) no('No longer available');
    if (r.new_used === 'new' && !ns) no('Used, you asked for new');
    if (r.new_used === 'used' && ns) no('New, you asked for used');

    snap();
    /* budget */
    if (hasBudget(r)) { avail += W.budget;
      if (r.budget_type === 'cash') {
        if (!car.price_gbp) { got += W.budget * 0.4; notes.push('Ask Dan for the price'); }
        else { var q = car.price_gbp / r.cash_gbp;
          if (q <= 1) { got += W.budget; why.push('In your budget'); }
          else if (q <= LEEWAY) { got += W.budget * 0.4; miss.push(gbp(car.price_gbp - r.cash_gbp) + ' over budget'); }
          else no('Over your budget'); }
      } else {
        var f = car.finance && car.finance.monthly && car.finance.representative_example ? car.finance : null;
        if (f) { var qm = f.monthly / r.monthly_gbp;
          if (qm <= 1) { got += W.budget; why.push('In your monthly budget'); }
          else if (qm <= LEEWAY) { got += W.budget * 0.4; miss.push('Just over your monthly'); }
          else no('Over your monthly budget'); }
        else if (car.est_monthly > 0 && car.est_monthly <= r.monthly_gbp * Mx.EST_KEEP) { got += W.budget * 0.6; maybe = true; why.push('May fit your monthly'); }   /* rough estimate, never shown */
        else no('Over your monthly budget');
      } }

    done('Budget');
    snap();
    /* model or series */
    var models = r.models || [];
    if (models.length) { avail += W.model;
      var series = Mx.seriesOf(car), v = Mx.variantOf(car), hit = models.some(function (m) { return m === series || (v && m === v); });
      if (hit) { got += W.model; why.push(v && models.indexOf(v) !== -1 ? v : series); }
      else if (r.models_must) no('Not a model you chose'); else miss.push('Not your first choice model'); }

    done('Model');
    snap();
    /* body */
    var body = r.body || [];
    if (body.length) { avail += W.body; var bk = bodyKeys(car);
      var bh = body.filter(function (b) { return bk.some(function (k) { return (BODY_OK[b] || []).indexOf(k) !== -1; }); });
      if (bh.length) { got += W.body; why.push(BODY_LABEL[bh[0]]); }
      else if (r.body_must && bk.length) no('Not a shape you chose'); else miss.push('Different shape'); }

    done('Shape');
    snap();
    /* fuel */
    var fuel = r.fuel || [];
    if (fuel.length) { avail += W.fuel; var fk = fuelKeys(car);
      var fh = fuel.filter(function (x) { return fk.some(function (k) { return (FUEL_OK[x] || []).indexOf(k) !== -1; }); });
      if (fh.length) { got += W.fuel; why.push(fk[0] === 'electric' ? 'Fully electric' : fk[0] === 'phev' ? 'Plug in hybrid' : /^mhev/.test(fk[0] || '') ? 'Mild hybrid' : FUEL_LABEL[fh[0]]); }
      else if (r.fuel_must) no('Not a fuel you chose'); else miss.push('Different fuel'); }

    done('Fuel');
    snap();
    /* specs: each ticked spec is an equal share; confirmed = full share, unknown = half (a must stays in, with a note) */
    var specs = r.specs || [], must = r.specs_must || [], specHits = [], specUnknown = [];
    if (specs.length) { avail += W.specs; var share = W.specs / specs.length, yes = 0;
      specs.forEach(function (k) { var h = Mx.hasSpec(car, k), isMust = must.indexOf(k) !== -1;
        if (h === true) { got += share; yes++; specHits.push(specLabel(k)); }
        else if (h === null) { got += share * 0.5; specUnknown.push(specLabel(k)); if (isMust) { unconf = true; notes.push('Not confirmed: ' + specLabel(k)); } }
        else if (isMust) no('No ' + specLabel(k)); });
      if (yes) why.push(yes === specs.length ? (yes === 1 ? specLabel(specs[0]) : 'All ' + yes + ' specs') : yes + ' of ' + specs.length + ' specs');
      else miss.push('Specs not confirmed'); }

    done('Spec');
    snap();
    /* mileage: new cars are full marks; used cars score on how far under the cap they are */
    if (r.max_miles > 0) { avail += W.mileage; var mi = ns ? 0 : miles(car);
      if (mi == null) { got += W.mileage * 0.5; }
      else if (mi > r.max_miles) no('Over your mileage limit');
      else { got += W.mileage * (0.6 + 0.4 * (1 - mi / r.max_miles)); why.push(ns ? 'Brand new' : mi < 1000 ? 'Under 1,000 miles' : 'Under ' + Math.ceil(r.max_miles / 1000) + 'k miles'); } }

    done('Mileage');
    snap();
    /* age */
    if (r.year_from > 0) { avail += W.age; var y = ns ? new Date().getFullYear() : Mx.carYear(car);
      if (!y) got += W.age * 0.5;
      else if (y < r.year_from) no('Older than ' + r.year_from);
      else { got += W.age * Math.min(1, 0.7 + 0.1 * (y - r.year_from)); if (!ns) why.push(String(y)); } }

    done('Age');
    /* the Spec row names the specs it found, so the breakdown, the chips and Revvy say the same thing */
    parts.forEach(function (p) { if (p.label === 'Spec' && specs.length) p.text = specHits.length ? specHits.join(', ') + ' (' + specHits.length + ' of ' + specs.length + ')' : 'Not confirmed'; });
    var pct = avail ? Math.round(100 * got / avail) : null;
    if (car.source === 'forecourt') why.push('On Dan\u2019s forecourt');
    if (Mx.justArrived && Mx.justArrived(car)) why.push('Just arrived');
    return { ok: ok, out: out, pct: pct, parts: parts, specHits: specHits, specUnknown: specUnknown, points: Math.round(got * 10) / 10, available: avail, why: why, miss: miss, notes: notes, unconfirmed: unconf, maybe: maybe };
  }
  function hasPhoto(c) { return !!(c.image || (c.images && c.images.length)); }
  function rank(cars, r) {
    if (M().stampEstimates) M().stampEstimates(cars);
    var all = cars.map(function (c) { return { car: c, s: score(c, r || {}) }; });
    var keep = all.filter(function (x) { return x.s.ok; });
    keep.sort(function (a, b) { return ((b.s.pct || 0) - (a.s.pct || 0)) || (a.s.unconfirmed - b.s.unconfirmed) || (hasPhoto(b.car) - hasPhoto(a.car)) ||
      ((b.car.source === 'forecourt') - (a.car.source === 'forecourt')) || ((a.car.price_gbp || 9e9) - (b.car.price_gbp || 9e9)); });
    /* why the rest were left out, so the page and Revvy can say what to loosen */
    var outs = {}; all.forEach(function (x) { if (!x.s.ok) outs[x.s.out] = (outs[x.s.out] || 0) + 1; });
    return { list: keep, out: outs, total: cars.length };
  }
  /* a stable key for a saved search, so the alerts job can tell which cars it has already sent */
  function searchKey(r) { var o = {}; Object.keys(r || {}).sort().forEach(function (k) { var v = r[k]; if (v == null || v === '' || (Array.isArray(v) && !v.length)) return; o[k] = Array.isArray(v) ? v.slice().sort() : v; }); return JSON.stringify(o); }
  /* A short name for a saved search, most specific first: fuel, then model (else shape), then budget.
     'Hybrid X3 under \u00a3550/m', 'Electric SUV under \u00a330k', 'X5 or X7'. No dashes, at most 40 characters. */
  function searchLabel(r) {
    r = r || {}; var parts = [], fuel = r.fuel || [], models = r.models || [], body = r.body || [];
    if (fuel.length === 1) parts.push(FUEL_LABEL[fuel[0]]);
    if (models.length) parts.push(models.slice(0, 2).join(' or '));
    else if (body.length === 1) parts.push(BODY_LABEL[body[0]] === 'Coup\u00e9 or convertible' ? 'Coup\u00e9' : BODY_LABEL[body[0]]);
    else if (body.length > 1 || !parts.length) parts.push('BMW');
    if (fuel.length > 1 && !models.length && body.length !== 1) parts.unshift(fuel.map(function (f) { return FUEL_LABEL[f]; }).slice(0, 2).join(' or '));
    if (r.new_used === 'new') parts.unshift('New');
    var t = parts.join(' ');
    if (!r.flexible && r.budget_type === 'monthly' && r.monthly_gbp > 0) t += ' under ' + gbp(r.monthly_gbp) + '/m';
    else if (!r.flexible && r.budget_type === 'cash' && r.cash_gbp > 0) t += ' under ' + (r.cash_gbp % 1000 === 0 ? gbp(r.cash_gbp / 1000) + 'k' : gbp(r.cash_gbp));
    if (t.length > 40) t = t.slice(0, 40).replace(/\s+\S*$/, '');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  /* every criterion a car meets, in breakdown order, with each confirmed spec named on its own */
  function matched(s) { var o = []; (s.parts || []).forEach(function (p) { if (!p.hit) return; if (p.label === 'Spec') o = o.concat(s.specHits || []); else if (p.text) o.push(p.text); }); return o; }
  var api = { matched: matched, specLabel: specLabel, searchLabel: searchLabel, W: W, score: score, rank: rank, setCount: setCount, hasBudget: hasBudget, searchKey: searchKey, FUEL_LABEL: FUEL_LABEL, BODY_LABEL: BODY_LABEL, LEEWAY: LEEWAY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.dsFinderScore = api;
})(typeof window !== 'undefined' ? window : globalThis);
