/* Old stock.html filter links open the same search in Dan Sells Finder (One World, Tuesday).
   Only selections the Finder can show exactly are moved: every car stock.html would list appears in the Finder, matching cars
   first, near misses after (proved for 40 link shapes; see the PR). Anything else (no filters, colour, year, seats, search text,
   sort, deposit, lower price bands, saloon or coupe shapes, a single fuel sub-type, all=1) stays on this page exactly as before.
   The GA4 page view and a finder_redirect event are sent first (or after 0.9s at most), so these visits still show in analytics. */
/* stock.html → Dan Sells Finder link translator (pure; inlined in stock.html). Returns a /finder/ URL, or null to stay. */
function dsStockToFinder(search, MAP) {
  var p = new URLSearchParams(search || ''), r = { budget_type: 'cash', cash_gbp: 0, monthly_gbp: 0, flexible: false, new_used: 'used',
    body: [], body_must: true, fuel: [], fuel_must: true, models: [], models_must: true, max_miles: 0, year_from: 0 };
  var keep = new URLSearchParams(), any = false, ok = true;
  function list(k) { return (p.get(k) || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean); }
  /* bands that start at zero only: a lower bound (20k to 30k) has no Finder equivalent */
  function topOf(vals, order, alias, tops) { var set = {};
    vals.forEach(function (v) { (alias[v] || [v]).forEach(function (x) { set[x] = 1; }); });
    var n = Object.keys(set).length; if (!n) return 0;
    for (var i = 0; i < n; i++) if (!set[order[i]]) return -1;
    return tops[order[n - 1]] || -1; }
  p.forEach(function (v, k) {
    if (/^(utm_[a-z]+|gclid|fbclid|ref)$/.test(k)) { keep.append(k, v); return; }
    if (MAP.ok.indexOf(k) === -1) ok = false; });
  if (!ok) return null;
  if (p.has('price')) { var t = topOf(list('price'), ['u20', '20to30', '30to50', '50to70', 'o70'], { u30: ['u20', '20to30'], o50: ['50to70', 'o70'] },
      { u20: 19999, '20to30': 29999, '30to50': 49999, '50to70': 69999 }); if (t <= 0) return null; r.budget_type = 'cash'; r.cash_gbp = t; any = true; }
  if (p.has('monthly')) { if (p.has('price') || !MAP.monthly) return null;
    var tm = topOf(list('monthly'), ['u300', '300to400', '400to500', '500to700'], { u400: ['u300', '300to400'], u500: ['u300', '300to400', '400to500'], u700: ['u300', '300to400', '400to500', '500to700'] },
      { u300: 300, '300to400': 400, '400to500': 500, '500to700': 700 }); if (tm <= 0) return null; r.budget_type = 'monthly'; r.monthly_gbp = tm; any = true; }
  if (p.has('miles')) { var tmi = topOf(list('miles'), ['u10', '10to20', '20to40'], { u20: ['u10', '10to20'], u40: ['u10', '10to20', '20to40'] },
      { u10: 10000, '10to20': 20000, '20to40': 40000 }); if (tmi <= 0) return null; r.max_miles = tmi; any = true; }
  /* a stock.html selection maps only when it is exactly a union of whole Finder groups (so the Finder shows the same cars) */
  function groups(vals, G) { var sel = {}, cov = {}, out = []; vals.forEach(function (v) { sel[v] = 1; });
    Object.keys(G).forEach(function (g) { if (G[g].every(function (v) { return sel[v]; })) { out.push(g); G[g].forEach(function (v) { cov[v] = 1; }); } });
    return Object.keys(sel).every(function (v) { return cov[v]; }) ? out : null; }
  var b = list('body'); if (b.length) { r.body = groups(b, MAP.body); if (!r.body) return null; any = true; }
  var f = list('fuel'); if (f.length) { r.fuel = groups(f, MAP.fuel); if (!r.fuel) return null; any = true; }
  var s = list('series'); if (s.length) { for (var k = 0; k < s.length; k++) if (!MAP.series.test(s[k])) return null; r.models = s; any = true; }
  if (!any) return null;
  var enc = btoa(unescape(encodeURIComponent(JSON.stringify(r))));
  var q = new URLSearchParams(); q.set('s', enc); keep.forEach(function (v, k) { q.append(k, v); });
  return '/finder/?' + q.toString();
}
var DS_MAP_ALL = { ok: ['price', 'monthly', 'miles', 'body', 'fuel', 'series'], monthly: true,
  /* Finder group: the stock.html values it covers. Proven equal by prove.js; saloon and coupe shapes have no exact Finder group, so they stay */
  body: { suv: ['suv', 'suv-coupe'], estate: ['estate'], hatchback: ['hatch'], mpv: ['mpv'] },
  fuel: { petrol: ['petrol', 'mhev-petrol'], diesel: ['diesel', 'mhev-diesel'], electric: ['electric'], hybrid: ['phev', 'mhev-petrol', 'mhev-diesel'] },
  series: /^([1-8] Series|X[1-7]|XM|iX[1-3]?|i[3-7]|Z4|M[2-8])$/ };
(function () { try {
  var u = dsStockToFinder(location.search, DS_MAP_ALL); if (!u) return;
  document.documentElement.style.visibility = 'hidden';
  var gone = false; function go() { if (gone) return; gone = true; location.replace(u); }
  gtag('event', 'finder_redirect', { from_query: location.search.slice(0, 100), event_callback: go, event_timeout: 800 });
  setTimeout(go, 900);
} catch (e) { document.documentElement.style.visibility = ''; } })();
