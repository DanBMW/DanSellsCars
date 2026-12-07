/* Homepage contact form: name, phone or email, what they are after, optional
   part exchange and message. One Formspree email to Dan plus, when the visitor
   ticked the Finder enquiry consent, Dan's customer record through the
   funnel-lead function (source dan-sells-finder, the same pair the Finder
   enquiry form sends). Success shows when either one lands. */
(function () {
  function $(id) { return document.getElementById(id); }
  function track(e, p) { try { if (window.gtag) gtag('event', e, Object.assign({ form_name: 'home_quick' }, p || {})); } catch (x) {} }
  function ref() {
    var d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; };
    return 'DSH-' + String(d.getFullYear()).slice(2) + z(d.getMonth() + 1) + z(d.getDate()) + '-' + Math.random().toString(36).slice(2, 7).toUpperCase();
  }
  var FORM_URL = 'https://formspree.io/f/xqewleog';
  var LEAD_URL = 'https://dexqyqrbelmdjdhxaboq.supabase.co/functions/v1/funnel-lead';
  var CONSENT = 'Dan of Dan Sells, Sidcup can message me about cars that match by WhatsApp, phone or text.';
  var WANT = { 'new': 'A new BMW', used: 'An approved used BMW', electric: 'An electric BMW', px: 'Part exchange or a valuation', other: 'Something else' };
  function want() { return $('hqWant').value; }
  function digits(p) { var d = String(p).replace(/\D/g, ''); if (d.indexOf('44') === 0) d = '0' + d.slice(2); return d; }
  /* any UK number (mobile or landline) is fine for the email to Dan; only a 07 mobile can go in the customer record */
  function ukPhone(s) { return /^0\d{9,10}$/.test(digits(s)); }
  function ukMobile(s) { return /^07\d{9}$/.test(digits(s)); }
  function emailOk(e) { return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e); }
  function check() {
    var name = $('hqName').value.trim(), phone = $('hqPhone').value.trim(), email = $('hqEmail').value.trim();
    if (!name) return ['Please add your name.', 'hqName'];
    if (/[<>@]/.test(name)) return ['Please use your name only, with no @ or brackets.', 'hqName'];
    if (!phone && !email) return ['Please add a phone number or an email, so I can reply.', 'hqPhone'];
    if (phone && !ukPhone(phone)) return ['That phone number does not look quite right. Check it, or use your email instead.', 'hqPhone'];
    if (email && !emailOk(email)) return ['Please check your email address.', 'hqEmail'];
    if (!want()) return ['Pick what you are after.', 'hqWant'];
    if (pxOn()) {
      var reg = pxReg();
      if (reg && !/^[A-Z0-9]{2,8}$/.test(reg)) return ['That reg does not look quite right. Check it, or leave it blank.', 'hqPxReg'];
    }
    return null;
  }
  function done(q) {
    $('hqForm').hidden = true; $('hqDone').hidden = false;
    $('hqDoneH').textContent = 'Thanks ' + q.name.split(' ')[0] + ', I\u2019ll be in touch shortly.';
    $('hqWa').href = 'https://wa.me/447827138197?text=' + encodeURIComponent('Hi Dan, it\u2019s ' + q.name + '. I\u2019ve just sent my details on your website (ref ' + q.id + ').');
    try { $('hqDone').focus(); } catch (x) {}
  }
  /* Part exchange: reg and mileage appear only for Yes or Maybe. The reg is
     looked up through the site's vehicleproxy worker (px-lookup.js). */
  var PXV = null, PXOK = false, pxTimer = 0, pxAsked = '';
  function pxReg() { return $('hqPxReg').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function pxOn() { return want() === 'px' || $('hqPxTog').checked; }
  function pxShow() {
    var isPx = want() === 'px', pick = !!want() && !isPx;
    $('hqPxTogRow').hidden = !pick;
    if (!pick && !isPx) $('hqPxTog').checked = false;
    $('hqPxBox').hidden = !pxOn();
  }
  function pxNote(t) { $('hqPxNote').hidden = !t; $('hqPxNote').textContent = t || ''; }
  function pxLook(force) {
    var L = window.dsPxLookup, reg = pxReg();
    if (!L || !L.plausible(reg) || (reg === pxAsked && !force)) return;
    pxAsked = reg; PXV = null; PXOK = false; $('hqPxCard').innerHTML = '<p class="pxl-ok">Looking up ' + reg + '\u2026</p>';
    L.lookup(reg).then(function (v) {
      if (pxReg() !== reg) return;
      PXV = v; $('hqPxCard').innerHTML = L.card(v);
      if (L.suggest(v) && !$('hqPxMiles').value) {
        $('hqPxMiles').value = String(L.suggest(v));
        pxNote(L.suggestNote(v));
      }
      track('home_quick_px_lookup', { ok: 'yes' });
    }, function () {
      if (pxReg() !== reg) return;
      $('hqPxCard').innerHTML = ''; PXV = null;
      pxNote('No problem, I could not fetch the details just now. Just add the mileage and I\u2019ll take it from there.');
      track('home_quick_px_lookup', { ok: 'no' });
    });
  }
  function pxCardClick(e) {
    var b = e.target.closest('[data-pxl]'); if (!b) return;
    if (b.getAttribute('data-pxl') === 'yes') {
      PXOK = true; $('hqPxCard').innerHTML = '<p class="pxl-ok">\u2713 ' + window.dsPxLookup.carName(PXV) + ' (' + PXV.reg + ')</p>';
      $('hqPxMiles').focus();
    } else {
      PXV = null; PXOK = false; pxAsked = ''; $('hqPxCard').innerHTML = ''; pxNote('');
      $('hqPxReg').value = ''; $('hqPxReg').focus();
    }
  }
  var sending = false;
  function submit(e) {
    e.preventDefault();
    if (sending) return;
    var bad = check(), err = $('hqErr');
    err.hidden = !bad; err.textContent = bad ? bad[0] : '';
    if (bad) { if (bad[1]) $(bad[1]).focus(); track('home_quick_invalid'); return; }
    var q = { id: ref(), name: $('hqName').value.trim(), phone: $('hqPhone').value.trim(), email: $('hqEmail').value.trim(), want: want(), t: Date.now() };
    q.px = pxOn() ? 'yes' : 'no';
    if (pxOn() && pxReg()) {
      q.pxReg = pxReg(); q.pxMiles = $('hqPxMiles').value.replace(/\D/g, '');
      if (PXV) q.pxCar = { make: PXV.make, model: PXV.model, year: PXV.year, colour: PXV.colour, fuel: PXV.fuel, motExpiry: PXV.motExpiry, motMiles: PXV.motMiles, est: PXV.est, confirmed: PXOK };
    } else if (pxOn()) { q.pxMiles = $('hqPxMiles').value.replace(/\D/g, ''); }
    var msg = $('hqMsg').value.trim(), at = new Date().toISOString();
    var P = {
      form: 'home-contact', lead_id: q.id,
      _subject: 'DanSells website enquiry: ' + q.name + ' (' + WANT[q.want] + (pxOn() ? ', part exchange' : '') + ')',
      _replyto: q.email || undefined, _gotcha: $('hqGotcha').value,
      name: q.name, phone: q.phone || 'not given', email: q.email || 'not given',
      looking_for: WANT[q.want], part_exchange: pxOn() ? 'Yes' : 'No', message: msg,
      px_reg: q.pxReg || '', px_mileage: q.pxMiles ? Number(q.pxMiles).toLocaleString('en-GB') + ' miles (customer)' : '',
      px_lookup: q.pxCar ? window.dsPxLookup.summary(q.pxCar) + (q.pxCar.confirmed ? ' (customer confirmed)' : ' (not confirmed by customer)') : (q.pxReg ? 'Lookup not available, check the reg' : ''),
      consent: $('hqConsent').checked ? CONSENT : 'Not ticked (reply to this enquiry only)', consent_at: $('hqConsent').checked ? at : '', page_url: location.href.split('#')[0]
    };
    /* Dan's customer record: a mobile or an email is enough; the Finder enquiry source and consent wording */
    var mobile = ukMobile(q.phone) ? q.phone : '', lead = null;
    if ((mobile || q.email) && $('hqConsent').checked) {
      lead = { source: 'dan-sells-finder', name: q.name.slice(0, 40), phone: mobile, email: q.email, alert_consent: true,
        answers: { interest: q.want === 'new' || q.want === 'electric' ? 'new' : q.want === 'used' ? 'used' : 'both', fuel: q.want === 'electric' ? ['electric'] : [] }, likes: [] };
      if (q.pxReg || q.pxMiles) lead.px = { reg: q.pxReg || '', miles: q.pxMiles || '' };
    }
    sending = true; var b = $('hqSend'); b.disabled = true; b.textContent = 'Sending';
    var viaMail = fetch(FORM_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(P) })
      .then(function (r) { return r.json()['catch'](function () { return {}; }).then(function (j) { return !!(r.ok && !(j && (j.ok === false || j.error || j.errors))); }); })
      ['catch'](function () { return false; });
    var viaRecord = lead ? fetch(LEAD_URL, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lead) })
      .then(function (r) { return r.json()['catch'](function () { return {}; }); }).then(function (j) { return !!(j && j.ok); })['catch'](function () { return false; }) : Promise.resolve(false);
    Promise.all([viaMail, viaRecord]).then(function (x) {
      if (!x[0] && !x[1]) throw new Error('send');
      try { sessionStorage.setItem('dsQuick', JSON.stringify(q)); } catch (z) {}
      track('generate_lead', { lead_source: 'home_quick', looking_for: q.want, part_exchange: q.px });
      done(q);
    }, function () { throw new Error('send'); }).then(null, function () {
      sending = false; b.disabled = false; b.textContent = 'Send to Dan';
      err.hidden = false; err.textContent = 'That did not go through, so nothing has reached me yet. Please try again, or message me on WhatsApp.';
      track('home_quick_error');
    });
  }
  function boot() {
    var f = $('hqForm'); if (!f) return;
    f.addEventListener('submit', submit);
    /* Re-validate as people fix things: once the field behind the shown
       error is valid (eg a proper 07 mobile), clear the red message. */
    function recheck() {
      var err = $('hqErr'); if (err.hidden) return;
      var b = check();
      if (!b || b[0] !== err.textContent) { err.hidden = true; err.textContent = ''; }
    }
    f.addEventListener('input', recheck);
    f.addEventListener('change', recheck);
    f.addEventListener('focusout', recheck);
    f.addEventListener('focusin', function once() { track('home_quick_start'); f.removeEventListener('focusin', once); });
    f.addEventListener('change', function (e) { if (e.target.id === 'hqWant' || e.target.id === 'hqPxTog') pxShow(); });
    $('hqPxReg').addEventListener('input', function () {
      var c = this.selectionStart; this.value = this.value.toUpperCase(); try { this.setSelectionRange(c, c); } catch (x) {}
      if (pxReg() !== pxAsked) { $('hqPxCard').innerHTML = ''; PXV = null; PXOK = false; }
      clearTimeout(pxTimer); if (pxReg().length >= 5) pxTimer = setTimeout(pxLook, 900);
    });
    $('hqPxReg').addEventListener('blur', function () { clearTimeout(pxTimer); pxLook(); });
    $('hqPxCard').addEventListener('click', pxCardClick);
    $('hqPxMiles').addEventListener('input', function () { pxNote(''); });
    pxShow();
    $('hqGo').addEventListener('click', function () { track('home_quick_to_fmb'); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
