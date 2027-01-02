/* Follow ups data review: finds records that need a look and suggests a fix. Pure logic, no network, runs in the browser
   after unlock and in node (tests). Nothing is changed here: followups-ui.js shows each suggestion and Dan approves it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./followups-core.js'));
  else root.FollowUpsReview = factory(root.FollowUps);
})(typeof self !== 'undefined' ? self : this, function (F) {
  'use strict';
  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  function days(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5); }
  function phoneKey(p) { var n = String(p || '').replace(/\D/g, ''); if (n.indexOf('0044') === 0) n = n.slice(2); if (n.indexOf('44') === 0) n = '0' + n.slice(2).replace(/^0/, ''); return n; }
  function regKey(r) { return String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function emailKey(e) { return String(e || '').trim().toLowerCase(); }
  /* which BMW: X1, IX3, I4, M3, Z4, or "3 SERIES" for 320i, M340i and 3 Series alike */
  function model(car) { var s = ' ' + String(car || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ', m;
    if ((m = / (IX[1-9]?|X[1-7]|Z4) /.exec(s))) return m[1];
    if ((m = / (I[3-8]) /.exec(s))) return m[1];
    if ((m = / M?([1-8])\d\d[A-Z]* /.exec(s))) return m[1] + ' SERIES';
    if ((m = / (M[2-8]) /.exec(s))) return m[1];
    if ((m = / ([1-8]) SERIES /.exec(s))) return m[1] + ' SERIES';
    return ''; }
  function tidyName(n) { var t = String(n || '').trim().replace(/\s+/g, ' ');
    if (t.length > 1 && (t === t.toLowerCase() || t === t.toUpperCase())) t = t.toLowerCase().replace(/(^|[\s'-])([a-z])/g, function (x, a, b) { return a + b.toUpperCase(); });
    return t; }
  function sentCount(r) { return (r.history || []).filter(function (h) { return !h.skipped; }).length; }
  function withPatch(rec, patch) { return F.withDue(Object.assign({}, rec, patch)); }

  /* the handovers this record could be. Each handover: {out, reg, type, car, order_date} */
  function candidates(rec, handovers, used) {
    if (rec.path === 'kit') return [];
    var reg = regKey(rec.reg), mine = model(rec.car);
    if (reg) return handovers.filter(function (h) { return regKey(h.reg) === reg; });
    return handovers.filter(function (h) { if (used[regKey(h.reg)]) return false; var theirs = model(h.car);
      if (mine && theirs && mine !== theirs) return false;
      var gap = days(rec.start, h.out), same = mine && mine === theirs; return gap >= -45 && gap <= (same ? 120 : 45); })
      .map(function (h) { return { h: h, same: !!mine && mine === model(h.car), gap: Math.abs(days(rec.start, h.out)) }; })
      .sort(function (a, b) { return (b.same - a.same) || (a.gap - b.gap); }).map(function (x) { return Object.assign({ sameModel: x.same }, x.h); }); }
  function handoverPatch(rec, h) { var p = { start: h.out }; if (h.reg) p.reg = regKey(h.reg); if (!rec.car && h.car) p.car = 'BMW ' + h.car;
    if (rec.purchaseDate && rec.purchaseDate > h.out) p.purchaseDate = h.order_date && h.order_date <= h.out ? h.order_date : null;
    return p; }

  function scan(recs, handovers, today) {
    var out = [], used = {}; handovers = handovers || [];
    recs.forEach(function (r) { if (r.reg) used[regKey(r.reg)] = 1; });
    function add(r, key, f) { if (r.checked && r.checked[key]) return; out.push(Object.assign({ id: r.id, key: key }, f)); }
    /* duplicates, one suggestion per pair */
    for (var i = 0; i < recs.length; i++) for (var j = i + 1; j < recs.length; j++) { var a = recs[i], b = recs[j];
      var em = emailKey(a.email) && emailKey(a.email) === emailKey(b.email), pk = phoneKey(a.phone), ph = pk.length > 9 && pk === phoneKey(b.phone);
      var nm = a.lastName && (a.firstName + ' ' + a.lastName).toLowerCase() === (b.firstName + ' ' + b.lastName).toLowerCase();
      if (!em && !ph && !nm) continue;
      var keepA = (a.path !== 'kit') !== (b.path !== 'kit') ? a.path !== 'kit' : sentCount(a) !== sentCount(b) ? sentCount(a) > sentCount(b) : (a.created || '') <= (b.created || '');
      var k = keepA ? a : b, o = keepA ? b : a, ma = model(a.car), mb = model(b.car), ra = regKey(a.reg), rb = regKey(b.reg);
      add(k, 'dup:' + o.id, { kind: 'duplicate', other: o.id, twoCars: !!(ma && mb && ma !== mb) || !!(ra && rb && ra !== rb), why: [em && 'email', ph && 'mobile', nm && 'name'].filter(Boolean) }); }
    recs.forEach(function (r) {
      if (!EMAIL.test(String(r.email || '').trim())) add(r, 'email:' + r.email, { kind: 'input', field: 'email', title: r.email ? 'Email address does not look right' : 'No email address', value: r.email || '' });
      var fn = tidyName(r.firstName), ln = tidyName(r.lastName);
      if (fn !== r.firstName || ln !== (r.lastName || '')) add(r, 'name:' + r.firstName + '|' + r.lastName, { kind: 'patch', title: 'Tidy the name', patch: { firstName: fn, lastName: ln }, from: (r.firstName + ' ' + (r.lastName || '')), to: fn + ' ' + ln });
      if (!ln) add(r, 'surname', { kind: 'input', field: 'lastName', title: 'No surname', value: '' });
      if (!String(r.car || '').trim()) add(r, 'car', { kind: 'input', field: 'car', title: 'No car noted', value: '' });
      var pk = phoneKey(r.phone); if (r.phone && !/^0\d{9,10}$/.test(pk)) add(r, 'phone:' + r.phone, { kind: 'input', field: 'phone', title: 'Mobile number does not look right', value: r.phone });
      if (r.path === 'kit') return;
      var c = candidates(r, handovers, used);
      if (c.length) { var exact = !!r.reg;
        if (!exact || c[0].out !== r.start) { add(r, 'out:' + r.start + ':' + c.map(function (h) { return regKey(h.reg); }).join(), { kind: 'handover', sure: exact || (c[0].sameModel && !(c[1] && c[1].sameModel)), options: c }); return; }
        return; }
      if (!r.start) add(r, 'start', { kind: 'input', field: 'start', type: 'date', title: 'No collection date', value: '' });
      else if (r.start > today && (r.history || []).some(function (h) { return !h.skipped && h.stage !== 'buy'; })) add(r, 'future:' + r.start, { kind: 'input', field: 'start', type: 'date', title: 'Collection date is in the future, but follow ups have been sent', value: r.start });
      else if (r.purchaseDate && r.start === r.purchaseDate) add(r, 'same:' + r.start, { kind: 'input', field: 'start', type: 'date', title: 'Collection date is the same as the purchase date', value: r.start });
    });
    var order = { duplicate: 0, handover: 1, input: 2, patch: 3 }; return out.sort(function (x, y) { return order[x.kind] - order[y.kind]; }); }

  /* one record from two: the kept one wins, blanks are filled from the other, sent emails and notes from both are kept */
  function merge(keep, other) { var r = JSON.parse(JSON.stringify(keep));
    ['lastName', 'email', 'phone', 'car', 'reg', 'swipeCustomerId', 'products', 'progress', 'purchaseDate'].forEach(function (k) { if ((r[k] == null || r[k] === '') && other[k] != null && other[k] !== '') r[k] = JSON.parse(JSON.stringify(other[k])); });
    if (r.purchaseDate && r.start && r.purchaseDate > r.start) r.purchaseDate = keep.purchaseDate || null;
    if (other.notes && String(r.notes || '').indexOf(other.notes) < 0) r.notes = (r.notes ? r.notes + '\n' : '') + other.notes;
    if (keep.path !== 'kit' && other.path !== 'kit') { var ids = F.stagesFor(r.term).map(function (s) { return s.id; }), by = {};
      (other.history || []).concat(r.history || []).forEach(function (h) { if (ids.indexOf(h.stage) >= 0 && (!by[h.stage] || !h.skipped)) by[h.stage] = h; });
      r.history = ids.filter(function (id) { return by[id]; }).map(function (id) { return by[id]; }); }
    return F.withDue(r); }
  function dismiss(rec, key, today) { var c = Object.assign({}, rec.checked || {}); c[key] = today; return Object.assign({}, rec, { checked: c }); }
  function readHandovers(json) { var d = JSON.parse(json); if (!d || d.kind !== 'handover-dates' || !Array.isArray(d.rows)) throw new Error('That is not the handover dates file');
    return d.rows.filter(function (h) { return /^\d{4}-\d{2}-\d{2}$/.test(h.out || ''); }); }
  return { scan: scan, merge: merge, dismiss: dismiss, withPatch: withPatch, handoverPatch: handoverPatch, readHandovers: readHandovers, model: model, phoneKey: phoneKey, regKey: regKey, emailKey: emailKey, validEmail: function (e) { return EMAIL.test(String(e || '').trim()); } };
});
