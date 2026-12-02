/* SwipeToDrive matching, shared by the app (app.js) and the daily match job
   (backend/supabase/functions/match-alerts). Body and fuel come from
   stock-core.js (window.dsStock), the same rules stock.html and Find my BMW use.
   Cars are rows of lookup/stock.json, built by scripts/build-lookup.mjs from
   the forecourt snapshot, group stock and stock-finance.json. */
(function (root) {
  'use strict';
  var DAN_WA = '447827138197';
  function S() { return root.dsStock; }
  function normReg(r) { return String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  var FUEL_OK = {
    petrol: ['petrol', 'mhev-petrol'], diesel: ['diesel', 'mhev-diesel'],
    hybrid: ['phev', 'mhev-petrol', 'mhev-diesel'], phev: ['phev'], electric: ['electric'] };
  var BODY_OK = { /* profile body -> stock-core body keys */
    suv: ['suv'], hatchback: ['hatchback'], saloon: ['saloon', 'gran_coupe'], estate: ['touring'],
    coupe: ['coupe', 'gran_coupe', 'convertible'], mpv: ['mpv'], small: ['hatchback', 'mpv'],
    family: ['suv', 'touring', 'mpv'], big: ['suv'] };
  /* Colour families: the stock data already uses family names (Black, Grey,
     Blue, White, Green, Silver, Purple, Red); anything else is folded in here. */
  var FAMILY = [['Black', /black|sapphire|carbon/i], ['White', /white|alpine/i], ['Grey', /grey|gray|graphite/i], ['Silver', /silver/i],
    ['Blue', /blue/i], ['Green', /green/i], ['Red', /red/i], ['Purple', /purple|violet/i], ['Brown', /brown|bronze/i], ['Orange', /orange|yellow|gold/i]];
  function colourFamily(c) { var v = String((c && c.colour) || ''); for (var i = 0; i < FAMILY.length; i++) if (FAMILY[i][1].test(v)) return FAMILY[i][0]; return v ? 'Other' : ''; }
  /* Model choices. The stock files file an M car under its parent series ("BMW M3 Competition" is series "3 Series"), so a
     customer who picks a series also gets its M cars, and an M choice (M2, M3, M4, M5, M8, M Performance) asks for those alone. */
  function variantOf(car) {
    var m = String(car.model || ''), a = /^BMW M(\d)\b/.exec(m);
    if (a) return 'M' + a[1];
    if (/^BMW M\d{3}/.test(m)) return 'M Performance';
    return '';
  }
  /* Series, falling back to one read from the model name when the feed leaves it empty (the i3 120Ah came with no
     series, so it could not be picked). M cars keep their parent series, as the stock files file them. */
  function seriesOf(car) {
    var s = String((car && car.series) || '').trim(); if (s) return s;
    var m = String((car && car.model) || '').replace(/^BMW\s+/i, '').trim(), a;
    if ((a = /^(i\d)s?\b/i.exec(m))) return a[1].toLowerCase();
    if ((a = /^(iX\d?)\b/i.exec(m))) return 'iX' + a[1].slice(2);
    if ((a = /^(X\d|XM|Z4)\b/i.exec(m))) return a[1].toUpperCase();
    if ((a = /^(\d) Series\b/i.exec(m))) return a[1] + ' Series';
    if ((a = /^M(\d)/.exec(m))) return a[1] + ' Series';
    if ((a = /^(\d)\d{2}[a-z]*\b/i.exec(m))) return a[1] + ' Series';
    return '';
  }
  /* Year: a UK plate dates first registration (26 = March to August 2026, 76 = September 2026 to February 2027).
     Where the feed gives an older year than the plate (it said 2025 for some 26 plates), the plate wins. */
  function plateYear(reg) { var m = /^[A-Z]{2}(\d{2})[A-Z]{3}$/.exec(normReg(reg)); if (!m) return null; var n = +m[1]; return n >= 50 ? 2000 + n - 50 : n >= 2 ? 2000 + n : null; }
  function carYear(car) { var y = parseInt(car && car.year, 10) || null, py = plateYear(car && car.reg); return py && (!y || py > y) ? py : y; }
  function modelOk(car, models) {
    if (!models || !models.length) return true;
    var family = seriesOf(car), v = variantOf(car);
    return models.some(function (m) { return m === family || (v !== '' && m === v); });
  }
  /* Newest model year, from a chosen year. A car with no known year is left out once a year is set. New stock is not dated.
     The newest choice reads "2026 only", so it is exact: that year and no other. */
  var YEAR_ONLY = 2026;
  function yearOk(car, from) {
    if (!from || car.kind === 'new' || car.kind === 'new_stock') return true;
    var y = carYear(car);
    return !!y && (+from >= YEAR_ONLY ? y === +from : y >= +from);
  }
  /* ---- Specification picks: ONE catalogue, read the same way for used and new cars ------------------------
     THE RULE: a pick can only take a car OUT when that car's own data says it does not have the thing.
     "We cannot see it" is UNKNOWN, never a no. Seat colour, for example, is visible on a new car (its options
     say Oyster or Black) but not on a used car (its equipment list has no seat colour), so a used car is never
     removed because someone picks a light interior. An unknown "must have" keeps the car, ranks it a touch
     lower and adds a "Not confirmed" note, exactly like the reversing camera has always worked.
     Evidence: used cars carry the retailer equipment list (automation/car-details.json); new cars carry BMW's
     standard and options lists, wheels and upholstery (lookup/new-stock.json). A used list is complete, so a
     missing line means "no". A new car's standard list is NOT complete, so a missing line is only "no" for
     things that are extras on every BMW (panoramic roof, tow bar).
     STANDARD ON EVERY NEW BMW (Dan, 30 Oct 2026): heated seats, reversing camera, Apple CarPlay and self parking
     (Parking Assistant). A new car is therefore always a yes for those four (flag newStd below), even though
     BMW's standard list does not itemise them. A used car is read from its own equipment list. */
  var GROUPS = ['Comfort', 'Technology', 'Driver aids', 'Driving feel', 'Look', 'Interior', 'Electric and hybrid', 'Practical'];
  function cleanKit(a) { var D = (S() || {}).DELETED; return (a || []).filter(function (x) { return typeof x === 'string' && x && !(D && D.test(x)); }); }
  function kitOf(car) {
    if (car && car.kind === 'new_stock') return cleanKit((car.standard || []).concat(car.options || [], car.wheels ? [car.wheels] : [], car.upholstery ? [car.upholstery] : []));
    var det = (root.ctDetails || {})[car && car.listing_id];
    return det && det.equipment ? cleanKit(det.equipment) : null;     /* null: equipment list not loaded or not known */
  }
  function isNewCar(car) { return !!car && car.kind === 'new_stock'; }
  function anyLine(kit, re, not) { return (kit || []).some(function (x) { return re.test(x) && !(not && not.test(x)); }); }
  var SEATLINE = /sensatec|veganza|merino|vernasca|leather|alcantara|fabric|cloth|upholster/i, NOTSEAT = /steering wheel|dashboard|headlining|interior trim|trim finisher|decor|stitching|seat belt/i;
  var LIGHT = /oyster|silverstone|canberra|beige|ivory|cream|white|cognac|castanea|mocha|taupe|light/i, DARK = /black|anthracite/i;
  function seatLines(kit) { return (kit || []).filter(function (x) { return SEATLINE.test(x) && !NOTSEAT.test(x); }); }
  function wheelInches(kit) { var best = null; (kit || []).forEach(function (x) { if (!/wheel|alloy|rim/i.test(x)) return; var m = x.match(/(\d\d)\s*["”“″]/); if (m) best = Math.max(best || 0, +m[1]); }); return best; }
  function F() { return (S() || {}).FEATURES || {}; }
  function ent(key, label, group, o) { o = o || {}; o.key = key; o.label = label; o.group = group; return o; }
  function fe(k, label, group, o) { var f = F()[k] || {}; o = o || {}; o.re = f.re; o.not = f.not; return ent('feat:' + k, label, group, o); }
  var CATALOGUE = null;
  function catalogue() {
    if (CATALOGUE) return CATALOGUE;
    CATALOGUE = [
      /* Comfort */
      fe('heated', 'Heated seats', 'Comfort', { newStd: true }),
      ent('sp:heatwheel', 'Heated steering wheel', 'Comfort', { re: /heated steering/i }),
      ent('sp:memory', 'Electric or memory seats', 'Comfort', { re: /memory seats|electric (front )?seats|electric.*seat/i }),
      ent('sp:massage', 'Ventilated or massage seats', 'Comfort', { re: /ventilat|massage/i }),
      fe('pano', 'Panoramic roof', 'Comfort', { newNeg: true }),
      fe('keyless', 'Keyless entry', 'Comfort'),
      ent('sp:ambient', 'Ambient lighting', 'Comfort', { re: /ambient/i }),
      /* Technology */
      fe('hud', 'Head-up display', 'Technology'),
      ent('sp:cockpit', 'Live Cockpit Professional', 'Technology', { re: /live cockpit pro/i }),
      ent('sp:wireless', 'Wireless phone charging', 'Technology', { re: /wireless charging|wireless phone charging/i, not: /storage for|prep/i }),
      fe('sound', 'Harman Kardon or better', 'Technology'),
      /* Driver aids */
      ent('sp:carplay', 'Apple CarPlay', 'Technology', { re: /carplay|apple car/i, usedNeg: false, newStd: true }),
      fe('acc', 'Adaptive cruise', 'Driver aids'),
      ent('sp:selfpark', 'Self parking (Parking Assistant)', 'Driver aids', { re: /parking assist/i, newStd: true }),
      ent('sp:parkplus', 'Parking Assistant Plus or 360 camera', 'Driver aids', { re: /parking assist\w*\s+(plus|pro)|surround view|top view|panorama view/i }),
      ent('feat:revcam', 'Reversing camera', 'Driver aids', { newStd: true, test: function (c, kit) {
        var Sx = S(); if (!Sx || !Sx.reversingCamera) return null;
        if (isNewCar(c)) return Sx.reversingCamera({ series: c.series, model: c.model }, { equipment: kit || [], first_reg: new Date().toISOString().slice(0, 10), version: c.description });
        return Sx.reversingCamera(c, (root.ctDetails || {})[c.listing_id]); } }),
      /* Driving feel */
      ent('sp:adaptsusp', 'Adaptive suspension', 'Driving feel', { re: /adaptive (m )?suspension|dynamic damper/i }),
      ent('sp:sportsteer', 'Sport steering', 'Driving feel', { re: /variable sport steering|integral active steering/i }),
      ent('sp:ledlights', 'Adaptive LED or Laser lights', 'Driving feel', { re: /adaptive led|laserlight|bmw laser|matrix/i }),
      /* Look */
      ent('trim:M Sport', 'M Sport', 'Look', { test: function (c, kit) { if (isNewCar(c)) return /\bM Sport\b/i.test(c.description || '') || anyLine(kit, /^M Sport Package/i); return /^M Sport/.test(c.trim || ''); } }),
      ent('trim:M Sport Pro', 'M Sport Pro or Plus', 'Look', { test: function (c, kit) { if (isNewCar(c)) return /M Sport (Pro|Plus)/i.test(c.description || '') || anyLine(kit, /^M Sport Pro/i); return /M Sport (Pro|Plus)/.test(c.trim || ''); } }),
      ent('trim:M Performance', 'M Performance', 'Look', { test: function (c) { if (isNewCar(c)) return /^M\d|^[Xx]M\b|M Performance|^[Xx]\d M\d|^i\d M\d|\bM\d{2,3}[a-z]/.test(c.description || '') ? true : null; return c.trim === 'M Performance'; } }),
      ent('sp:wheels19', 'Large wheels (19 inch or more)', 'Look', { test: function (c, kit) { var w = wheelInches(kit); return w == null ? null : w >= 19; } }),
      /* Interior: new cars show it, used cars do not. Unknown never removes a car. */
      ent('sp:leather', 'Leather or leatherette seats', 'Interior', { test: function (c, kit) {
        if (isNewCar(c) && c.upholstery) return !/fabric|cloth/i.test(c.upholstery);
        return anyLine(seatLines(kit), /leather|sensatec|veganza|merino|vernasca/i) ? true : null; } }),
      ent('sp:fabric', 'Fabric seats', 'Interior', { test: function (c, kit) {
        if (isNewCar(c) && c.upholstery) return /fabric|cloth/i.test(c.upholstery);
        return null; } }),
      /* Light interior: Dan's rules from 28 Oct 2026 in stock-core.js lightInterior (Oyster, Smoke White, Ivory White,
         Silverstone, Canberra Beige are light; Cognac, Tartufo, Mocha and other dark or rich colours are not; no seat colour is unknown) */
      ent('sp:intlight', 'Light interior', 'Interior', { test: function (c, kit) { return S().lightInterior(c, { equipment: kit || [] }); } }),
      ent('sp:intdark', 'Dark interior', 'Interior', { test: function (c, kit) { var l = S().lightInterior(c, { equipment: kit || [] }); return l === null ? null : !l; } }),
      /* Electric and hybrid */
      ent('sp:fastcharge', 'Fast charging', 'Electric and hybrid', { re: /dc fast|fast charging|dc charging|ac fast/i, not: /prep/i, usedNeg: false }),
      /* Practical */
      fe('towbar', 'Tow bar', 'Practical', { newNeg: true }),
      ent('feat:xdrive', 'xDrive all wheel drive', 'Practical', { test: function (c) { return c.drive ? /four|all/i.test(String(c.drive)) : null; } }),
      ent('feat:seven', '7 seats', 'Practical', { test: function (c) { return c.seats == null || c.seats === '' ? null : String(c.seats) === '7'; } }),
      ent('gearbox:Automatic', 'Automatic', 'Practical', { test: function (c) { return c.gearbox ? c.gearbox === 'Automatic' : null; } }),
      ent('gearbox:Manual', 'Manual', 'Practical', { test: function (c) { return c.gearbox ? c.gearbox === 'Manual' : null; } })
    ];
    return CATALOGUE;
  }
  function entryFor(key) { var c = catalogue(); for (var i = 0; i < c.length; i++) if (c[i].key === key) return c[i]; return null; }
  function specOptions() { return catalogue().map(function (e) { return { key: e.key, label: e.label, group: e.group }; }); }
  function specLabel(key) { var e = entryFor(key); return e ? e.label : String(key).replace(/^[a-z]+:/, '').replace(/_/g, ' '); }
  /* true, false, or null when the car's data cannot say. NULL IS NEVER A NO. */
  function hasSpec(car, key) {
    var e = entryFor(key);
    if (!e) {                                  /* an older saved pick the catalogue no longer lists */
      if (key.indexOf('feat:') === 0 && car && car.kind !== 'new_stock') { var det = (root.ctDetails || {})[car.listing_id]; return S().hasFeature(car, det, key.slice(5)); }
      return null; }
    var kit = kitOf(car);
    if (e.newStd && isNewCar(car)) return true;            /* standard on every new BMW */
    if (e.test) { var t = e.test(car, kit); if (t !== undefined) return t; }
    if (!e.re || !kit) return null;
    if (anyLine(kit, e.re, e.not)) return true;
    return (isNewCar(car) ? e.newNeg : e.usedNeg !== false) ? false : null;
  }
  /* Score the picks for any car, used or new. likes add points; a must have removes a car ONLY on a definite no. */
  function specScore(car, p) {
    var o = { sc: 0, why: [], ok: true, notes: [], unconf: false }, must = p.specs_must || [], keys = (p.specs || []).slice(), got = 0;
    must.forEach(function (k) { if (keys.indexOf(k) === -1) keys.push(k); });
    keys.forEach(function (k) { var h = hasSpec(car, k), isMust = must.indexOf(k) !== -1;
      if (h === true) { got++; o.sc += 6; }
      else if (h === false && isMust) o.ok = false;
      else if (h === null && isMust) { o.unconf = true; o.sc -= 2; var n = k === CAM ? CAM_NOTE : 'Not confirmed: ' + specLabel(k); if (o.notes.indexOf(n) === -1) o.notes.push(n); } });
    if (got) o.why.push(got === 1 ? '1 spec you ticked' : got + ' specs you ticked');
    return o;
  }
  /* Fuel is saved as one text value: 'open', a single fuel (older profiles) or a comma list like 'petrol,hybrid'.
     Empty or open means any fuel. A car passes when its fuel fits any chosen type. */
  function fuelList(v) { return [].concat(v == null ? [] : v).join(',').split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(function (x) { return x && x !== 'open'; }); }
  /* Want and Must for fuel, like models, colours and spec: fuel holds every picked fuel, fuel_must the subset tapped
     twice. Profiles saved before fuel_must existed (no array) keep today's behaviour: every picked fuel is a must. */
  function fuelPrefs(p) { p = p || {}; var all = fuelList(p.fuel);
    var must = Array.isArray(p.fuel_must) ? fuelList(p.fuel_must).filter(function (f) { return all.indexOf(f) !== -1; }) : all.slice();
    return { all: all, must: must, want: all.filter(function (f) { return must.indexOf(f) === -1; }), legacy: !Array.isArray(p.fuel_must) }; }
  /* Must is a hard filter (the car has to fit one must have fuel). Want only moves the car up or down the deck. */
  function fuelFit(fk, p) { var fp = fuelPrefs(p);
    var hit = function (l) { return l.some(function (f) { return fk.some(function (k) { return (FUEL_OK[f] || []).indexOf(k) !== -1; }); }); };
    if (!fp.all.length) return { sc: 8, ok: true };
    if (fp.must.length) return hit(fp.must) ? { sc: 20, ok: true, why: 'Your fuel' } : { sc: 0, ok: false };
    return hit(fp.want) ? { sc: 20, ok: true, why: 'A fuel you would like' } : { sc: -6, ok: true }; }
  /* Optional preferred current mileage: a soft preference (boost in band, small dip outside), never a hard filter. */
  var MILEAGE_BANDS = { '0_8k': { min: 0, max: 8000, label: '0 to 8k' }, '8_15k': { min: 8000, max: 15000, label: '8k to 15k' }, '15_25k': { min: 15000, max: 25000, label: '15k to 25k' }, '25k_plus': { min: 25000, max: Infinity, label: '25k plus' } };
  function carMiles(car) { var m = car && car.mileage; if (m == null || m === '') return null; if (typeof m === 'number') return m; var d = String(m).replace(/[^0-9]/g, ''); return d ? +d : null; }
  /* Models: models[] holds every picked model, models_must[] the subset tapped twice. Older profiles have no
     models_must, so their picks count as would like. Any must have model set = the car must be one of them. */
  function modelFit(car, p) {
    var low = function (a) { return (a || []).map(function (m) { return String(m).toLowerCase(); }); };
    var must = low(p.models_must), all = low(p.models).concat(must); if (!all.length) return { sc: 0, ok: true };
    var name = (seriesOf(car) + ' ' + String(car.model || '')).toLowerCase(),
      /* whole names only: an M2 alert must not match an M235 */
      has = function (m) { return new RegExp('(^|[^a-z0-9])' + m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])').test(name); };
    if (must.length && must.some(has)) return { sc: 26, ok: true, why: 'A must have model' };
    if (must.length) return { sc: -6, ok: false };
    if (all.some(has)) return { sc: 22, ok: true, why: 'A model you picked' };
    return { sc: -6, ok: true };
  }
  /* Body or size: tap once for would like (ranks first), twice for must have (a hard filter, like fuel). The must flag
     lives in customers.body_must, mirrored in desk.body_must until that column exists. A car whose shape is not known
     is never hidden for it. */
  function bodyMust(p) { return !!(p && p.body && p.body !== 'any' && (p.body_must === true || (p.desk && p.desk.body_must === true))); }
  function bodyFit(bk, p) {
    if (!p || !p.body || p.body === 'any') return { sc: 0, ok: true };
    bk = bk || []; var hit = bk.some(function (k) { return (BODY_OK[p.body] || []).indexOf(k) !== -1; });
    if (hit) return { sc: bodyMust(p) ? 18 : 15, ok: true, why: bodyMust(p) ? 'Your must have shape' : 'Your shape' };
    return { sc: -12, ok: !(bodyMust(p) && bk.length) };
  }
  /* Returns {score 0..100, reasons[], ok}. ok false = outside a hard limit. */
  /* new cars only: show stock priced up to 5% over the customer's budget (cash price or quoted monthly). Used keeps its own rule. */
  var NEW_LEEWAY = 1.05;
  function hasBudget(p) { return !!p && ((p.budget_type === 'cash' && p.cash_gbp > 0) || (p.budget_type !== 'cash' && p.monthly_gbp > 0)); }
  function score(car, p) {
    p = p || {}; var sc = 40, why = [], ok = true, s = S(), notes = [], unconf = false, maybe = false;
    var isNew = car.kind === 'new', ns = car.kind === 'new_stock';   /* new_stock: a real new car in retailer stock */
    if (ns) return scoreNewStock(car, p);
    if (p.new_used === 'new' && !isNew) return { score: 0, reasons: [], ok: false };
    if (p.new_used === 'used' && isNew) return { score: 0, reasons: [], ok: false };
    var fk = isNew ? car.fuelKeys || [] : [s.fuelKey(car)];
    var ff = fuelFit(fk, p); sc += ff.sc; if (ff.why) why.push(ff.why); if (!ff.ok) ok = false; /* a must have fuel is a hard filter for new and used */
    var bk = isNew ? car.bodyKeys || [] : s.bodyKeys(car);
    var bf = bodyFit(bk, p); sc += bf.sc; if (bf.why) why.push(bf.why); if (!bf.ok) ok = false;
    var mr = modelFit(car, p); sc += mr.sc; if (mr.why) why.push(mr.why); if (!mr.ok) ok = false;
    /* model placeholder cards (no real stock for that model): no price of their own, so the budget test is against
       the cheapest real new BMW in stock today (floor_cash / floor_monthly, set by the app). Below that, hide them. */
    /* a model card has no price of its own: with a budget set, only show it to someone who chose brand new */
    if (isNew && hasBudget(p) && p.new_used !== 'new') ok = false;
    if (isNew) {
      if (p.budget_type === 'cash' && p.cash_gbp > 0 && car.floor_cash && p.cash_gbp * NEW_LEEWAY < car.floor_cash) ok = false;
      if (p.budget_type === 'monthly' && p.monthly_gbp > 0 && car.floor_monthly && p.monthly_gbp * NEW_LEEWAY < car.floor_monthly) ok = false;
    }
    if (!yearOk(car, p.year_from)) ok = false;   /* 'from 2024' is a hard limit (update-2026-11-03-alerts.sql) */
    if (!isNew) {
      if (p.budget_type === 'cash' && p.cash_gbp > 0 && car.price_gbp) {
        var r = car.price_gbp / p.cash_gbp;
        if (r > 1.1) ok = false; else if (r <= 1) { sc += 15; why.push('In your budget'); } else sc += 4;
      }
      if (p.budget_type === 'monthly' && p.monthly_gbp > 0) {
        if (car.finance && car.finance.monthly) {
          var q = car.finance.monthly / p.monthly_gbp;
          if (q > 1.1) ok = false; else if (q <= 1) { sc += 15; why.push('In your monthly budget'); } else sc += 4;
        } else { if (maybeMonthly(car, p)) { maybe = true; sc -= 4; why.push('May be in your monthly budget'); } else ok = false; }   /* no lender quote: the rough estimate decides, never shown */
      }
      var cols = (p.colours || []).filter(function (x) { return x !== 'Any'; }), mustC = p.colours_must || [];
      if (cols.length) { var fam = colourFamily(car);
        if (cols.indexOf(fam) !== -1) { sc += 10; why.push(fam + ', a colour you like'); } else sc -= 4;
        if (mustC.length && mustC.indexOf(fam) === -1) ok = false; }
      var sp = specScore(car, p); sc += sp.sc; sp.why.forEach(function (w) { why.push(w); }); if (!sp.ok) ok = false; sp.notes.forEach(function (n) { notes.push(n); }); if (sp.unconf) unconf = true;
      var bands = (p.mileage_bands || []).filter(function (k) { return MILEAGE_BANDS[k]; }), mi = carMiles(car);
      if (bands.length && mi != null) { if (bands.some(function (k) { var b = MILEAGE_BANDS[k]; return mi >= b.min && mi < b.max; })) { sc += 8; why.push('Mileage you prefer'); } else sc -= 4; }
      var cyr = carYear(car); if (cyr) sc += Math.max(0, Math.min(6, cyr - 2019));
      if (p.annual_mileage > 12000 && /diesel|phev/.test(fk[0] || '')) sc += 3;
      if (car.source === 'forecourt') sc += 2;
      if (justArrived(car)) { sc += 5; why.push('Just arrived'); }   /* a modest nudge, never enough to lift a car past the filters */
    }
    return { score: Math.max(1, Math.min(99, Math.round(sc))), reasons: why, ok: ok, notes: notes, unconfirmed: unconf, budgetMaybe: ok && maybe };
  }
  /* Reversing camera: a must have keeps cars with no clear answer, ranked below confirmed cars with a note.
     A would like gives them no boost. Rules live in stock-core.js reversingCamera. */
  var CAM = 'feat:revcam', CAM_NOTE = 'Check with us: reversing camera not confirmed';
  /* Arrival dates from automation/stock-arrivals.json (the ledger stock.html uses): first morning the repo saw the
     car in a snapshot, keyed by listing id per list. A car already there when the history began has no arrival. */
  var JUST_DAYS = 7;
  function londonDay(d) { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(d || new Date()); } catch (e) { return (d || new Date()).toISOString().slice(0, 10); } }
  function arrivalOf(car, ledger) {
    if (!car || !ledger || !ledger.lists || car.listing_id == null) return null;
    var list = ledger.lists[car.source === 'forecourt' ? 'forecourt' : 'group'];
    var day = list && list.cars && list.cars[String(car.listing_id)];
    return day && day !== list.history_from ? day : null;
  }
  function daysBetween(a, b) { var x = Date.parse(a + 'T00:00:00Z'), y = Date.parse(b + 'T00:00:00Z'); return isNaN(x) || isNaN(y) ? null : Math.round((y - x) / 86400000); }
  function stampArrivals(cars, ledger, today) {
    today = today || londonDay();
    (cars || []).forEach(function (c) { var d = arrivalOf(c, ledger); c.arrived_on = d || null; c.arrived_days = d ? daysBetween(d, today) : null; });
    return cars;
  }
  function justArrived(car) { return !!car && car.arrived_days != null && car.arrived_days >= 0 && car.arrived_days < JUST_DAYS; }
  function arrivedText(car) { var n = car && car.arrived_days; return n == null ? '' : n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n + ' days ago'; }
  /* how many cars arrived after the day of the last visit (dates only, so a same day revisit counts none) */
  function newSince(cars, lastVisitIso) {
    if (!lastVisitIso) return 0; var last = londonDay(new Date(lastVisitIso));
    return (cars || []).filter(function (c) { return c.arrived_on && c.arrived_on > last; }).length;
  }
  /* New stock: in budget only on its actual current price. No discount assumptions. Staff alerts only. */
  function scoreNewStock(car, p) {
    var sc = 38, why = [], ok = true, s = S(), maybe = false;
    if (p.new_used === 'used') return { score: 0, reasons: [], ok: false };
    var fk = [s.fuelKey(car)];
    var ff = fuelFit(fk, p); sc += ff.sc; if (ff.why) why.push(ff.why); if (!ff.ok) ok = false;
    var bk = s.bodyKeys(car) || [];
    var bf = bodyFit(bk, p); sc += bf.sc; if (bf.why) why.push(bf.why); if (!bf.ok) ok = false;
    var mr = modelFit(car, p); sc += mr.sc; if (mr.why) why.push(mr.why); if (!mr.ok) ok = false;
    /* with a cash budget set, a new car with no real price is not shown unless they chose brand new (monthly: see below) */
    if (hasBudget(p) && p.new_used !== 'new' && p.budget_type === 'cash' && !car.price_gbp) ok = false;
    if (p.budget_type === 'cash' && p.cash_gbp > 0 && car.price_gbp) { if (car.price_gbp <= p.cash_gbp) { sc += 15; why.push('In budget at the current price'); } else if (car.price_gbp > p.cash_gbp * NEW_LEEWAY) ok = false; }
    /* monthly: a real figure only with a full representative example (car.finance). Without one, the rough estimate
       (never shown) decides: may fit, keep it with 'ask for figures'; clearly over, hide it. */
    if (p.budget_type === 'monthly' && p.monthly_gbp > 0) { if (car.finance && car.finance.monthly) { if (car.finance.monthly <= p.monthly_gbp) { sc += 15; why.push('In monthly budget at the current price'); } else if (car.finance.monthly > p.monthly_gbp * NEW_LEEWAY) ok = false; }
      else if (maybeMonthly(car, p)) { maybe = true; sc -= 4; why.push('May be in your monthly budget'); }
      else if (car.est_monthly > 0 || p.new_used !== 'new') ok = false; else sc -= 4; }   /* no data for any estimate: brand new only customers still see it, as before */
    var cols = (p.colours || []).filter(function (x) { return x !== 'Any'; }), mustC = p.colours_must || [];
    if (cols.length) { var fam = colourFamily(car); if (cols.indexOf(fam) !== -1) { sc += 10; why.push(fam + ', a colour you like'); } else sc -= 4; if (mustC.length && fam && mustC.indexOf(fam) === -1) ok = false; }
    var notes = [], unconf = false;
    var sp = specScore(car, p); sc += sp.sc; sp.why.forEach(function (w) { why.push(w); }); if (!sp.ok) ok = false; sp.notes.forEach(function (n) { notes.push(n); }); if (sp.unconf) unconf = true;
    return { score: Math.max(1, Math.min(99, Math.round(sc))), reasons: why, ok: ok, notes: notes, unconfirmed: unconf, budgetMaybe: ok && maybe };
  }
  /* Rough monthly for a car with no lender quote (used with no quote, or new stock whose quote no longer matches the price).
     NEVER shown to anyone: it only decides whether a monthly-budget customer may be in budget ('ask for figures') or is
     clearly over (hidden). est_monthly is stamped on the car by stampEstimates, which rank/pickLatest/noStock call.
     1) new stock with an out of date lender quote: that quote's monthly, scaled by (price - deposit) / (old cash price - deposit).
     2) otherwise the median monthly-to-price ratio of comparable quoted cars in the same list (same new/used, price within
        25%, used within 1 year of age), at least 3 of them, else all quoted cars of that type, times this car's price. */
  var EST_KEEP = 1.15;   /* the estimate is rough: anything up to 15% over budget 'may be in budget'; beyond that is clearly over */
  function quoteRatio(c) { return c && c.finance && c.finance.monthly && c.price_gbp > 0 ? c.finance.monthly / c.price_gbp : null; }
  function estimateMonthly(car, cars) {
    if (!car || car.kind === 'new' || !(car.price_gbp > 0)) return null;
    var sq = car.stale_quote, p = car.price_gbp;
    if (sq && sq.monthly > 0 && sq.cash_price > 0) { var dep = sq.deposit > 0 && sq.deposit < Math.min(p, sq.cash_price) ? sq.deposit : 0; return Math.round(sq.monthly * (p - dep) / (sq.cash_price - dep)); }
    var ns = car.kind === 'new_stock', y = parseInt(car.year, 10);
    var pick = function (tight) { return (cars || []).filter(function (c) { if (c === car || c.kind === 'new' || (c.kind === 'new_stock') !== ns || !quoteRatio(c)) return false;
        if (!tight) return true; if (Math.abs(c.price_gbp - p) / p > 0.25) return false;
        if (!ns) { var cy = parseInt(c.year, 10); if (!y || !cy || Math.abs(cy - y) > 1) return false; } return true; }).map(quoteRatio).sort(function (a, b) { return a - b; }); };
    var rs = pick(true); if (rs.length < 3) rs = pick(false); if (!rs.length) return null;
    var m = rs.length % 2 ? rs[(rs.length - 1) / 2] : (rs[rs.length / 2 - 1] + rs[rs.length / 2]) / 2;
    return Math.round(m * p);
  }
  /* 'Nothing in your budget': how far the cheapest car that fits everything else is from the budget, in the customer's own
     terms. Monthly budgets use real lender monthly figures only (never the hidden rough estimate); cash budgets the cash price. */
  function budgetGap(cars, p) { p = p || {}; var real = (cars || []).filter(function (c) { return c && c.kind !== 'new'; }), asc = function (a, b) { return a - b; };
    if (p.budget_type === 'monthly') { if (!(p.monthly_gbp > 0) || !real.length) return null;
      var q = real.map(function (c) { return c.finance && c.finance.monthly; }).filter(function (v) { return v > 0; }).sort(asc);
      return { type: 'monthly', budget: p.monthly_gbp, from: q.length ? q[0] : null, over: q.length ? Math.round((q[0] - p.monthly_gbp) * 100) / 100 : null }; }
    if (p.budget_type === 'cash' && p.cash_gbp > 0) { var pr = real.map(function (c) { return c.price_gbp; }).filter(function (v) { return v > 0; }).sort(asc);
      return pr.length ? { type: 'cash', budget: p.cash_gbp, from: pr[0], over: pr[0] - p.cash_gbp } : null; }
    return null; }
  /* SwipeToDrive's FCA credit broker line: the one place the dealership's legal name appears (BETA rule, 26 Nov 2026), with no site name */
  var STD_BROKER = 'Finance is arranged by Stephen James (Automotive) Limited trading as Hedin Automotive, an Appointed Representative of ITC Compliance Limited (FRN 313486), authorised and regulated by the Financial Conduct Authority. A credit broker, not a lender. Guarantees and indemnities may be required.';
  function budgetGapText(g, who) { if (!g) return ''; who = who || 'us';
    if (g.type === 'cash') return 'The cheapest used car that fits everything else you chose is ' + gbp(g.from) + '. Raise your budget to see what is close, or ask ' + who + ' what is coming in.';
    if (!g.from) return 'None of the cars that fit everything else you chose has a monthly figure yet. Ask ' + who + ' for figures, or raise your monthly budget.';
    return 'The lowest monthly payment on a car that fits everything else you chose is ' + gbp2(g.from) + ' a month' + (g.over > 0 ? ', ' + gbp2(g.over) + ' over your ' + gbp(g.budget) + ' a month budget' : '') +
      '. That is the lender\'s representative example, so a bigger deposit or longer term can bring it down. Raise your monthly budget to see what is close, or ask ' + who + '.'; }
  function stampEstimates(cars) { (cars || []).forEach(function (c) { if (c && c.kind !== 'new' && !(c.finance && c.finance.monthly) && c.est_monthly === undefined) c.est_monthly = estimateMonthly(c, cars); }); return cars; }
  function maybeMonthly(car, p) { var e = car.est_monthly; return !!(e > 0 && p && p.monthly_gbp > 0 && e <= p.monthly_gbp * EST_KEEP); }
  /* for the card and detail views: show 'This may be in budget, ask us for figures' instead of a monthly price */
  function budgetMaybe(car, p) { return !!(car && car.kind !== 'new' && !(car.finance && car.finance.monthly) && p && p.budget_type === 'monthly' && maybeMonthly(car, p)); }
  /* Real new car in retailer stock (lookup/new-stock.json). The id 'NEW' + order number is the same one the alerts job
     stores in stock_seen, so app, alerts and buy requests all agree. Monthly only with a complete representative example. */
  var FE_NEED = ['product', 'lender', 'apr', 'monthly', 'payments', 'term_months', 'deposit', 'cash_price', 'amount_of_credit', 'final_payment', 'total_payable', 'annual_mileage'];
  function newStockFinance(fe) {
    if (!fe || FE_NEED.some(function (k) { return fe[k] == null || fe[k] === ''; })) return null;
    var ex = fe.product + ' from ' + fe.lender + '. ' + fe.payments + ' monthly payments of ' + gbp2(fe.monthly) + ', customer deposit ' + gbp2(fe.deposit) +
      ', cash price ' + gbp2(fe.cash_price) + ', amount of credit ' + gbp2(fe.amount_of_credit) + ', optional final payment ' + gbp2(fe.final_payment) +
      ', total amount payable ' + gbp2(fe.total_payable) + ', ' + fe.term_months + ' month agreement, ' + Number(fe.annual_mileage).toLocaleString('en-GB') + ' miles a year, representative APR ' + fe.apr + '%.' +
      ' The final payment and totals are worked out from the figures BMW publish and are not a quotation.';
    return { monthly: fe.monthly, product: fe.product, representative_example: ex, legal: 'Finance subject to status, 18+, UK residents. Stephen James (Automotive) Limited trading as Hedin Automotive acts as a credit broker and not a lender.' };
  }
  function fromNewStock(c) { var f = newStockFinance(c.finance_example);
    return { kind: 'new_stock', reg: 'NEW' + c.order_number, id: String(c.order_number), order_number: String(c.order_number), model: c.range || ('BMW ' + c.description), description: c.description, series: c.series,
      colour: c.colour, fuel: c.fuel, gearbox: c.transmission, transmission: c.transmission, drive: c.drive, seats: c.seats, upholstery: c.upholstery, wheels: c.wheels,
      price: c.price || (c.price_gbp ? gbp(c.price_gbp) : ''), price_gbp: c.price_gbp, monthly_gbp: f ? c.monthly_gbp : null, finance: f,
      lead_min: c.lead_time_weeks_min, lead_max: c.lead_time_weeks_max, on_hold: !!c.on_hold, image: c.image || '', images: (c.images || []).slice(0, 10), standard: c.standard || [], options: c.options || [] }; }
  /* The deck reads lookup/new-stock-lite.json; the full record for one car (lookup/order/<order>.json) is fetched
     when the customer opens it and merged in here: pictures, equipment and the rest of the specification. */
  function mergeNewDetail(car, d) { if (!car || !d) return car;
    var x = fromNewStock(d); ['description', 'colour', 'fuel', 'gearbox', 'transmission', 'drive', 'seats', 'upholstery', 'wheels', 'image'].forEach(function (k) { if (x[k] != null && x[k] !== '') car[k] = x[k]; });
    if (x.images && x.images.length) car.images = x.images;
    if (car.offer && car.offer.image) { car.image = car.offer.image; car.images = [car.offer.image].concat((car.images || []).filter(function (u) { return u !== car.offer.image; })).slice(0, 10); }
    car.standard = x.standard; car.options = x.options; car.detail = true; return car; }
  /* Brand new stock: the monthly comes only from the lender's own quote for that car (lookup/new-stock-quotes.json,
     checked by dsfinance.js newOk: complete, adds up, matches the price, in date, file fresh). A car without a good
     quote shows no monthly, so a monthly budget never matches it on a guess. fin is window.dsFin. */
  function applyLenderQuotes(cars, file, fin, now) { var q = (file && file.quotes) || {}, gen = file && file.generated_at;
    (cars || []).forEach(function (c) { if (c.kind !== 'new_stock') return; var e = q[String(c.order_number)];
      if (fin && e && fin.newOk(c, e, gen, now)) { c.finance = { monthly: e.monthly, product: e.product, lender: e.lender, representative_example: fin.newRep(e), legal: STD_BROKER, source: 'lender' }; c.monthly_gbp = e.monthly; }
      else { c.finance = null; c.monthly_gbp = null; c.est_monthly = undefined;   /* re-estimated by stampEstimates */
        c.stale_quote = e && e.monthly > 0 && e.cash_price > 0 ? { monthly: e.monthly, cash_price: e.cash_price, deposit: e.deposit } : null; } });
    return cars; }
  /* the retailer's own new car stock deals (lookup/new-offers.json, kept by hand from the retailer offers page and the BMW
     Financial Services quote each deal links to). A deal sits on top of the real stock car with the same order number:
     its monthly, deposit, contribution and saving replace the standard lender quote for that car. Only an active deal,
     inside its valid_to, whose figures add up (deposit + contribution + payments x monthly, plus the final payment on
     PCP, equals the total payable) is used; anything else leaves the car exactly as it was. No figure is ever worked out. */
  var OFFER_NEED = ['monthly', 'payments', 'term_months', 'customer_deposit', 'cash_price', 'annual_mileage', 'total_payable', 'product'];
  function offerOk(o, now) { if (!o || o.active === false || !o.order_number) return false;
    if (OFFER_NEED.some(function (k) { return o[k] == null || o[k] === ''; })) return false;
    var vt = o.valid_to ? Date.parse(o.valid_to + (String(o.valid_to).length === 10 ? 'T23:59:59Z' : '')) : NaN;
    if (!vt || vt < (now || Date.now())) return false;
    var pcp = o.apr != null;
    if (pcp && ['amount_of_credit', 'final_payment', 'charge_for_credit'].some(function (k) { return o[k] == null; })) return false;
    var t = o.customer_deposit + (o.deposit_contribution || 0) + o.payments * o.monthly + (pcp ? o.final_payment : 0);
    return Math.abs(t - o.total_payable) <= 0.05; }
  function offerDeposit(o) { return o.customer_deposit + (o.deposit_contribution || 0); }
  /* the full figures in plain words, same style as the lender examples (no dashes) */
  function offerRep(o) { var pcp = o.apr != null, dc = o.deposit_contribution > 0;
    return (o.product + ', ' + o.term_months + ' months. ' + o.payments + ' monthly payments of ' + gbp2(o.monthly) + '. ' +
      'Cash price ' + gbp2(o.cash_price) + '. Customer deposit ' + gbp2(o.customer_deposit) + '. ' +
      (dc ? 'Plus ' + gbp2(o.deposit_contribution) + ' ' + (o.deposit_contribution_label || 'deposit contribution') + '. ' : '') +
      (pcp ? 'Total amount of credit ' + gbp2(o.amount_of_credit) + '. Optional final payment ' + gbp2(o.final_payment) + '. ' : '') +
      'Total amount payable ' + gbp2(o.total_payable) + '. ' + (pcp ? 'Total charge for credit ' + gbp2(o.charge_for_credit) + '. ' : '') +
      Number(o.annual_mileage).toLocaleString('en-GB') + ' miles a year' + (o.excess_pence != null ? ', ' + o.excess_pence + 'p per excess mile' : '') + '. ' +
      (pcp ? o.apr + '% APR representative.' : '')).trim(); }
  function applyOffers(cars, file, now) { var list = (file && file.offers) || [], legal = (file && file.legal) || 'Finance subject to status. 18+. T&Cs apply.', by = {};
    list.forEach(function (o) { if (offerOk(o, now)) by[String(o.order_number)] = o; });
    (cars || []).forEach(function (c) { if (c.kind !== 'new_stock') return; var o = by[String(c.order_number)]; if (!o) return;
      c.offer = { badge: o.badge || 'NEW \u2022 UNREGISTERED', label: o.label || 'Deal', monthly: o.monthly, deposit: offerDeposit(o), customer_deposit: o.customer_deposit,
        deposit_contribution: o.deposit_contribution || 0, deposit_contribution_label: o.deposit_contribution_label || '', saving: o.saving || null, retailer_contribution: o.retailer_contribution || 0, recommended_otr: o.recommended_otr || null,
        product: o.product, term_months: o.term_months, valid_to: o.valid_to, quote_url: o.quote_url || '', image: o.image || '', image_alt: o.image_alt || '', legal: legal };
      c.finance = { monthly: o.monthly, product: o.product, representative_example: offerRep(o), legal: legal, source: 'offer' };
      c.monthly_gbp = o.monthly; c.est_monthly = undefined; c.stale_quote = null; c.deal = true;
      if (o.image) { c.images = [o.image].concat((c.images || []).filter(function (u) { return u !== o.image; })).slice(0, 10); c.image = o.image; } });
    return cars; }
  /* does a real stock car stand in for a model placeholder (MBG list name)? M cars only cover M names. */
  var BODY = ['gran coupe', 'active tourer', 'convertible', 'touring', 'saloon', 'coupe'];
  function nrm(x) { return String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^bmw\s+/, '').replace(/\s+/g, ' ').trim(); }
  function isMCar(d) { return /^m\d|^(x\d|i\w{1,2}) m\d|^\w+ m$/.test(d); }
  function covers(stock, name) {
    var n = nrm(name), d = nrm(stock.description || stock.model), sr = nrm(stock.series);
    var body = BODY.filter(function (b) { return n.indexOf(b) !== -1; })[0] || '';
    if (body) { if (d.indexOf(body) === -1) return false; if (body === 'coupe' && d.indexOf('gran coupe') !== -1) return false; }
    var core = BODY.reduce(function (a, b) { return a.replace(b, ''); }, n).trim();
    if (isMCar(n)) { var tok = core.split(' ')[0]; return (d === tok || d.indexOf(tok + ' ') === 0) && (core.split(' ').length < 2 || d.indexOf(core) === 0); }
    if (isMCar(d)) return false;
    return sr === core || d.indexOf(core + ' ') === 0;
  }

  /* Why a chosen model has nothing to show, worked out from the real stock (used cars and new cars in stock;
     model placeholder cards are not stock). One entry per chosen model with no car that fits:
     none     nothing of that model in stock at all
     budget   stock exists, the budget is what rules it out
     filter   stock exists, one other choice rules it out (fuel, new or used, must have colour, must have spec)
     narrow   stock exists, only the mix of choices together rules it out
     Counts are real counts from the stock passed in. No prices, dates or promises. */
  function hasModel(car, m) { var n = (seriesOf(car) + ' ' + String(car.model || '') + ' ' + String(car.description || '')).toLowerCase();
    return new RegExp('(^|[^a-z0-9])' + String(m).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])').test(n); }
  function isMModel(m) { m = String(m).trim().toLowerCase(); return /^m\d/.test(m) || /^(x\d|i\w{1,2})\s?m(\d|$)/.test(m) || /^xm$/.test(m); }
  var LOOSEN = [
    ['budget', function (p) { return Object.assign({}, p, { cash_gbp: 0, monthly_gbp: 0 }); }],
    ['fuel', function (p) { return Object.assign({}, p, { fuel: 'open', fuel_must: [] }); }],
    ['new_used', function (p) { return Object.assign({}, p, { new_used: 'both' }); }],
    ['colours', function (p) { return Object.assign({}, p, { colours_must: [] }); }],
    ['specs', function (p) { return Object.assign({}, p, { specs_must: [] }); }]];
  function noStock(cars, p) { p = p || {}; var seen = {}, out = []; stampEstimates(cars);
    var models = [].concat(p.models_must || [], p.models || []).filter(function (m) { var k = String(m).toLowerCase(); if (!m || seen[k]) return false; seen[k] = 1; return true; });
    var real = (cars || []).filter(function (c) { return c.kind !== 'new'; });
    models.forEach(function (m) {
      var q = Object.assign({}, p, { models: [m], models_must: [m] }), mine = real.filter(function (c) { return hasModel(c, m); });
      var ok = function (pp) { return mine.filter(function (c) { return score(c, pp).ok; }).length; };
      if (mine.length && ok(q)) return;
      var x = { model: m, m_car: isMModel(m), total: mine.length, used: mine.filter(function (c) { return c.kind !== 'new_stock'; }).length,
        new_avail: false };
      /* ordering new is only offered when a new one could fit their budget; a model card counts only with no budget or for someone who chose new */
      var news = (cars || []).filter(function (c) { return (c.kind === 'new' || c.kind === 'new_stock') && hasModel(c, m); });
      /* the budget indicator is the cheapest new one of that model in stock today, on its real price or lender quote;
         with no new one of that model in stock there is no indicator, so ordering new is only offered with no budget set
         (or to someone who chose brand new, where the model card already passed its own checks) */
      x.new_avail = !hasBudget(p) ? news.length > 0 : news.some(function (c) { return (c.kind === 'new_stock' || p.new_used === 'new') && score(c, q).ok; });
      x.budget_set = hasBudget(p);
      if (!mine.length) { x.kind = news.length && x.budget_set && !x.new_avail && news.some(function (c) { return c.kind === 'new_stock' && score(c, Object.assign({}, q, { cash_gbp: 0, monthly_gbp: 0 })).ok; }) ? 'budget' : 'none'; out.push(x); return; }
      var best = null; LOOSEN.forEach(function (l, i) { var n = ok(l[1](q)); if (n && (!best || (best.k !== 'budget' && n > best.n))) best = { k: l[0], n: n }; });
      if (best && best.k === 'budget') { x.kind = 'budget'; x.freed = best.n; }
      else if (best) { x.kind = 'filter'; x.filter = best.k; x.freed = best.n; x.electric_only = best.k === 'fuel' && fuelPrefs(p).must.join() === 'electric'; x.fuel = fuelPrefs(p).must.map(function (f) { return f === 'phev' ? 'plug in hybrid' : f; }); x.new_used = p.new_used; }
      else x.kind = 'narrow';
      out.push(x); });
    return out; }
  /* Plain words for one noStock entry. o.alerts: true when this customer gets match alerts. o.guest: on a swipe link. */
  function noStockText(x, o) { o = o || {}; var m = x.model, n = x.total, cars = n === 1 ? '1 ' + m : n + ' ' + m + ' cars', is = n === 1 ? 'it' : 'they';
    var alerts = o.alerts ? 'You will be notified when one comes into stock.' : 'Turn on alerts and you will be notified when one comes into stock.';
    if (x.kind === 'none') {
      if (x.m_car) return 'No ' + m + ' in stock right now, as M cars rarely come into approved used stock and tend to sell quickly. ' + alerts;
      if (x.new_avail) return 'No used ' + m + ' in stock right now, but it is available new. ' + alerts;
      return 'No ' + m + ' in stock right now. ' + alerts; }
    if (x.kind === 'budget') return 'Your budget does not stretch to the ' + m + ' based on the parameters you set.';
    if (x.kind === 'filter') {
      if (x.filter === 'fuel') return x.electric_only ? 'We have ' + cars + ' in stock, but none are electric.' : 'We have ' + cars + ' in stock, but none are ' + x.fuel.join(' or ') + '.';
      if (x.filter === 'new_used') return 'We have ' + cars + ' in stock, but ' + (n === 1 ? 'it is not' : 'none are') + ' ' + (x.new_used === 'new' ? 'brand new' : 'used') + '.';
      if (x.filter === 'colours') return 'We have ' + cars + ' in stock, but ' + (n === 1 ? 'it is not' : 'none are') + ' in your must have colour.';
      if (x.filter === 'specs') return 'We have ' + cars + ' in stock, but ' + (n === 1 ? 'it does not' : 'none') + ' have your must have spec.';
    }
    return 'We have ' + cars + ' in stock, but ' + (n === 1 ? 'it does not' : 'none') + ' fit all your choices together.'; }
  /* when must haves are what keeps the deck small: say so, and how to open it up (tap the chip once instead) */
  function mustNote(p) { p = p || {}; var mm = (p.models_must || []).length, ms = (p.specs_must || []).length, mf = Array.isArray(p.fuel_must) ? fuelPrefs(p).must.length : 0;
    if (!mm && !ms && !mf) return '';
    var parts = [mm ? (mm === 1 ? 'a must have model' : 'must have models') : '', ms ? (ms === 1 ? 'a must have spec' : 'must have spec') : '', mf ? (mf === 1 ? 'a must have fuel' : 'must have fuels') : ''].filter(Boolean);
    var what = !mf ? (mm && ms ? 'must have models and spec' : parts[0]) : parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0];
    return 'You have ' + what + ' set, so you only see cars that match, with no other suggestions. Make it a would like (one tap) to see other suggestions too.'; }
  /* the one tap widen for an entry: a profile patch, or null */
  function noStockWiden(x) { if (x.kind !== 'filter') return null;
    return { fuel: { label: 'Show any fuel', patch: { fuel: 'open', fuel_must: [] } }, new_used: { label: 'Show new and used', patch: { new_used: 'both' } },
      colours: { label: 'Any colour is fine', patch: { colours_must: [] } }, specs: { label: 'Make spec a would like', patch: { specs_must: [] } } }[x.filter] || null; }
  /* A real car (used or new in stock) with no photograph yet: Hedin list a car before it is photographed, so a
     morning's arrivals can all read "Photos coming soon". They go behind every car that has pictures (Dan,
     27 November 2026: "All the used car photos appear to have dropped out", when the first five cards were the
     five cars listed that morning). Never removed, only moved back; model placeholders (kind new) are not cars. */
  function photoless(c) { return !!c && c.kind !== 'new' && !(c.images && c.images.length) && !c.image; }
  function rank(cars, p) { stampEstimates(cars);
    return cars.map(function (c) { var r = score(c, p); return { car: c, score: r.score, reasons: r.reasons, ok: r.ok, notes: r.notes || [], unconfirmed: !!r.unconfirmed, budgetMaybe: !!r.budgetMaybe }; })
      .filter(function (x) { return x.ok; }).sort(function (a, b) { return (a.unconfirmed - b.unconfirmed) || (photoless(a.car) - photoless(b.car)) || (b.score - a.score); });
  }
  function waText(car, who) {
    if (car.kind === 'new_stock') return 'Hi' + (who ? ' ' + who : '') + ', a new ' + car.model + (car.colour ? ' in ' + car.colour : '') + ' has come into stock that could suit you. Shall I put a quote together?';
    var hi = 'Hi' + (who ? ' ' + who : '') + ', ';
    if (car.kind === 'new') return hi + 'I matched with a new BMW ' + car.model + ' on Dan Sells Finder. Can we talk options?';
    return hi + 'I matched with the ' + car.model + (car.year ? ' (' + car.year + ')' : '') + ', reg ' + normReg(car.reg) + ', on Dan Sells Finder. Is it still available?';
  }
  function waLink(number, car, who) { return 'https://wa.me/' + (number || DAN_WA) + '?text=' + encodeURIComponent(waText(car, who)); }
  var gbp = function (n) { return '\u00a3' + Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 }); };
  var gbp2 = function (n) { return '\u00a3' + Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  /* Monthly figure only together with the lender's full representative example */
  function finance(car) {
    var f = car && car.finance;
    if (!f || !f.monthly || !f.representative_example) return null;
    return { monthly: gbp2(f.monthly), headline: gbp2(f.monthly) + ' a month, ' + f.product, example: f.representative_example, legal: f.legal || '' };
  }
  /* Send customer latest stock: their current top matches, real cars only (no model placeholders), sold or
     removed cars left out, in stock preferred (forecourt, then group, then new in retailer stock), best first. */
  function pickLatest(cars, p, n) {
    var rank = { forecourt: 0, group: 1 }; stampEstimates(cars);
    return (cars || []).filter(function (c) { return c && c.kind !== 'new' && (!c.status || c.status === 'in_stock') && !c.removed_at; })
      .map(function (c) { var r = score(c, p || {}); return { car: c, score: r.score, ok: r.ok, reasons: r.reasons, notes: r.notes || [], unconfirmed: !!r.unconfirmed, budgetMaybe: !!r.budgetMaybe }; })
      .filter(function (x) { return x.ok && x.score >= 55; })
      .sort(function (a, b) { var ra = a.car.kind === 'new_stock' ? 2 : (rank[a.car.source] != null ? rank[a.car.source] : 1), rb = b.car.kind === 'new_stock' ? 2 : (rank[b.car.source] != null ? rank[b.car.source] : 1);
        return (a.unconfirmed - b.unconfirmed) || (b.score - a.score) || (ra - rb); })
      .slice(0, n || 6);
  }
  root.ctMatch = { seriesOf: seriesOf, plateYear: plateYear, carYear: carYear, bodyMust: bodyMust, bodyFit: bodyFit, BODY_OK: BODY_OK, variantOf: variantOf, modelOk: modelOk, yearOk: yearOk, applyLenderQuotes: applyLenderQuotes, applyOffers: applyOffers, offerOk: offerOk, offerRep: offerRep, hasBudget: hasBudget, mustNote: mustNote, noStock: noStock, noStockText: noStockText, noStockWiden: noStockWiden, hasModel: hasModel, isMModel: isMModel, colourFamily: colourFamily, specOptions: specOptions, hasSpec: hasSpec, FAMILY: FAMILY, DAN_WA: DAN_WA, normReg: normReg, score: score, rank: rank, photoless: photoless, fromNewStock: fromNewStock, mergeNewDetail: mergeNewDetail, waLink: waLink, waText: waText, finance: finance, gbp: gbp, covers: covers, stampArrivals: stampArrivals, arrivalOf: arrivalOf, justArrived: justArrived, arrivedText: arrivedText, newSince: newSince, londonDay: londonDay, JUST_DAYS: JUST_DAYS, newStockFinance: newStockFinance, fuelList: fuelList, fuelPrefs: fuelPrefs, fuelFit: fuelFit, MILEAGE_BANDS: MILEAGE_BANDS, carMiles: carMiles, modelFit: modelFit, pickLatest: pickLatest, stampEstimates: stampEstimates, estimateMonthly: estimateMonthly, budgetMaybe: budgetMaybe, budgetGap: budgetGap, budgetGapText: budgetGapText, EST_KEEP: EST_KEEP, CAM_NOTE: CAM_NOTE, specLabel: specLabel, specGroups: GROUPS, STD_BROKER: STD_BROKER };
})(typeof window !== 'undefined' ? window : globalThis);
