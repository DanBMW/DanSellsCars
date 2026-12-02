/* SwipeToDrive app. Plain JS, relative paths, no build step, so it can be
   wrapped later with Capacitor or PWABuilder. Platform specific bits (push,
   install, haptics, deep links, share) sit behind `platform` below.
   Data goes through `store`: 'demo' keeps everything on the device,
   'supabase' talks to the real backend (see backend/supabase/schema.sql). */
(function () {
  'use strict';
  var CFG = window.CT_CONFIG || {}, M = window.ctMatch;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function track(n, p) { try { if (window.gtag) window.gtag('event', 'swipe_drive_' + n, p || {}); } catch (e) {} (window.__ctEvents = window.__ctEvents || []).push('swipe_drive_' + n); }
  /* turn a database or network error into plain English */
  function plainErr(e) { e = e || {}; var m = String(e.message || e.error_description || e), c = String(e.code || '');
    if (/fetch|network|Failed to fetch|offline/i.test(m) && !c) return 'No connection right now. Check your signal and try again.';
    if (c === '23505' || /duplicate key/i.test(m)) return /staff_invites/.test(m) ? 'That email has already been invited.' : /user_id/.test(m) ? 'This customer already has their own profile.' : 'That already exists.';
    if (c === '42501' || /row.level security/i.test(m)) return 'Your account is not allowed to save this. Sign out and back in, and if it still fails ask us to check your access.';
    if (/px_needs_confirmation/.test(m)) return 'Part exchange details need the I confirm tick before they can be saved.';
    if (c === '23514' || /check constraint/i.test(m)) return 'One of the answers is not in the format the system expects (' + (m.match(/"([a-z_]+)"/) || [, 'check'])[1].replace(/_/g, ' ') + ').';
    if (c === '22P02' || /invalid input/i.test(m)) return 'One of the numbers or dates is not valid. Check the highlighted fields.';
    if (c === 'PGRST204' || c === '42703' || /column .* does not exist|schema cache/i.test(m)) return 'That did not save just now. Please try again in a minute, or WhatsApp us on 07827 138197.';
    if (/JWT|expired|not authenticated/i.test(m)) return 'Your sign in has expired. Sign out and sign in again.';
    return 'That did not save: ' + m; }
  function fieldErr(f, name, text) { var el = typeof name === 'string' ? f.elements[name] : name; if (!el) return null;
    el.setAttribute('aria-invalid', 'true'); var id = 'err-' + (el.name || el.id); var sp = document.createElement('span'); sp.className = 'ct-ferr'; sp.id = id; sp.textContent = text;
    (el.closest('label') || el.parentNode).appendChild(sp); el.setAttribute('aria-describedby', id); return el; }
  function clearErrs(f) { $$('.ct-ferr', f).forEach(function (x) { x.remove(); }); $$('[aria-invalid]', f).forEach(function (x) { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); }); }
  function banner(f, text, ok) { var b = $('.ct-banner', f); if (!b) { b = document.createElement('div'); b.className = 'ct-banner'; b.setAttribute('role', 'alert'); f.insertBefore(b, f.firstChild.nextSibling); }
    b.hidden = !text; b.className = 'ct-banner' + (ok ? ' ok' : ''); b.textContent = text || ''; if (text) b.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  function busy(btn, on, label) { if (on) { btn.dataset.label = btn.textContent; btn.textContent = label || 'Saving...'; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); } else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; btn.removeAttribute('aria-busy'); } }
  var STOCK_REPLY = { interested: 'Still on the market, wants an appointment', keepinformed: 'Keep me informed of more cars', offmarket: 'No longer on the market' };
  /* Messaging consent. A customer a colleague adds is NEVER contacted (no email, no WhatsApp link, no invite) until a
     member of staff has ticked the consent box on their profile, and a customer who signed in themselves has consented
     by doing so. The server refuses too (guest-link, send-latest-stock), so this is not only a hidden button. */
  var NO_CONSENT = 'No messaging consent yet. Tick the consent box on their profile first.';
  var CONSENT_TEXT = 'Customer agreed to be messaged by staff and to be set up on Dan Sells Finder so they can use it themselves.';
  function consentOK(c) { return !!(c && (c.comms_consent_at || c.user_id)); }
  function stockCanSend(c) { return !!CFG.CUSTOMER_EMAIL_ENABLED && !!c.email && !c.closed_at && !c.email_opt_out && consentOK(c); }
  /* Send customer latest stock: an "Are you sure?" window with the email address and the cars that go in it */
  function askStock(c) { if (!consentOK(c)) { toast(NO_CONSENT); return; } var cars = M.pickLatest(S.cars, c, 6); S.stockSend = { c: c, cars: cars };
    $('#stockTitle').textContent = 'Are you sure?';
    $('#stockTo').innerHTML = 'Send ' + esc(c.name || 'this customer') + ' the latest stock by email to <b>' + esc(c.email || 'no email saved') + '</b>' + (cars.length ? ' with these ' + cars.length + ' ' + (cars.length === 1 ? 'car' : 'cars') + ':' : '.');
    $('#stockCars').innerHTML = cars.map(function (h) { var x = h.car; return '<div class="ct-stock-car">' + (x.image ? '<img src="' + esc(x.image) + '" alt="">' : '') + '<div><b>' + esc(x.model) + '</b><span>' + esc([x.kind === 'new_stock' ? 'Brand new' : x.year, x.kind === 'new_stock' ? '' : x.mileage, x.price].filter(Boolean).join(' \u00b7 ')) + '</span></div></div>'; }).join('');
    var why = !CFG.CUSTOMER_EMAIL_ENABLED ? 'Customer emails are off. Dan needs to approve switching them on before this can send.' : !c.email ? 'Add an email address for this customer first.' : c.email_opt_out ? 'This customer unsubscribed from emails.' : !cars.length ? 'No matching cars in stock right now.' : '';
    $('#stockNote').textContent = why; $('#stockNote').hidden = !why;
    var can = stockCanSend(c) && cars.length > 0; $('#stockYes').disabled = !can; $('#stockYes').textContent = 'Send email'; $('#stockYes').hidden = false;
    $('#stockModal').hidden = false; }
  function undo(t, fn) { $('#undoText').textContent = t; S.undoFn = fn; $('#undoToast').hidden = false; clearTimeout(S.undoT); S.undoT = setTimeout(function () { $('#undoToast').hidden = true; S.undoFn = null; }, 10000); }
  function toast(t) { var el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { el.hidden = true; }, 2600); }
  var uuid = function () { return (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); })); };
  var fmtDate = function (d) { return d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
  function addMonths(d, n) { var x = new Date(d + 'T12:00:00'); var day = x.getDate(); x.setMonth(x.getMonth() + n); if (x.getDate() < day) x.setDate(0); return x.toISOString().slice(0, 10); }
  var INS = [['gap', 'GAP insurance'], ['tyre_alloy', 'Tyre and alloy insurance'], ['cosmetic', 'Cosmetic repair insurance'], ['warranty', 'Warranty'], ['other', 'Other cover']];
  var RATE_AREAS = [['overall', 'Overall condition'], ['bodywork', 'Bodywork'], ['paintwork', 'Paintwork'], ['wheels_tyres', 'Wheels and tyres'], ['interior', 'Interior'], ['mechanical', 'Mechanical'], ['electrics', 'Electrics and warning lights'], ['service_history', 'Service history'], ['mot', 'MOT']];
  var RATE_L = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
  function ratingsText(r) { r = r || {}; return RATE_AREAS.filter(function (a) { return r[a[0]] && r[a[0]].rating; }).map(function (a) { var x = r[a[0]]; return a[1] + ': ' + RATE_L[x.rating] + ' (' + x.rating + '/5)' + (x.notes ? ', ' + x.notes : ''); }).join('; '); }
  var INS_L = {}; INS.forEach(function (i) { INS_L[i[0]] = i[1]; });

  /* ---------------- platform ---------------- */
  var platform = {
    ios: /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    standalone: (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true,
    haptic: function (ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 12); } catch (e) {} },
    deferredInstall: null,
    pushSupported: function () { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; },
    subscribePush: function () {
      var key = CFG.VAPID_PUBLIC_KEY; var pad = '='.repeat((4 - key.length % 4) % 4);
      var raw = atob((key + pad).replace(/-/g, '+').replace(/_/g, '/')); var arr = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
      return Notification.requestPermission().then(function (p) {
        if (p !== 'granted') throw new Error('denied');
        /* if the phone holds a subscription made with an older key, drop it and subscribe again with the current one */
        return navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription().then(function (old) {
          var same = old && old.options && old.options.applicationServerKey && new Uint8Array(old.options.applicationServerKey).join() === arr.join();
          if (same) return old; return (old ? old.unsubscribe() : Promise.resolve()).then(function () { return r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: arr }); }); }); });
      });
    },
    openExternal: function (url) { window.open(url, '_blank', 'noopener'); },
    deepLink: function () { var q = new URLSearchParams(location.search); return { reg: M.normReg(q.get('reg') || ''), login: q.get('login') || '', claim: q.get('claim') || '' }; }
  };
  window.ctPlatform = platform;

  /* ---------------- store ---------------- */
  var LS = 'ctDemoV1';
  function demoDb() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } }
  function demoSave(d) { try { localStorage.setItem(LS, JSON.stringify(d)); } catch (e) { toast('This phone is out of storage space'); } }
  var demo = {
    mode: 'demo',
    session: function () { return Promise.resolve(demoDb().session || null); },
    lastVisit: function () { var d = demoDb(), s = d.session; return Promise.resolve(s && d.visits ? d.visits[s.user_id || s.email] || null : null); },
    setLastVisit: function (iso) { var d = demoDb(), s = d.session; if (!s) return Promise.resolve(); d.visits = d.visits || {}; d.visits[s.user_id || s.email] = iso; demoSave(d); return Promise.resolve(); },
    signIn: function (role, email) {
      var d = demoDb(); var uid = 'demo-' + role;
      d.session = { uid: uid, role: role, email: email || (role === 'admin' ? 'dan@demo.local' : role === 'staff' ? 'colleague@demo.local' : 'you@demo.local'),
        name: role === 'admin' ? 'Dan' : role === 'staff' ? 'Demo colleague' : '', whatsapp: role === 'admin' ? CFG.DAN_WA : role === 'staff' ? '' : '' };
      d.customers = d.customers || []; d.swipes = d.swipes || {}; d.purchases = d.purchases || []; d.invites = d.invites || []; d.staff = d.staff || {};
      d.staff[uid] = d.staff[uid] || (role !== 'customer' ? { id: uid, name: d.session.name, email: d.session.email, whatsapp: d.session.whatsapp } : null);
      if (role === 'customer' && !d.customers.some(function (c) { return c.user_id === uid; })) d.customers.push({ id: uuid(), user_id: uid, owner_staff_id: null, email: d.session.email, created_at: new Date().toISOString() });
      demoSave(d); return Promise.resolve(d.session);
    },
    signOut: function () { var d = demoDb(); delete d.session; demoSave(d); return Promise.resolve(); },
    visible: function (d, c) { var s = d.session; if (!s) return false; return s.role === 'admin' || (s.role === 'staff' && c.owner_staff_id === s.uid) || c.user_id === s.uid; },
    customers: function () { var d = demoDb(); return Promise.resolve((d.customers || []).filter(function (c) { return demo.visible(d, c); })); },
    saveCustomer: function (c) { c = safePrefs(Object.assign({}, c), S.cust && S.cust.id === c.id ? S.cust : null); var d = demoDb(); var s = d.session; var i = (d.customers || []).findIndex(function (x) { return x.id === c.id; });
      if (i === -1) { c.id = c.id || uuid(); c.owner_staff_id = s.role === 'customer' ? null : s.uid; c.created_at = new Date().toISOString(); d.customers.push(c); }
      else { if (!demo.visible(d, d.customers[i])) return Promise.reject(new Error('no access')); c.owner_staff_id = d.customers[i].owner_staff_id; c.user_id = d.customers[i].user_id; d.customers[i] = c; }
      c.updated_at = new Date().toISOString(); demoSave(d); return Promise.resolve(c); },
    swipes: function (cid) { return Promise.resolve((demoDb().swipes || {})[cid] || {}); },
    unswipe: function (cid, reg, prev) { var d = demoDb(); d.swipes[cid] = d.swipes[cid] || {}; if (prev) d.swipes[cid][reg] = prev; else delete d.swipes[cid][reg]; demoSave(d); return Promise.resolve(); },
    setSwipe: function (cid, reg, liked, extra) { var d = demoDb(); d.swipes[cid] = d.swipes[cid] || {}; d.swipes[cid][reg] = Object.assign({ liked: liked, at: Date.now() }, extra || {}); demoSave(d); return Promise.resolve(); },
    purchases: function (cid) { return Promise.resolve((demoDb().purchases || []).filter(function (p) { return p.customer_id === cid; })); },
    sendLatestStock: function () { return Promise.resolve({ ok: false, reason: 'demo mode, nothing sent' }); },
    guestLink: function () { return Promise.resolve({ ok: true, url: location.origin + location.pathname.replace(/[^/]*$/, '') + 'guest.html#t=DEMO', days: 30 }); },
    setClosed: function (cid, on) { var d = demoDb(); var c = (d.customers || []).find(function (x) { return x.id === cid; }); if (c) { c.closed_at = on ? new Date().toISOString() : null; c.closed_by = on ? (d.session && d.session.id) || null : null; c.closed_by_name = on ? (S.session.name || 'Dan') : null; demoSave(d); } return Promise.resolve(); },
    markDealt: function (cid, pid) { var d = demoDb(); var c = (d.customers || []).find(function (x) { return x.id === cid; }); if (c) { c.dealt_at = pid ? new Date().toISOString() : null; c.dealt_purchase_id = pid || null; demoSave(d); } return Promise.resolve(); },
    savePurchase: function (p) { var d = demoDb(); p.id = p.id || uuid(); p.remind_on = addMonths(p.purchase_date, 33); d.purchases = (d.purchases || []).filter(function (x) { return x.id !== p.id; }); d.purchases.push(p); demoSave(d); return Promise.resolve(p); },
    staffList: function () { var d = demoDb(); return Promise.resolve(Object.values(d.staff || {}).filter(Boolean)); },
    invites: function () { return Promise.resolve(demoDb().invites || []); },
    buyRequest: function (r) { var d = demoDb(); d.buys = d.buys || []; r.status = 'new'; r.created_at = new Date().toISOString(); d.buys.unshift(r); demoSave(d); return Promise.resolve(r); },
    notifyBuy: function () { return Promise.resolve({ ok: false, reason: 'demo' }); },
    alertRequest: function (r) { var d = demoDb(); d.alerts = d.alerts || []; r.id = uuid(); r.created_at = new Date().toISOString(); d.alerts.push(r); demoSave(d); return Promise.resolve(r); },
    referrals: function () { var d = demoDb(); return Promise.resolve(d.session && d.session.role === 'admin' ? (d.referrals || []).slice().sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); }) : []); },
    setReferralPaid: function (id, paid) { var d = demoDb(); (d.referrals || []).forEach(function (r) { if (r.id === id) { r.paid_out_at = paid ? new Date().toISOString() : null; r.paid_out_by_name = paid ? (S.session.name || 'Dan') : null; } }); demoSave(d); return Promise.resolve(); },
    setReferralStatus: function (id, st) { var d = demoDb(); (d.referrals || []).forEach(function (r) { if (r.id === id) r.status = st; }); demoSave(d); return Promise.resolve(); },
    buyRequests: function () { var d = demoDb(); return Promise.resolve((d.buys || []).filter(function (b) { var c = (d.customers || []).find(function (x) { return x.id === b.customer_id; }); return c && demo.visible(d, c); }).map(function (b) { b.customers = (d.customers || []).find(function (x) { return x.id === b.customer_id; }) || null; return b; })); },
    setBuyStatus: function (id, st) { var d = demoDb(); (d.buys || []).forEach(function (b) { if (b.id === id) { b.status = st; b.called_at = st === 'called' ? new Date().toISOString() : null; } }); demoSave(d); return Promise.resolve(); },
    invite: function (inv) { var d = demoDb(); inv.id = uuid(); inv.created_at = new Date().toISOString(); d.invites.push(inv); demoSave(d); return Promise.resolve(inv); },
    uploadPx: function (cid, file) { return new Promise(function (res) { var r = new FileReader(); r.onload = function () { res({ preview: r.result, link: '' }); }; r.readAsDataURL(file); }); },
    setNotify: function (v) { var d = demoDb(); d.notify = v; demoSave(d); return Promise.resolve(); },
    emailOn: function () { return !demoDb().emailOff; },
    setEmailOn: function (v) { var d = demoDb(); d.emailOff = !v; demoSave(d); return Promise.resolve(); },
    notify: function () { return Promise.resolve(demoDb().notify || 'push'); },
    savePush: function () { return Promise.resolve(false); },
    owner: function (c) { var d = demoDb(); return Promise.resolve(c && c.owner_staff_id ? (d.staff || {})[c.owner_staff_id] || null : null); }
  };

  var sb = null, sbUser = null, sbProfile = null;
  /* the admin tools reuse this one signed in client, so there is never a second sign in */
  window.ctSupa = function () { return sb; };
  /* earlier unsaved extras go first so this save's values win */
  function row0(c) { return c && c.id ? Object.assign({}, pendingGet(c.id), c) : c; }
  var supa = {
    mode: 'supabase',
    init: function () { return import('https://esm.sh/@supabase/supabase-js@2').then(function (m) { sb = m.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'implicit' } }); }); },
    /* last Discover visit kept on the signed in profile (auth user metadata), so it follows them across devices */
    lastVisit: function () { return Promise.resolve(sbUser && sbUser.user_metadata ? sbUser.user_metadata.sd_last_visit || null : null); },
    setLastVisit: function (iso) { if (!sbUser) return Promise.resolve(); return Promise.resolve(sb.auth.updateUser({ data: { sd_last_visit: iso } })).catch(function () {}); },
    session: function () { return sb.auth.getSession().then(function (r) { sbUser = r.data.session && r.data.session.user; if (!sbUser) return null;
      return sb.from('profiles').select('*').eq('id', sbUser.id).single().then(function (p) { sbProfile = p.data; return { uid: sbUser.id, role: p.data.role, email: p.data.email, name: p.data.name, whatsapp: p.data.whatsapp }; }); }); },
    verifyCode: function (email, code) { return sb.auth.verifyOtp({ email: email, token: code, type: 'email' }).then(function (r) { if (r.error) throw r.error; }); },
    sendLink: function (email) { return sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: APP_URL } }).then(function (r) { if (r.error) throw r.error; }); },
    signOut: function () { return sb.auth.signOut(); },
    customers: function () { return sb.from('customers').select('*').order('created_at', { ascending: false }).then(function (r) { if (r.error) throw r.error;
      return Promise.all(r.data.map(function (c) { if (c.px_valuation_set_by !== 'staff') return c; return sb.rpc('valuation_set_by_name', { cid: c.id }).then(function (n) { c.px_valuation_set_by_name = n.data; return c; }); })); }); },
    saveCustomer: function (c) { var row = Object.assign({}, row0(c)); delete row.px_photos_preview; safePrefs(row, S.cust && S.cust.id === row.id ? S.cust : null); var isNew = !row.id || !S.cust || S.cust.id !== row.id; if (isNew) { row.owner_staff_id = sbProfile.role === 'customer' ? null : sbUser.id; if (sbProfile.role === 'customer') row.user_id = sbUser.id; }
      /* No INSERT ... RETURNING: the read policy can't see a row inside the statement that creates it, so Postgres
         rejected every new customer. Insert or update first, then read the row back. */
      if (!row.id) row.id = uuid();
      function write(x) { return isNew ? sb.from('customers').insert(x) : sb.from('customers').update(x).eq('id', x.id); }
      /* A column the database does not know (PGRST204 / 42703) must never stop the core profile saving or show a
         technical message. Drop that one field, retry quietly, keep the dropped values on this phone and send them
         again on the next save. */
      var dropped = {}, tries = 0;
      function attempt(x) { return Promise.resolve(write(x)).then(function (r) { var e = r && r.error;
        if (e && (e.code === 'PGRST204' || e.code === '42703') && tries++ < 6) { var col = ((e.message || '').match(/'([a-z_]+)' column|column [a-z_]+\.([a-z_]+)|column "([a-z_]+)"/) || []).slice(1).filter(Boolean)[0];
          if (col && col in x && col !== 'id') { dropped[col] = x[col]; var y = Object.assign({}, x); delete y[col]; return attempt(y); } }
        /* until the plug in hybrid fuel value is allowed by the database check, save it as hybrid (which includes plug in
           hybrids) and keep the exact choice on this phone, sent again with the next save */
        if (e && e.code === '23514' && /fuel/.test(e.message || '') && /(^|,)phev(,|$)/.test(x.fuel || '') && tries++ < 6) { dropped.fuel = x.fuel; if (Array.isArray(x.fuel_must)) dropped.fuel_must = x.fuel_must;
          var sw = function (l) { var o = []; l.forEach(function (f) { f = f === 'phev' ? 'hybrid' : f; if (o.indexOf(f) < 0) o.push(f); }); return o; }, z = Object.assign({}, x);
          z.fuel = sw(x.fuel.split(',')).join(','); if (Array.isArray(x.fuel_must)) z.fuel_must = sw(x.fuel_must); return attempt(z); }
        return r; }); }
      return attempt(row).then(function (r) { if (r.error) throw r.error; pendingCols(row.id, dropped); return sb.from('customers').select('*').eq('id', row.id).single(); })
        .then(function (r) { if (r.error) throw r.error; return Object.assign(r.data, dropped); }); },
    swipes: function (cid) { return sb.from('swipes').select('*').eq('customer_id', cid).then(function (r) { var o = {}; (r.data || []).forEach(function (s) { o[s.reg] = s; }); return o; }); },
    /* Supabase query builders have .then but no .catch, so wrap in a real Promise and reject on r.error.
       (Calling .catch straight on the builder threw inside decide() and froze the deck on the next card.) */
    setSwipe: function (cid, reg, liked, extra) { return Promise.resolve().then(function () { if (!sbUser) throw new Error('signed out');
      return sb.from('swipes').upsert(Object.assign({ customer_id: cid, reg: reg, liked: liked, by_user: sbUser.id }, extra || {})); }).then(function (r) { if (r && r.error) throw r.error; }); },
    unswipe: function (cid, reg, prev) { return Promise.resolve().then(function () { if (!sbUser) throw new Error('signed out');
      return prev ? sb.from('swipes').upsert({ customer_id: cid, reg: reg, liked: !!prev.liked, shortlisted: !!prev.shortlisted, by_user: sbUser.id }) : sb.from('swipes').delete().eq('customer_id', cid).eq('reg', reg); })
      .then(function (r) { if (r && r.error) throw r.error; }); },
    purchases: function (cid) { return sb.from('purchases').select('*').eq('customer_id', cid).then(function (r) { return r.data || []; }); },
    /* Close is a soft flag only: nothing else on the customer (swipes, matches, photos, purchases) is touched */
    guestLink: function (cid) { return sb.functions.invoke('guest-link', { body: { customer_id: cid } }).then(function (r) { return r.data || { ok: false, reason: 'link failed' }; }); },
    sendLatestStock: function (cid, regs) { return sb.functions.invoke('send-latest-stock', { body: { customer_id: cid, regs: regs } }).then(function (r) { if (r.error && !r.data) { var c = r.error.context; return c && c.json ? c.json().catch(function () { return { ok: false, reason: 'send failed' }; }) : { ok: false, reason: 'send failed' }; } return r.data; }); },
    setClosed: function (cid, on) { return sb.from('customers').update(on ? { closed_at: new Date().toISOString(), closed_by: sbUser.id, closed_by_name: S.session.name || '' } : { closed_at: null, closed_by: null, closed_by_name: null }).eq('id', cid).then(function (r) { if (r.error) throw r.error; }); },
    markDealt: function (cid, pid) { return sb.from('customers').update({ dealt_at: pid ? new Date().toISOString() : null, dealt_purchase_id: pid || null }).eq('id', cid).then(function (r) { if (r.error) throw r.error; }); },
    savePurchase: function (p) { var row = Object.assign({}, p); delete row.remind_on; row.created_by = sbUser.id; return sb.from('purchases').upsert(row).select().single().then(function (r) { if (r.error) throw r.error; return r.data; }); },
    staffList: function () { return sb.from('profiles').select('id,name,email,whatsapp,role').in('role', ['staff', 'admin']).then(function (r) { return r.data || []; }); },
    /* lead record first (no RETURNING: staff only read policy), then ask the edge function to email Dan */
    buyRequest: function (r) { r.created_by = sbUser.id; return Promise.resolve(sb.from('buy_requests').insert(r)).then(function (x) { if (x.error) throw x.error; return r; }); },
    alertRequest: function (r) { r.created_by = sbUser.id; return Promise.resolve(sb.from('alert_requests').insert(r)).then(function (x) { if (x.error) throw x.error; return r; }); },
    notifyBuy: function (id) { return Promise.resolve(sb.functions.invoke('notify-buy-request', { body: { id: id } })).then(function (x) { if (x.error) throw x.error; return x.data; }); },
    /* referrals table may not exist yet (SQL pending): the tab then shows an empty list instead of an error */
    referrals: function () { return Promise.resolve(sb.from('referrals').select('*').order('created_at', { ascending: false }).limit(300)).then(function (r) { return r.error ? [] : r.data || []; }); },
    setReferralPaid: function (id, paid) { return Promise.resolve(sb.rpc('referral_set_paid', { rid: id, paid: !!paid })).then(function (r) { if (r.error) throw r.error; }); },
    setReferralStatus: function (id, st) { return Promise.resolve(sb.rpc('referral_set_status', { rid: id, st: st })).then(function (r) { if (r.error) throw r.error; }); },
    buyRequests: function () { return Promise.resolve(sb.from('buy_requests').select('*, customers(name, phone, email)').order('created_at', { ascending: false }).limit(200)).then(function (r) { if (r.error) throw r.error; return r.data || []; }); },
    setBuyStatus: function (id, st) { return Promise.resolve(sb.from('buy_requests').update({ status: st, called_at: st === 'called' ? new Date().toISOString() : null, called_by: st === 'called' ? sbUser.id : null }).eq('id', id)).then(function (r) { if (r.error) throw r.error; }); },
    invites: function () { return sb.from('staff_invites').select('*').order('created_at', { ascending: false }).then(function (r) { return r.data || []; }); },
    invite: function (inv) { inv.invited_by = sbUser.id; return sb.from('staff_invites').insert(inv).then(function (r) { if (r.error) throw r.error; }); },
    findProfile: function (email) { return sb.from('profiles').select('role').eq('email', email).maybeSingle().then(function (r) { return r.data || null; }, function () { return null; }); },
    uploadPx: function (cid, file) { var path = cid + '/' + uuid() + '.' + ((file.type.split('/')[1]) || 'jpg');
      return sb.storage.from('px').upload(path, file, { contentType: file.type }).then(function (r) { if (r.error) throw r.error;
        return sb.storage.from('px').createSignedUrl(path, 30 * 86400); }).then(function (s) { return { path: path, link: s.data.signedUrl, preview: URL.createObjectURL(file) }; }); },
    setNotify: function (v) { return sb.from('profiles').update({ notify_push: v === 'push' || v === 'both' }).eq('id', sbUser.id); },
    /* the customer's own email switch: no email_unsubscribed_at means they receive match emails (once Dan has ticked them) */
    emailOn: function () { return !(sbProfile && sbProfile.email_unsubscribed_at); },
    setEmailOn: function (v) { var at = v ? null : new Date().toISOString(); return sb.from('profiles').update({ email_unsubscribed_at: at }).eq('id', sbUser.id).then(function (r) { if (r.error) throw r.error; if (sbProfile) sbProfile.email_unsubscribed_at = at; }); },
    notify: function () { var p = sbProfile || {}; return Promise.resolve(p.notify_push ? 'push' : 'off'); },
    savePush: function (sub) { var j = sub.toJSON(); return sb.from('push_subscriptions').upsert({ user_id: sbUser.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' }).then(function () { return true; }); },
    owner: function (c) { if (!c || !c.owner_staff_id) return Promise.resolve(null); return sb.rpc('customer_whatsapp', { cid: c.id }).then(function (r) { return { whatsapp: r.data, name: '', email: '' }; }); },
    claim: function (id) { return sb.rpc('claim_customer', { claim: id }); }
  };
  /* One fixed callback URL, so it always matches the Supabase redirect allow list
     (location.pathname could be /swipe-drive/index.html or carry ?reg=). */
  var APP_URL = location.origin + '/swipe-drive/';
  /* Supabase puts a failed or expired link's reason in the hash: #error=...&error_description=... */
  var AUTH_ERR = (function () { var h = new URLSearchParams((location.hash || '').slice(1)), q = new URLSearchParams(location.search);
    var d = h.get('error_description') || q.get('error_description'); return d ? { code: h.get('error_code') || q.get('error_code') || '', text: d.replace(/\+/g, ' ') } : null; })();
  function isAuthHash(h) { return /(^|&)(access_token|refresh_token|error|error_code|type)=/.test(h || ''); }
  /* fields the database could not take yet, kept per customer and sent again with the next save */
  /* Never send null for a preference: the array columns are NOT NULL, and a save must never blank a choice the form
     did not load. Missing or broken values fall back to what the customer already had, else an empty list. */
  var PREF_ARR = ['models', 'models_must', 'mileage_bands', 'colours', 'colours_must', 'specs', 'specs_must'];
  function safePrefs(row, prev) { prev = prev || {};
    PREF_ARR.forEach(function (k) { var v = row[k]; if (Array.isArray(v)) return;
      if (typeof v === 'string' && v) { row[k] = [v]; return; }
      if (Array.isArray(prev[k])) row[k] = prev[k].slice(); else delete row[k]; });
    if (row.models_must && row.models) row.models_must = row.models_must.filter(function (m) { return row.models.indexOf(m) !== -1; });
    if (typeof row.fuel !== 'string' || !row.fuel) { if (typeof prev.fuel === 'string' && prev.fuel) row.fuel = prev.fuel; else row.fuel = 'open'; }
    return row; }
  function pendingCols(id, o) { try { var k = 'sdPendingCols:' + id; if (o && Object.keys(o).length) localStorage.setItem(k, JSON.stringify(o)); else localStorage.removeItem(k); } catch (e) {} }
  function pendingGet(id) { try { return JSON.parse(localStorage.getItem('sdPendingCols:' + id) || 'null') || {}; } catch (e) { return {}; } }
  var LIVE = CFG.MODE === 'supabase' && CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY;
  var store = LIVE ? supa : demo;

  /* ---------------- state ---------------- */
  var S = { session: null, cust: null, owner: null, cars: [], newRange: [], newStock: [], desc: {}, emptyWhy: null, deck: [], swipes: {}, pxPhotos: [], generated: '' };

  /* ---------------- data ---------------- */
  function loadStock() {
    /* SwipeToDrive's own copy of the used list (lookup/std-stock.json, written next to stock.json by build-lookup.mjs,
       with no listing links or retailer names). Until it exists, the shared list is read and cleaned the same way here. */
    var B = window.ctBrand || { cleanCar: function (c) { return c; } };
    var getStock = function (u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
    var stock = getStock('../lookup/std-stock.json').catch(function () { return getStock('../lookup/stock.json'); }).then(function (d) {
      /* empty series read from the model name (the i3 had none), and the plate year where the feed's year is older */
      S.generated = d.generated_at; S.cars = Object.keys(d.cars).map(function (k) { var c = B.cleanCar(d.cars[k]); c.kind = 'used';
        if (!c.series && M.seriesOf) c.series = M.seriesOf(c); var y = M.carYear ? M.carYear(c) : null; if (y) c.year = y; return c; }); });
    var range = fetch('../MBG.html', { cache: 'no-cache' }).then(function (r) { return r.text(); }).then(function (h) {
      var doc = new DOMParser().parseFromString(h, 'text/html'); var out = [];
      $$('#new details.mbg-acc', doc).forEach(function (det) {
        var group = ($('.mbg-acc-t', det) || {}).textContent || '';
        $$('a.mbg-chip', det).forEach(function (a) { var name = a.textContent.trim(); out.push(newCar(name, group)); });
      });
      S.newRange = out;
    }).catch(function () { S.newRange = []; });
    /* real new cars in retailer stock, same ids as the alerts job (NEW + order number); cars on hold are left out */
    /* the light list (no pictures beyond the first, no equipment lists); a car's full record loads when it is opened */
    var ns = fetch('../lookup/new-stock-lite.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) {
      S.newStock = (d.cars || []).filter(function (c) { return c.order_number && !c.on_hold && c.price_gbp; }).map(M.fromNewStock);
      /* monthly figures for new cars: the lender's own quote only (dsfinance.js rules), else no monthly */
      return fetch('../lookup/new-stock-quotes.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
        .then(function (qf) { M.applyLenderQuotes(S.newStock, qf, window.dsFin); })
        /* the retailer's new car stock deals go on last, over the lender quote, for the cars they name (lookup/new-offers.json) */
        .then(function () { return fetch('../lookup/new-offers.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); })
        .then(function (of) { if (of && M.applyOffers) M.applyOffers(S.newStock, of); }); }).catch(function () { S.newStock = []; });
    /* arrival dates (the same ledger stock.html badges from); quiet failure means no Just arrived badges */
    var arr = fetch('../automation/stock-arrivals.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { S.arrivals = d; }).catch(function () { S.arrivals = null; });
    /* the description of each used car from the shared feed, keyed by listing id, cleaned for display (std-brand.js). Never waited on: without it the sheet simply has no About this car. */
    fetch('../automation/car-descriptions.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { window.ctDesc = d || null; }).catch(function () { window.ctDesc = null; });
    var det = fetch('../automation/car-details.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) { window.ctDetails = d; }).catch(function () { window.ctDetails = null; });
    return Promise.all([stock, range, det, ns, arr]).then(function () { M.stampArrivals(S.cars, S.arrivals); placeholders(); });
  }
  /* body and fuel for a new model, only from its name and MBG.html group */
  function newCar(name, group) {
    var n = name.toLowerCase(), b = [], f = [];
    /* fuel from the model name only (the MBG group names mix fuels): i models are electric, a trailing e is a
       plug in hybrid (M760e, X5 M60e, XM, M5), M and M Performance cars are petrol, the rest come in several fuels */
    if (/^i/.test(n)) f.push('electric');
    else if (/\d+e\b/.test(n) || /\d+e xdrive/.test(n) || /^xm|^m5 /.test(n)) f.push('phev');
    else if (/^m\d|\bm\d+i?\b|m\d{3}i?|\bm$/.test(n) || /^bmw m$|m performance/i.test(group)) f.push('petrol');
    else f.push('petrol', 'diesel', 'mhev-petrol', 'mhev-diesel', 'phev');
    if (/^(x|ix)\d|^xm/.test(n)) b.push('suv');
    if (/touring/.test(n)) b.push('touring'); if (/gran coup/.test(n)) b.push('gran_coupe'); else if (/coup/.test(n)) b.push('coupe');
    if (/convertible/.test(n)) b.push('convertible'); if (/active tourer/.test(n)) b.push('mpv'); if (/saloon/.test(n)) b.push('saloon');
    if (/^1 series|^m135/.test(n)) b.push('hatchback'); if (/^i3$|^i4|^i5|^i7/.test(n) && !b.length) b.push('saloon');
    var series = (name.match(/^(\d Series|i\d|iX\d?|X\d|XM|M\d)/i) || [name])[0];
    return { kind: 'new', name: name, reg: 'NEW-' + name.replace(/[^A-Za-z0-9]+/g, '-').toUpperCase(), model: 'BMW ' + name, series: series, group: group, bodyKeys: b, fuelKeys: f };
  }
  /* Model choices: each family of the range (3 Series, X5...), then the M models on their own (M2, M3, M4, M5, M8, M Performance).
     A family choice includes its M cars; an M choice asks for those alone (see match-core.js). */
  /* colour families present in stock, the same list the profile shows */
  function colourList() { var fams = {}; (S.cars || []).forEach(function (car) { var fm = M.colourFamily(car); if (fm) fams[fm] = 1; });
    var l = M.FAMILY.map(function (x) { return x[0]; }).filter(function (x) { return fams[x]; }); if (fams.Other) l.push('Other'); return l.length ? l : M.FAMILY.map(function (x) { return x[0]; }); }
  function allModels() {
    var fam = {}, vars = {};
    pool().concat(S.newRange).forEach(function (c) { var sr = M.seriesOf ? M.seriesOf(c) : c.series; if (sr && !/^M\d/.test(sr)) fam[sr] = 1; var v = M.variantOf(c); if (v) vars[v] = 1; });
    var sort = function (a, b) { return a.localeCompare(b, 'en', { numeric: true }); };
    return Object.keys(fam).sort(sort).concat(Object.keys(vars).sort(sort));
  }
  function pool() { return S.cars.concat(S.newStock || [], S.newRange || []); }
  /* model cards stay only where no real stock covers that model; their budget test uses the cheapest real new car */
  function placeholders() { var st = S.newStock || [];
    var fc = st.length ? Math.min.apply(null, st.map(function (c) { return c.price_gbp; })) : null;
    var fm = st.filter(function (c) { return c.finance; }).map(function (c) { return c.finance.monthly; }); fm = fm.length ? Math.min.apply(null, fm) : null;
    S.newRange = (S.newRange || []).filter(function (p) { return !st.some(function (c) { return M.covers(c, p.name); }); })
      .map(function (p) { p.floor_cash = fc; p.floor_monthly = fm; return p; }); }
  function stockLabel(c) { return c.kind === 'new_stock' ? 'New, in stock' : c.kind === 'new' ? 'Brand new, ordered for you' : c.source === 'group' ? 'We can source this' : 'On my forecourt'; }
  function ready(c) { return c.lead_min && c.lead_max ? (c.lead_min === c.lead_max ? 'Ready in about ' + c.lead_min + ' weeks' : 'Ready in ' + c.lead_min + ' to ' + c.lead_max + ' weeks') : ''; }
  function askModelWa(c) { return 'https://wa.me/' + String(waNum()).replace(/\D/g, '') + '?text=' + encodeURIComponent(hiWho() + ', I like the look of a new ' + c.model + ' on Dan Sells Finder. Could you tell me about this model and what is available?'); }
  function buyOrAsk(c) { return c.kind === 'new' ? '<a class="ct-btn ct-btn-big ct-wa ct-ask" target="_blank" rel="noopener" href="' + esc(askModelWa(c)) + '">Ask ' + esc(whoObj()) + ' about this model</a>'
    : '<button class="ct-btn ct-btn-big ct-buy" type="button" data-buy="' + esc(c.reg) + '">Buy this car</button>'; }
  function brandNew(c) { return c.kind === 'new' || c.kind === 'new_stock'; }
  function byReg(reg) { return pool().find(function (c) { return c.reg === reg; }); }
  /* Lead routing (Dan, 17 Nov 2026): every self sign up and guest is Dan's. On the customer side WhatsApp, booking and
     names always go to Dan, never to an assigned salesperson. Staff screens keep the owner's number. */
  function custSide() { return !S.session || S.session.role === 'customer'; }
  function whoObj() { return waWho() || 'us'; }   /* "Message us", "ask us" */
  function whoSays(one, many) { var w = waWho(); return w ? w + ' ' + one : 'We ' + many; }   /* "We will", "We have" */
  function hiWho() { var w = waWho(); return 'Hi' + (w ? ' ' + w : ''); }   /* WhatsApp openers: "Hi," on the customer side */
  function waNum() { return custSide() ? CFG.DAN_WA : (S.owner && S.owner.whatsapp) || CFG.DAN_WA; }
  /* BETA (26 Nov 2026): customer side copy never names a person; it is "us" and "we". Staff screens keep the owner's name. */
  function waWho() { return custSide() ? '' : S.owner && S.owner.name ? S.owner.name.split(' ')[0] : (S.cust && S.cust.owner_staff_id ? '' : 'Dan'); }

  /* ---------------- routing ---------------- */
  var SCREENS = ['start', 'guestme', 'signin', 'profile', 'discover', 'matches', 'me', 'bought', 'team', 'invites', 'buys', 'pick', 'followups', 'quote', 'present'];
  var HUB = ['followups', 'quote', 'present']; /* Dan's admin tools: admin only, never customers or guests */
  function go(name) { if (location.hash !== '#' + name) location.hash = name; else route(); }
  function route() {
    var h = (location.hash || '').slice(1); if (isAuthHash(h)) h = '';
    h = h || (S.session ? (S.session.role === 'admin' ? 'team' : 'discover') : 'start');
    /* Public visitors land on the browse first start (three questions, then swipe, no account). Sign in stays one tap
       away, and anyone finishing a sign in, a "Tell me when it arrives" alert or a failed link still lands on it. */
    if (!S.session) h = (h === 'signin' || AUTH_ERR || (window.AlertSave && window.AlertSave.get())) ? 'signin' : 'start';
    if (SCREENS.indexOf(h) === -1) h = 'discover';
    var guest = isGuest();
    if (guest) { if (h === 'me' || h === 'bought') h = 'guestme'; else if (h === 'profile') h = 'start'; else if (['discover', 'matches', 'guestme', 'start', 'signin'].indexOf(h) === -1) h = 'discover'; }
    else if (S.session && (h === 'start' || h === 'guestme')) h = 'discover';
    var staff = S.session && S.session.role !== 'customer';
    if ((h === 'team' || h === 'invites' || h === 'buys') && !staff) h = 'discover';
    if (h === 'invites' && S.session.role !== 'admin') h = 'team';
    if (HUB.indexOf(h) !== -1 && S.session.role !== 'admin') h = staff ? 'team' : 'discover';
    /* Staff with no customer picked: Discover and Matches explain what to do, Me shows the account.
       (This used to bounce every tab back to Customers, so the nav looked dead.) */
    var tab = h;
    if (S.session && !S.cust && staff && (h === 'discover' || h === 'matches' || h === 'bought')) h = 'pick';
    else if (S.session && !S.cust && !staff && ['discover', 'matches', 'bought', 'me'].indexOf(h) !== -1) h = 'profile';
    if (h === 'pick') tab = tab === 'bought' ? 'team' : tab;
    if (S.session && S.cust && !S.cust.name && !staff && !guest && h !== 'profile') h = 'profile';
    $$('.ct-screen').forEach(function (s) { s.hidden = s.getAttribute('data-screen') !== h; });
    $('#nav').hidden = !S.session || h === 'start' || h === 'signin';
    $$('[data-nav]').forEach(function (a) { if (a.getAttribute('data-nav') === (h === 'pick' ? tab : h === 'guestme' ? 'me' : h)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $$('[data-staff-only]').forEach(function (e) { e.hidden = !staff; });
    $$('[data-admin-only]').forEach(function (e) { e.hidden = !(S.session && S.session.role === 'admin'); });
    var act = $('#acting'); act.hidden = !(staff && S.cust); if (S.cust) act.textContent = 'For ' + (S.cust.name || 'new customer');
    window.scrollTo(0, 0);
    document.body.classList.toggle('ct-is-guest', guest);
    ({ start: showStart, guestme: showGuestMe, profile: showProfile, discover: showDeck, matches: showMatches, me: showMe, bought: showBought, team: showTeam, invites: showInvites, buys: showBuys, followups: hubShow, quote: hubShow, present: hubShow }[h] || function () {})();
  }
  function hubShow() { if (window.ctHub && S.session && S.session.role === 'admin') window.ctHub.show(location.hash.slice(1)); }
  /* Android style shared axis slide between tabs, where the browser supports view transitions. Moving right
     along the bottom bar slides left, and back the other way. Off with reduced motion. */
  var NAV_ORDER = ['discover', 'matches', 'team', 'followups', 'me'], lastScreen = null;
  function routeAnimated() { var h = (location.hash || '').slice(1), reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduce || !S.session || h === lastScreen || isAuthHash(h)) { lastScreen = h; return route(); }
    var a = NAV_ORDER.indexOf(lastScreen), b = NAV_ORDER.indexOf(h); document.documentElement.dataset.moDir = a !== -1 && b !== -1 && b < a ? 'back' : ''; lastScreen = h;
    try { var vt = document.startViewTransition(route), q = function () {}; vt.ready['catch'](q); vt.finished['catch'](q); vt.updateCallbackDone['catch'](q); } catch (e) { route(); } }
  window.addEventListener('hashchange', routeAnimated);
  /* the phone's back button (or any screen change) never leaves a car sheet or pop up stranded over another screen */
  window.addEventListener('hashchange', function () { openOverlays().forEach(closeOverlay); });
  /* Back with the car sheet open just closes it. Closing it any other way drops the extra history entry again. */
  window.addEventListener('popstate', function () { if (!S.sheetHist) return; S.sheetHist = false; closeOverlay($('#sheet')); });
  function watchSheet() { var sh = $('#sheet'); if (!sh || !window.MutationObserver) return;
    new MutationObserver(function () { if (!sh.hidden || !S.sheetHist) return; S.sheetHist = false; if (history.state && history.state.ctSheet) history.back(); }).observe(sh, { attributes: true, attributeFilter: ['hidden'] }); }

  /* ---------------- sign in ---------------- */
  function initSignin() {
    $('#demoBox').hidden = LIVE; $('#demoBar').hidden = LIVE;
    $('#signinForm').addEventListener('submit', function (e) {
      e.preventDefault(); var em = $('#siEmail').value.trim(), msg = $('#siMsg');
      msg.className = 'ct-msg';
      if (!em) { msg.textContent = 'Please enter your email.'; $('#siEmail').focus(); return; }
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(em)) { msg.textContent = 'That email doesn\u2019t look right. Check it and try again.'; $('#siEmail').focus(); return; }
      if (!LIVE) { msg.textContent = 'Demo mode: no email is sent. Use the button below to carry on.'; $('#demoBox').hidden = false; return; }
      msg.textContent = 'Sending...';
      store.sendLink(em).then(function () { msg.className = 'ct-msg ok'; msg.textContent = 'Check your inbox for the sign in link. It works once. Open it on this phone, or type the code from the email below.'; $('#codeBox').hidden = false; track('sign_in_link_sent'); })
        .catch(function () { msg.textContent = 'That did not send. Try again, or WhatsApp us on 07827 138197.'; });
    });
    if (AUTH_ERR) { var m0 = $('#siMsg'); m0.textContent = (/expired|invalid/i.test(AUTH_ERR.code + AUTH_ERR.text) ? 'That sign in link has expired or was already used. Links work once. Send a new one below.' : 'Sign in did not finish: ' + AUTH_ERR.text + '. Send a new link below.');
      history.replaceState(null, '', location.pathname + location.search); }
    $('#codeForm').addEventListener('submit', function (e) { e.preventDefault(); var em = $('#siEmail').value.trim(), code = $('#siCode').value.replace(/\D/g, ''), msg = $('#siMsg');
      if (code.length < 6) { msg.textContent = 'Type the code from the email.'; return; }
      msg.textContent = 'Checking...'; store.verifyCode(em, code).then(function () { return store.session(); }).then(function (sess) { track('sign_in', { method: 'code' }); afterSignIn(sess); })
        .catch(function () { msg.textContent = 'That code did not work. Check it, or send a new link.'; }); });
    $$('[data-demo]').forEach(function (b) { b.addEventListener('click', function () {
      store.signIn(b.getAttribute('data-demo'), $('#siEmail').value.trim()).then(afterSignIn); track('sign_in', { method: 'demo', role: b.getAttribute('data-demo') }); }); });
  }
  /* email and password, forgot password and Google (behind GOOGLE_LOGIN_ENABLED), next to the email link and code */
  function mountPw() { var box = $('#pwBox'); if (!box || !window.AuthUI) return; box.hidden = false;
    window.AuthUI.mount($('#pwMount'), { sb: sb, cfg: CFG, redirect: APP_URL, code: false, autofocus: false, track: function (n) { track(n); },
      onDone: function () { store.session().then(function (sess) { if (sess && !S.session) afterSignIn(sess); }); } }); }
  function showRecover() { var o = document.createElement('div'); o.className = 'ct-sheet'; o.id = 'recoverSheet'; o.innerHTML = '<div class="ct-sheet-in"><h2>Pick a new password</h2><div id="recoverMount"></div></div>'; document.body.appendChild(o);
    window.AuthUI.recover($('#recoverMount'), { sb: sb, onDone: function () { setTimeout(function () { o.remove(); }, 900); toast('Password saved'); } }); }
  /* answers from the Revvy chat, waiting for a sign in that finished in the app (email link, confirm link or Google) */
  function chatPending(sess) { if (!LIVE || !sess || sess.role !== 'customer' || !window.ChatProfile || !window.ChatProfile.pending()) return Promise.resolve();
    var ans = null; try { ans = JSON.parse(localStorage.getItem('sd_chat_answers_v1') || 'null'); } catch (e) {}
    if (!ans) return Promise.resolve();
    return window.ChatProfile.save(sb, sbUser, ans).then(function () { track('chat_saved_to_profile', { where: 'app' }); try { ans._saved = sess.email || 'yes'; localStorage.setItem('sd_chat_answers_v1', JSON.stringify(ans)); } catch (e) {} toast('Your chat answers are saved to your profile'); })
      .catch(function (e) { console.warn('chat save', e); }); }
  function afterSignIn(sess) {
    if (sess && !sess.guest) { store = LIVE ? supa : demo; S.askedLike = false; }   /* a real sign in always leaves guest mode */
    S.session = sess; if (!sess) { route(); return; }
    var staff = sess.role !== 'customer';
    return chatPending(sess).then(function () { return store.customers(); }).then(function (list) {
      if (!staff) S.cust = list[0] || null;
      else { var last = sessionStorage.getItem('ctActing'); S.cust = list.find(function (c) { return c.id === last; }) || null; }
      return (staff ? Promise.resolve() : guestCarry(sess).then(alertPending)).then(loadCust);
    }).then(function () { resyncPush(); if (!location.hash || location.hash === '#signin') location.hash = staff ? 'team' : (S.cust && S.cust.name ? 'discover' : 'profile'); else route(); iosNudge(); });
  }
  /* "Tell me when it arrives" (alerts.html): the alert waits on this device until the customer has signed in,
     then joins their profile as a must have model (and spec). Their own consent is recorded with it. */
  function alertPending() { var A = window.AlertSave, a = A && A.get(); if (!a) return Promise.resolve();
    var patch = A.build(a, S.cust || {}), row = Object.assign({}, S.cust || {}, patch);
    var CC = ['comms_consent_at', 'comms_consent_text'];
    return store.saveCustomer(row).catch(function (err) { if (!/comms_consent/.test(String((err && (err.message || err.details)) || ''))) throw err;
        var r2 = Object.assign({}, row); CC.forEach(function (k) { delete r2[k]; }); return store.saveCustomer(r2); })
      .then(function (saved) { S.cust = saved; S.deck = []; A.clear(); S.alertJust = a; track('alert_saved', { model: a.model, specs: a.specs.length, source: a.source });
        if (!location.hash || location.hash === '#signin') location.hash = saved && saved.name ? 'discover' : 'profile'; setTimeout(alertSheet, 600); })
      .catch(function (e) { console.warn('alert save', e); toast('Your alert could not be saved just now. Message us on WhatsApp and we will set it up.'); }); }
  function alertSheet() { var a = S.alertJust; if (!a) return; S.alertJust = null; var who = waWho();
    var what = a.model + (a.specs.length ? ' with ' + a.specs.map(function (k) { return M.specLabel ? M.specLabel(k) : k; }).join(', ') : '');
    var o = document.createElement('div'); o.className = 'ct-sheet'; o.id = 'alertSheet'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = '<div class="ct-sheet-in"><h2>Your alert is saved</h2><p>' + esc(what) + '.</p><p class="ct-sub">When one comes into stock that fits, ' + (who ? 'Dan Sells Finder flags it to ' + esc(who) + ' and ' + esc(who) + ' messages you.' : 'Dan Sells Finder flags it and we message you.') + ' Turn on notifications so the app can tell you directly as well.</p>' +
      '<p class="ct-sub">The cars that fit right now are in Discover. To stop an alert at any time: Me, then Stock alerts, then Stop this alert, or reply STOP on WhatsApp.</p>' +
      '<div class="ct-row"><a class="ct-btn ct-btn-big" href="#me" data-alert-x>Turn on notifications</a></div>' +
      '<div class="ct-row"><a class="ct-btn ct-wa" target="_blank" rel="noopener" href="https://wa.me/' + String(waNum()).replace(/\D/g, '') + '?text=' + encodeURIComponent('Hi ' + who + ', I have set an alert on Dan Sells Finder for the ' + what + '. Can you keep an eye out for me?') + '">WhatsApp ' + esc(who) + '</a><button class="ct-btn ct-btn-ghost" type="button" data-alert-x>See the cars that fit now</button></div></div>';
    o.addEventListener('click', function (e) { if (e.target.closest('[data-alert-x]') || e.target === o) o.remove(); }); document.body.appendChild(o); }
  /* alerts already allowed: quietly refresh the subscription so a key change never leaves a phone without alerts */
  function resyncPush() { try { if (!LIVE || !platform.pushSupported() || Notification.permission !== 'granted' || !CFG.VAPID_PUBLIC_KEY) return;
    platform.subscribePush().then(function (sub) { return store.savePush(sub); }).catch(function (e) { console.warn('Dan Sells Finder push resync', e); }); } catch (e) {} }
  function loadCust() {
    if (!S.cust) { S.swipes = {}; S.owner = null; return Promise.resolve(); }
    return Promise.all([store.swipes(S.cust.id), store.owner(S.cust)]).then(function (r) { S.swipes = r[0]; S.owner = r[1]; badge(); });
  }

  /* ---------------- desk questions (same as desk.html), stored in customers.desk ---------------- */
  var O = function (s) { return s.split('|').map(function (x) { var a = x.split('='); return { v: a[0], t: a[1] || a[0] }; }); };
  var DESK = [
    { h: 'Car of interest', f: [['like_model', 'What do they like about this model?', 'text'], ['important', 'What is important when looking for a new car?', 'text'], ['n_model', 'Notes', 'text']] },
    { h: 'Usage', f: [['who', 'Who drives it most', O('me=Mostly them|partner=Partner or someone else|family=Shared around the family|company=Company or pool car')],
      ['life', 'A typical week', O('family=School runs and family life|commute=Daily commute|miles=Big motorway miles|thrill=Driving for fun|style=Turning heads|open=A bit of everything')],
      ['people', 'People', O('one=Just them|two=Two|four=Up to four|five=Five or more|seven=Needs 7 seats')],
      ['boot', 'Boot', O('small=Not much|normal=A normal boot|big=A big boot|tow=Tows')],
      ['charge', 'Home charging', O('yes=Can charge at home|no=Not easily|notsure=Not sure yet')], ['n_usage', 'Notes', 'text']] },
    { h: 'Current car', f: [['cur_car', 'Current car (make and model)', 'line'], ['n_px', 'Part exchange notes', 'text']] },
    { h: 'Must have and would like', f: [['must_text', 'Other must haves', 'text'], ['would_text', 'Other would likes', 'text'], ['n_must', 'Notes', 'text'], ['spec_notes', 'Specified requirements', 'text']] },
    { h: 'Timeline', f: [['when', 'When would they like to be driving it', O('now=As soon as possible|month=Within a month|quarter=In the next few months|browsing=Just browsing for now')], ['n_when', 'Notes', 'text']] },
    { h: 'Funding', f: [['cur_monthly', 'Current monthly payment (\u00a3)', 'num'], ['keep', 'How long do they plan to keep it', O('24=24 months|36=36 months|48=48 months|other=Other')], ['keep_other', 'Other, months', 'num'],
      ['monthly_from', 'Monthly budget from (\u00a3)', 'num'], ['pay_notsure', 'Not sure how they want to pay yet', 'check'],
      ['fund', 'Funding method', O('pcp=BMW Select / PCP|hp=HP|other=Other|savings=Savings|loan=Loan|motability=Motability'), true],
      ['said', 'Has the customer SAID how they are funding?', O('yes=Yes|no=No'), false, true], ['intro_bm', 'Introduction to Business Manager', O('yes=Yes|no=No'), false, true],
      ['n_budget', 'Notes', 'text'], ['n_result', 'Notes on the result', 'text', false, true]] },
    { h: 'Next steps agreed', staff: true, f: [['ns_drive', 'Test drive booked', 'check'], ['ns_drive_when', 'When', 'line'], ['ns_val', 'Valuation on their car', 'check'], ['ns_follow', 'Follow up date', 'date'], ['n_next', 'Notes on next steps', 'text']] },
    { h: 'Customer', f: [['optin', 'Kept posted with occasional news (unsubscribe any time)', 'check'], ['n_customer', 'Notes on the customer', 'text']] }
  ];
  window.ctDeskDef = DESK;
  function deskHtml(staff) { return DESK.filter(function (g) { return staff || !g.staff; }).map(function (g) {
      return '<details class="ct-more"><summary>' + esc(g.h) + ' <em class="ct-opt">optional</em></summary>' + g.f.filter(function (x) { return staff || !x[4]; }).map(function (x) { var k = x[0], t = x[2];
        if (Array.isArray(t)) return '<span class="ct-lab">' + esc(x[1]) + '</span><div class="ct-chips' + (x[3] ? ' ct-multi' : '') + '" data-name="desk_' + k + '">' + t.map(function (o) { return '<button type="button" data-v="' + esc(o.v) + '">' + esc(o.t) + '</button>'; }).join('') + '</div>';
        if (t === 'check') return '<label class="ct-check ct-check-sm"><input type="checkbox" data-desk="' + k + '"> <span>' + esc(x[1]) + '</span></label>';
        if (t === 'text') return '<label class="ct-f"><span>' + esc(x[1]) + '</span><textarea data-desk="' + k + '" rows="2" maxlength="800"></textarea></label>';
        return '<label class="ct-f"><span>' + esc(x[1]) + '</span><input data-desk="' + k + '"' + (t === 'num' ? ' type="number" inputmode="numeric" min="0"' : t === 'date' ? ' type="date"' : '') + '></label>'; }).join('') + '</details>'; }).join(''); }
  function deskFill(f, v) { v = v || {}; $$('[data-desk]', f).forEach(function (el) { var k = el.getAttribute('data-desk'); if (el.type === 'checkbox') el.checked = !!v[k]; else el.value = v[k] == null ? '' : v[k]; });
    DESK.forEach(function (g) { g.f.forEach(function (x) { if (Array.isArray(x[2])) setChoice(f, 'desk_' + x[0], v[x[0]] == null ? (x[3] ? [] : null) : v[x[0]]); }); }); }
  function deskRead(f, prev) { var o = Object.assign({}, prev || {});
    $$('[data-desk]', f).forEach(function (el) { var k = el.getAttribute('data-desk'), val = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? null : +el.value) : el.value.trim();
      if (val === '' || val === null || val === false) delete o[k]; else o[k] = val; });
    DESK.forEach(function (g) { g.f.forEach(function (x) { if (!Array.isArray(x[2]) || !$('[data-name="desk_' + x[0] + '"]', f)) return; var v = choice(f, 'desk_' + x[0]); if (v == null || (Array.isArray(v) && !v.length)) delete o[x[0]]; else o[x[0]] = v; }); }); return o; }

  /* ---------------- profile form ---------------- */
  function bindChoice(root) {
    $$('.ct-seg[data-name], .ct-chips[data-name]', root).forEach(function (g) {
      g.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return;
        if (g.classList.contains('ct-multi')) { var nowOn = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', nowOn ? 'true' : 'false');
          /* fuel: Open minded and named fuels are exclusive; nothing picked falls back to Open minded */
          if (g.getAttribute('data-name') === 'fuel') { var op = $('[data-v=open]', g); if (b === op && nowOn) $$('button', g).forEach(function (x) { if (x !== op) x.setAttribute('aria-pressed', 'false'); }); else if (nowOn) op.setAttribute('aria-pressed', 'false');
            if (!$$('button[aria-pressed=true]', g).length) op.setAttribute('aria-pressed', 'true'); } }
        else $$('button', g).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        platform.haptic(8); showDeps(root); });
    });
  }
  function choice(root, name) { var g = $('[data-name="' + name + '"]', root); if (!g) return null;
    var on = $$('button[aria-pressed=true]', g).map(function (b) { return b.getAttribute('data-v'); }); return g.classList.contains('ct-multi') ? on : (on[0] || null); }
  function setChoice(root, name, v) { var g = $('[data-name="' + name + '"]', root); if (!g) return; var vs = [].concat(v == null ? [] : v);
    $$('button', g).forEach(function (b) { b.setAttribute('aria-pressed', vs.indexOf(b.getAttribute('data-v')) !== -1 ? 'true' : 'false'); }); }
  function showDeps(root) { $$('[data-show]', root).forEach(function (el) { var m = el.getAttribute('data-show').match(/^(\w+)(!?=)(\w+)$/); var v = choice(root, m[1]);
    el.hidden = m[2] === '=' ? v !== m[3] : (v === m[3] || !v); }); }
  function showProfile() {
    var f = $('#profileForm'), c = S.cust || {}, staff = S.session.role !== 'customer';
    $('#pfTitle').textContent = staff ? (c.id ? 'Edit ' + (c.name || 'customer') : 'Add a customer') : 'About you';
    var rb = $('#pfRef'); if (rb) { rb.innerHTML = staff ? refBadge(c) : ''; rb.hidden = !rb.innerHTML; }
    /* staff can add a customer with just a name; customers still give a mobile */
    f.elements.phone.required = !staff; f.elements.phone.setAttribute('aria-required', String(!staff)); var rq = f.elements.phone.closest('label').querySelector('.ct-req'); if (rq) rq.textContent = staff ? 'optional' : 'required';
    $('#pfSub').textContent = staff ? 'Fill in what the customer told you. Their matches, swipes and photos stay visible to you and Dan only.' : 'Takes a minute. The more you tell me, the better your matches.';
    drawTri('#modelChips', allModels().map(function (m) { return { key: m, label: m }; }), c.models || [], c.models_must || []);
    ['name', 'phone', 'email', 'postcode', 'monthly_gbp', 'cash_gbp', 'deposit_gbp'].forEach(function (k) { if (f.elements[k]) f.elements[k].value = c[k] == null ? '' : c[k]; });
    f.elements.annual_mileage.value = String(c.annual_mileage || 8000);
    setChoice(f, 'budget_type', c.budget_type || 'monthly'); var fp = M.fuelPrefs(c); drawTri('#fuelChips', FUEL_OPTS, fp.all.length ? fp.all : ['open'], fp.must); setChoice(f, 'mileage_bands', c.mileage_bands || []); setBody('#bodyChips', c.body, M.bodyMust(c));
    f.elements.email_alerts.checked = !!c.email_alerts; f.elements.year_from.value = c.year_from ? String(c.year_from) : '';
    setChoice(f, 'new_used', c.new_used || 'both');
    var fams = {}; S.cars.forEach(function (car) { var fm = M.colourFamily(car); if (fm) fams[fm] = 1; });
    var famList = M.FAMILY.map(function (x) { return x[0]; }).filter(function (x) { return fams[x]; }); if (fams.Other) famList.push('Other');
    drawTri('#colourChips', [{ key: 'Any', label: 'Any' }].concat(famList.map(function (x) { return { key: x, label: x }; })), c.colours || ['Any'], c.colours_must || []);
    drawTri('#specChips', M.specOptions(), c.specs || [], c.specs_must || []);
    var px = c.px || {}; setChoice(f, 'px_has', px.reg ? 'yes' : 'no');
    f.elements.px_reg.value = px.reg || ''; f.elements.px_mileage.value = px.mileage || '';
    ['px_valuation_gbp', 'px_valued_on', 'px_settlement_gbp', 'px_settlement_valid_until'].forEach(function (k) { f.elements[k].value = c[k] == null ? '' : c[k]; });
    /* one settlement box: older profiles kept "finance still owed" inside px, carry it across */
    if (f.elements.px_settlement_gbp.value === '' && px.finance_outstanding != null) f.elements.px_settlement_gbp.value = px.finance_outstanding;
    $('#pxValBy').textContent = valBy(c); liveEquity();
    drawRates(c.px_condition_ratings); $('#pxConfirm').checked = false;
    $('#pxConfirmLabel').textContent = staff ? 'I confirm, on behalf of the customer, that this is what they told me' : 'I confirm';
    openSections(c);
    $('#pxConfirmed').textContent = c.px_terms_confirmed_at ? 'Last confirmed ' + new Date(c.px_terms_confirmed_at).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + (c.px_terms_confirmed_by === 'staff' && !staff ? ' by us' : '') : '';
    S.pxPhotos = (px.photos || []).slice(); drawThumbs(); showDeps(f);
    var dk = $('#deskBox'); if (dk.getAttribute('data-for') !== String(staff)) { dk.innerHTML = deskHtml(staff); dk.setAttribute('data-for', String(staff)); bindChoice(dk); } deskFill(f, c.desk);
    var cb = $('#commsConsent'); if (cb) { cb.checked = !!c.comms_consent_at; var nt = $('#commsConsentNote');
      nt.textContent = c.user_id ? 'This customer signed in themselves, so they have agreed to use Dan Sells Finder.' : c.comms_consent_at ? 'Consent recorded ' + new Date(c.comms_consent_at).toLocaleDateString('en-GB') + (c.comms_consent_by_name ? ' by ' + c.comms_consent_by_name : '') + '. Untick and save to withdraw it: their swipe links stop working.' : 'Leave this unticked and nothing is ever sent to them. You can still print their customer page.'; }
    $('#pfSave').textContent = staff ? 'Save and find matches' : 'Find my match';
  }
  /* Body or size: one shape. Tap once for would like, twice for must have (only that shape), a third time to clear.
     Any clears it. Used by the profile and the guest start. */
  function setBody(sel, body, must) { $$(sel + ' button').forEach(function (b) { var v = b.getAttribute('data-v'), on = body && body !== 'any' ? v === body : v === 'any';
      var st = on && v !== 'any' ? (must ? 'must' : 'like') : ''; b.setAttribute('data-state', st); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
  function bodyVal(sel) { var b = $$(sel + ' button').filter(function (x) { var st = x.getAttribute('data-state'); return st === 'like' || st === 'must'; })[0];
    return b ? { body: b.getAttribute('data-v'), must: b.getAttribute('data-state') === 'must' } : { body: 'any', must: false }; }
  function bindBody(g) { if (!g || g._bodyBound) return; g._bodyBound = true;
    g.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var v = b.getAttribute('data-v'), st = b.getAttribute('data-state') || '';
      if (v === 'any') { setBody('#' + g.id, 'any', false); }
      else if (!st) setBody('#' + g.id, v, false); else if (st === 'like') setBody('#' + g.id, v, true); else setBody('#' + g.id, 'any', false);
      platform.haptic(8); }); }
  function drawTri(sel, opts, on, must) { var lastG = null; $(sel).innerHTML = opts.map(function (o) { var st = must.indexOf(o.key) !== -1 ? 'must' : on.indexOf(o.key) !== -1 ? 'like' : '';
      var head = o.group && o.group !== lastG ? '<span class="ct-grp">' + esc(o.group) + '</span>' : ''; lastG = o.group || lastG;
      return head + '<button type="button" data-v="' + esc(o.key) + '" data-state="' + st + '" aria-pressed="' + (st ? 'true' : 'false') + '">' + esc(o.label) + '</button>'; }).join(''); }
  function triVals(sel) { var on = [], must = []; $$(sel + ' button').forEach(function (b) { var st = b.getAttribute('data-state'), v = b.getAttribute('data-v'); if (st) on.push(v); if (st === 'must') must.push(v); }); return { on: on, must: must }; }
  var FUEL_L = { petrol: 'Petrol', diesel: 'Diesel', hybrid: 'Hybrid', phev: 'Plug in hybrid', electric: 'Electric' };
  var FUEL_OPTS = [{ key: 'open', label: 'Open minded' }].concat(['petrol', 'diesel', 'hybrid', 'phev', 'electric'].map(function (k) { return { key: k, label: FUEL_L[k] }; }));
  function fuelText(c) { var fp = M.fuelPrefs(c), n = function (l) { return l.map(function (x) { return FUEL_L[x] || x; }).join(', '); };
    if (!fp.all.length) return 'Open minded'; if (fp.legacy) return n(fp.all);
    return [fp.must.length ? 'Must have: ' + n(fp.must) : '', fp.want.length ? 'Would like: ' + n(fp.want) : ''].filter(Boolean).join('. '); }
  function bandsText(c) { var l = (c.mileage_bands || []).map(function (k) { return M.MILEAGE_BANDS[k] ? M.MILEAGE_BANDS[k].label : k; }); return l.length ? l.join(', ') : 'Any'; }
  function modelsText(c) { var must = c.models_must || [], like = (c.models || []).filter(function (m) { return must.indexOf(m) === -1; });
    if (!must.length && !like.length) return 'Any'; return [must.length ? 'Must have: ' + must.join(', ') : '', like.length ? 'Would like: ' + like.join(', ') : ''].filter(Boolean).join('. '); }
  function equity(c) { if (c.px_valuation_gbp == null || c.px_settlement_gbp == null) return null; var e = c.px_valuation_gbp - c.px_settlement_gbp;
    return { neg: e < 0, text: M.gbp(Math.abs(e)), label: e < 0 ? 'Negative equity, subject to inspection and settlement confirmation' : 'Estimated equity, subject to inspection and settlement confirmation' }; }
  function valBy(c) { if (c.px_valuation_gbp == null) return ''; var who = c.px_valuation_set_by === 'customer' ? (S.session && S.session.role === 'customer' ? 'you' : 'the customer') : custSide() ? 'us' : (c.px_valuation_set_by_name || 'Dan');
    return 'Valuation entered by ' + who + (c.px_valued_on ? ', valued on ' + fmtDate(c.px_valued_on) : ''); }
  function pxMoneyHtml(c) { var bits = []; if (c.px_valuation_gbp != null) bits.push('PX valuation ' + M.gbp(c.px_valuation_gbp) + (c.px_valued_on ? ' (' + fmtDate(c.px_valued_on) + ')' : ''));
    if (c.px_settlement_gbp != null) bits.push('Settlement ' + M.gbp(c.px_settlement_gbp) + (c.px_settlement_valid_until ? ' valid until ' + fmtDate(c.px_settlement_valid_until) : ''));
    var e = equity(c); return (bits.length ? '<p>' + esc(bits.join(' \u00b7 ')) + '</p>' : '') + (c.px_valuation_gbp != null ? '<p>' + esc(valBy(c)) + '</p>' : '') + (e ? '<p><span class="ct-pill' + (e.neg ? ' hot' : '') + '">' + esc(e.text) + '</span> ' + esc(e.label) + '</p>' : ''); }
  function liveEquity() { var f = $('#profileForm').elements, st = f.px_settlement_gbp.value, el = $('#pxEquity');
    var v = S.session && S.session.role !== 'customer' ? f.px_valuation_gbp.value : (S.cust && S.cust.px_valuation_gbp != null ? String(S.cust.px_valuation_gbp) : '');
    var e = equity({ px_valuation_gbp: v === '' ? null : +v, px_settlement_gbp: st === '' ? null : +st }); el.hidden = !e; if (e) { el.className = 'ct-equity' + (e.neg ? ' neg' : ''); el.innerHTML = '<b>' + esc(e.text) + '</b><small>' + esc(e.label) + '</small>'; } }
  /* Overall condition is the one rating asked for. The other areas sit behind "Add more detail" and open by themselves
     when a customer has already filled one in. Keys are unchanged, so saved ratings and the desk still read the same. */
  function drawRates(r) { r = r || {};
    function row(a, placeholder) { var x = r[a[0]] || {};
      return '<div class="ct-rate" data-area="' + a[0] + '"><div class="ct-rate-h"><span>' + a[1] + '</span><em>' + (x.rating ? RATE_L[x.rating] : '') + '</em></div><div class="ct-rate-b">' +
        [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-r="' + n + '" aria-label="' + RATE_L[n] + '" title="' + RATE_L[n] + '" aria-pressed="' + (x.rating === n ? 'true' : 'false') + '">' + n + '</button>'; }).join('') +
        '</div><input type="text" maxlength="300" placeholder="' + placeholder + '" value="' + esc(x.notes || '') + '"></div>'; }
    var more = RATE_AREAS.slice(1), open = more.some(function (a) { return r[a[0]] && (r[a[0]].rating || r[a[0]].notes); });
    $('#pxRates').innerHTML = row(RATE_AREAS[0], 'Anything we should know (optional)') +
      '<details class="ct-more"' + (open ? ' open' : '') + '><summary>Add more detail about the car (optional)</summary><div class="ct-rates">' +
      more.map(function (a) { return row(a, 'Notes (optional)'); }).join('') + '</div></details>'; }
  /* the one condition word kept for emails and older readers, taken from Overall condition */
  function overallLabel(r) { var x = (r || {}).overall; return x && x.rating ? RATE_L[x.rating] : ''; }
  function readRates() { var o = {}; $$('#pxRates .ct-rate').forEach(function (el) { var b = $('button[aria-pressed=true]', el), n = $('input', el).value.trim();
      if (b || n) o[el.getAttribute('data-area')] = Object.assign(b ? { rating: +b.getAttribute('data-r') } : {}, n ? { notes: n } : {}); }); return o; }
  function drawThumbs() { $('#pxThumbs').innerHTML = S.pxPhotos.map(function (p) { return p.preview ? '<img src="' + esc(p.preview) + '" alt="Part exchange photo">' : '<span class="ct-pill">Photo saved</span>'; }).join(''); }
  window.ctCrdPrintCurrent = function () { if (S.cust && window.ctCrd) window.ctCrd.open(S.cust, S.session); else toast('Save the customer first, then print.'); };
  function initProfile() {
    var f = $('#profileForm'); bindChoice(f); bindBody($('#bodyChips'));
    /* choosing "I have one" opens the part exchange section, so its questions are right there */
    $('.ct-seg[data-name="px_has"]', f).addEventListener('click', function () { if (choice(f, 'px_has') === 'yes') $('details.ct-sec[data-sec="px"]', f).open = true; });
    ['px_valuation_gbp', 'px_settlement_gbp'].forEach(function (k) { f.elements[k].addEventListener('input', liveEquity); });
    $('#pxRates').addEventListener('click', function (e) { var b = e.target.closest('button[data-r]'); if (!b) return; var row = b.closest('.ct-rate'), on = b.getAttribute('aria-pressed') === 'true';
      $$('button', row).forEach(function (x) { x.setAttribute('aria-pressed', 'false'); }); if (!on) b.setAttribute('aria-pressed', 'true');
      $('.ct-rate-h em', row).textContent = on ? '' : RATE_L[+b.getAttribute('data-r')]; platform.haptic(6); });
    $$('.ct-tri', f).forEach(function (g) { if (g.getAttribute('data-tri') === 'body') return; g.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return;
      var v = b.getAttribute('data-v'), st = b.getAttribute('data-state'), anyKey = g.id === 'colourChips' ? 'Any' : g.id === 'fuelChips' ? 'open' : null, any = !!anyKey;
      var nx = any && v === anyKey ? (st ? '' : 'like') : (st === '' ? 'like' : st === 'like' ? 'must' : '');
      if (any && v === anyKey && nx) $$('button', g).forEach(function (x) { x.setAttribute('data-state', ''); x.setAttribute('aria-pressed', 'false'); });
      if (any && v !== anyKey) { var a = $('[data-v="' + anyKey + '"]', g); a.setAttribute('data-state', ''); a.setAttribute('aria-pressed', 'false'); }
      b.setAttribute('data-state', nx); b.setAttribute('aria-pressed', nx ? 'true' : 'false'); platform.haptic(8); }); });
    $('#pxFile').addEventListener('change', function (e) {
      var files = [].slice.call(e.target.files || []).slice(0, 6); var cid = (S.cust && S.cust.id) || (S.pendingId = S.pendingId || uuid());
      $('#pfMsg').textContent = 'Adding photos...';
      Promise.all(files.map(function (fl) { return store.uploadPx(cid, fl); })).then(function (r) { S.pxPhotos = S.pxPhotos.concat(r); drawThumbs(); $('#pfMsg').textContent = ''; })
        .catch(function () { $('#pfMsg').textContent = 'A photo did not upload. You can send photos on WhatsApp instead.'; });
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var el = f.elements, msg = $('#pfMsg'), staff = S.session.role !== 'customer', btn = $('#pfSave');
      if (btn.disabled) return; clearErrs(f); banner(f, ''); msg.textContent = '';
      var bad = [], ph = el.phone.value.replace(/[^\d+]/g, ''), em = staff ? el.email.value.trim() : '';
      if (!el.name.value.trim()) bad.push(fieldErr(f, 'name', 'Add a name.'));
      if (!ph) { if (!staff) bad.push(fieldErr(f, 'phone', 'Add a mobile number.')); } else if (!/^07\d{9}$/.test(ph.replace(/^\+?44/, '0').replace(/^00/, ''))) bad.push(fieldErr(f, 'phone', 'Please use a UK mobile starting 07 or +447, like 07700 900123.'));
      ['monthly_gbp', 'cash_gbp', 'deposit_gbp', 'px_mileage'].forEach(function (k) { var x = el[k]; if (!x) return; var raw = String(x.value).trim(); if ((x.validity && x.validity.badInput) || /-\s*$/.test(raw) || (raw !== '' && !(+raw >= 0))) bad.push(fieldErr(f, k, k === 'px_mileage' ? 'Mileage can\'t go below zero. Just the figure, like 30000.' : 'Amounts can\'t go below zero. Just the figure, like 400.')); });
      if (em && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(em)) bad.push(fieldErr(f, 'email', 'That email does not look right.'));
      var rated = Object.keys(readRates()).length > 0;
      if (choice(f, 'px_has') === 'yes' && rated && !$('#pxConfirm').checked) bad.push(fieldErr(f, $('#pxConfirm'), 'Tick I confirm, because condition ratings are filled in.'));
      if (choice(f, 'px_has') === 'yes' && !el.px_reg.value.trim()) bad.push(fieldErr(f, 'px_reg', 'Add the part exchange reg, or choose No part exchange.'));
      bad = bad.filter(Boolean);
      bad.forEach(function (el) { var d = el.closest('details'); if (d) d.open = true; });
      if (bad.length) { banner(f, bad.length === 1 ? 'One thing to fix before saving.' : bad.length + ' things to fix before saving.'); bad[0].scrollIntoView({ block: 'center' }); bad[0].focus({ preventScroll: true }); return; }
      var c = Object.assign({}, S.cust || {}, { id: (S.cust && S.cust.id) || S.pendingId || undefined, name: el.name.value.trim(), phone: el.phone.value.trim() || null, postcode: el.postcode.value.trim().toUpperCase(),
        budget_type: choice(f, 'budget_type'), monthly_gbp: +el.monthly_gbp.value || null, cash_gbp: +el.cash_gbp.value || null, deposit_gbp: +el.deposit_gbp.value || null,
        annual_mileage: +el.annual_mileage.value, colours: triVals('#colourChips').on.filter(function (x) { return x !== 'Any'; }), colours_must: triVals('#colourChips').must, specs: triVals('#specChips').on, specs_must: triVals('#specChips').must, fuel: triVals('#fuelChips').on.filter(function (x) { return x !== 'open'; }).join(',') || 'open', fuel_must: triVals('#fuelChips').must.filter(function (x) { return x !== 'open'; }), mileage_bands: [].concat(choice(f, 'mileage_bands') || []), body: bodyVal('#bodyChips').body, body_must: bodyVal('#bodyChips').must, models: $$('#modelChips button').length ? triVals('#modelChips').on : ((S.cust || {}).models || []), models_must: $$('#modelChips button').length ? triVals('#modelChips').must : ((S.cust || {}).models_must || []), year_from: +el.year_from.value || null, new_used: choice(f, 'new_used') });
      if (staff) { c.email = el.email.value.trim() || null; c.email_alerts = el.email_alerts.checked; } /* staff can save a customer with a name only */
      c.desk = deskRead(f, (S.cust || {}).desk); c.desk.body_must = c.body_must || undefined; /* mirrored until customers.body_must exists (update-2026-11-17-body-must.sql) */
      if (staff && $('#commsConsent')) { var want = $('#commsConsent').checked, had = !!(S.cust && S.cust.comms_consent_at);
        if (want && !had) {
          /* failsafe: a second, plain statement of what ticking means, before anything is recorded */
          if (!window.confirm('Please confirm.\n\n' + (c.name || 'This customer') + ' has agreed that you can message them, and that you can set them up on Dan Sells Finder so they can use it themselves.\n\nNothing is sent automatically. You choose when to send anything.\n\nPress Cancel to save the profile WITHOUT recording consent.')) {
            /* the profile always saves; declining only means consent is not recorded */
            $('#commsConsent').checked = false; msg.textContent = 'Saved without messaging consent. Nothing will be sent to them.'; }
          else { c.comms_consent_at = new Date().toISOString(); c.comms_consent_text = CONSENT_TEXT; c.comms_consent_by_name = S.session.name || ''; } }
        else if (!want && had) { c.comms_consent_at = null; c.comms_consent_text = null; c.comms_consent_by_name = null; c.comms_consent_by = null; } }
      var num = function (v) { return v === '' ? null : Math.max(0, Math.round(+v)); }, prevVal = S.cust ? S.cust.px_valuation_gbp : null;
      /* Dan's valuation: only staff write it. A customer's save keeps whatever is already there (the field is hidden from them). */
    if (staff) { c.px_valuation_gbp = num(el.px_valuation_gbp.value); c.px_valued_on = el.px_valued_on.value || null; }
      c.px_settlement_gbp = num(el.px_settlement_gbp.value); c.px_settlement_valid_until = el.px_settlement_valid_until.value || null;
      if (c.px_valuation_gbp !== prevVal && c.px_valuation_gbp != null) { c.px_valuation_set_by = staff ? 'staff' : 'customer'; c.px_valuation_set_by_name = staff ? (S.session.name || 'Dan') : ''; }
      if (choice(f, 'px_has') === 'yes') { c.px_condition_ratings = readRates();
        if ($('#pxConfirm').checked) { c.px_terms_confirmed_at = new Date().toISOString(); c.px_terms_confirmed_by = staff ? 'staff' : 'customer'; } }
      else { c.px_condition_ratings = {}; c.px_terms_confirmed_at = null; c.px_terms_confirmed_by = null; c.px_valuation_gbp = c.px_settlement_gbp = null; c.px_valued_on = c.px_settlement_valid_until = null; }
      if (LIVE) { delete c.px_valuation_set_by; delete c.px_valuation_set_by_name; delete c.px_valuation_set_by_user; } /* stamped by the database */
      c.px = choice(f, 'px_has') === 'yes' ? { reg: M.normReg(el.px_reg.value), mileage: +el.px_mileage.value || null, condition: overallLabel(c.px_condition_ratings), finance_outstanding: c.px_settlement_gbp, /* mirror of the settlement figure, kept for older readers */
        photos: S.pxPhotos.map(function (p) { return LIVE ? { path: p.path, link: p.link } : p; }) } : null;
      var wasNew = !(S.cust && S.cust.id); busy(btn, true);
      /* the profile always saves: until the consent SQL has been run the database has no consent columns, so save without them */
      var CC = ['comms_consent_at', 'comms_consent_text', 'comms_consent_by_name', 'comms_consent_by'];
      store.saveCustomer(c).catch(function (err) { var m = String((err && (err.message || err.details)) || '');
        if (!/comms_consent/.test(m)) throw err; var c2 = Object.assign({}, c); CC.forEach(function (k) { delete c2[k]; });
        return store.saveCustomer(c2).then(function (saved) { setTimeout(function () { toast('Saved. Consent could not be recorded yet, so nothing will be sent to them.'); }, 1200); return saved; }); })
        .then(function (saved) { S.cust = saved; S.pendingId = null; sessionStorage.setItem('ctActing', saved.id); track('profile_saved', { by: staff ? 'staff' : 'customer' }); return loadCust(); })
        .then(function () { busy(btn, false); toast(staff ? (wasNew ? 'Customer added' : 'Customer saved') : 'Saved'); S.deck = []; S.relax = null; go('discover'); setTimeout(iosNudge, 50); })
        .catch(function (err) { busy(btn, false); console.warn('save customer', err); banner(f, plainErr(err)); track('profile_save_failed', { code: (err && err.code) || '' }); });
    });
  }

  /* ---------------- deck ---------------- */
  function buildDeck() {
    var ranked = M.rank(pool(), relaxed(S.cust, S.relax));
    /* Never pad the deck with cars outside the customer's filters: an empty deck shows the end screen instead.
       One card per stable id (reg), and nothing already swiped. */
    var deep = platform.deepLink().reg, seen = S.swipes, ids = {};
    var fly = S.flying || {};
    S.deck = ranked.filter(function (x) { var id = x.car.reg; if (!id || seen[id] || ids[id] || fly[id]) return false; ids[id] = 1; return true; });
    spreadTwins(S.deck);
    if (deep) { var i = S.deck.findIndex(function (x) { return M.normReg(x.car.reg) === deep; }); if (i > 0) S.deck.unshift(S.deck.splice(i, 1)[0]); }
    S.emptyWhy = S.deck.length ? null : emptyReason(ranked);
  }
  /* Two cars that look the same (same model, colour and price) never sit back to back, so a swipe never seems to show the same car twice. */
  function spreadTwins(d) { var look = function (x) { var c = x.car; return [c.model, c.colour, c.price, c.kind === 'new' ? '' : c.year].join('|').toLowerCase(); };
    for (var i = 1; i < d.length; i++) { if (look(d[i]) !== look(d[i - 1])) continue; for (var j = i + 1; j < d.length; j++) if (look(d[j]) !== look(d[i - 1])) { var t = d[j]; d.splice(j, 1); d.splice(i, 0, t); break; } } return d; }
  /* Why nothing is left, in plain words. Each check loosens one thing, so the customer hears the real reason. */
  function emptyReason(ranked) {
    if (ranked.length) return { kind: 'seen' };
    var cust = S.cust || {}, fits = M.rank(pool(), Object.assign({}, cust, { budget_type: null, cash_gbp: 0, monthly_gbp: 0 })).map(function (x) { return x.car; });
    if (cust.new_used === 'new' && !fits.some(brandNew)) return { kind: 'nonew' };
    var gap = M.budgetGap(fits, cust);   /* monthly budgets in monthly figures, cash in cash */
    if (gap) return { kind: 'budget', gap: gap };
    return { kind: 'choices' };
  }
  /* A wider search for this visit only. Each step loosens one thing; the customer's own answers are never changed by it. */
  var WIDEN = {
    fuel: function (p) { p.fuel = 'open'; p.fuel_must = []; }, body: function (p) { p.body = 'any'; }, models: function (p) { p.models = []; p.models_must = []; },
    year: function (p) { p.year_from = null; }, colours: function (p) { p.colours = []; p.colours_must = []; },
    specs: function (p) { p.specs = []; p.specs_must = []; }, new_used: function (p) { p.new_used = 'both'; }
  };
  function relaxed(cust, relax) {
    var p = Object.assign({}, cust || {});
    if (!relax) return p;
    if (relax.budget && p.budget_type === 'cash') p.cash_gbp = (p.cash_gbp || 0) + relax.budget;
    if (relax.budget && p.budget_type === 'monthly') p.monthly_gbp = (p.monthly_gbp || 0) + relax.budget;
    if (relax.budgetTo != null && p.budget_type === 'cash') p.cash_gbp = relax.budgetTo;
    if (relax.budgetTo != null && p.budget_type === 'monthly') p.monthly_gbp = relax.budgetTo;
    (relax.clear || []).forEach(function (k) { WIDEN[k](p); });
    return p;
  }
  function unswiped(cars) { return cars.filter(function (c) { return !S.swipes[c.reg]; }); }
  /* The price a car is measured at against the budget: its cash price, or its lender monthly figure */
  function budgetValue(c, type) { return type === 'cash' ? c.price_gbp : ((c.finance && c.finance.monthly) || c.monthly_gbp); }
  function widenOptions(cust) {
    var out = [];
    var add = function (label, relax) { var n = M.rank(unswiped(pool()), relaxed(cust, relax)).length; if (n) out.push({ label: label, relax: relax, n: n }); };
    if (cust.budget_type === 'cash' || cust.budget_type === 'monthly') {
      /* the cheapest cars that fit everything except the budget: "raise your budget to £X to see them" */
      var rest = M.rank(unswiped(pool()), Object.assign({}, cust, { budget_type: null, cash_gbp: 0, monthly_gbp: 0 })).map(function (x) { return x.car; });
      var vals = rest.map(function (c) { return budgetValue(c, cust.budget_type); }).filter(function (v) { return v > 0; }).sort(function (a, b) { return a - b; });
      if (vals.length) {
        var lowest = Math.ceil(vals[0]), money = Number(lowest).toLocaleString('en-GB', { maximumFractionDigits: 0 });
        var n = M.rank(unswiped(pool()), relaxed(cust, { budgetTo: lowest })).length;
        if (n) out.push({ label: 'Raise your ' + (cust.budget_type === 'cash' ? 'budget' : 'monthly budget') + ' to \u00a3' + money + (cust.budget_type === 'monthly' ? ' a month' : '') + ' to see', relax: { budgetTo: lowest }, n: n });
      }
    }
    if (cust.budget_type === 'cash') [50, 500].forEach(function (s) { add('Increase budget by \u00a3' + s + ' to see', { budget: s }); });
    if (cust.budget_type === 'monthly') [50, 100].forEach(function (s) { add('Increase budget by \u00a3' + s + ' a month to see', { budget: s }); });
    if (M.fuelPrefs(cust).must.length) add('Any fuel', { clear: ['fuel'] }); /* a would like fuel never hides a car, so only a must have needs widening */
    if (M.bodyMust(cust)) add('Any shape or size', { clear: ['body'] }); /* only a must have shape hides cars */
    if ((cust.models || []).length) add('Any model', { clear: ['models'] });
    if (cust.year_from) add('Any model year', { clear: ['year'] });
    if ((cust.colours || []).length) add('Any colour', { clear: ['colours'] });
    if ((cust.specs || []).length) add('Drop the spec choices', { clear: ['specs'] });
    if (cust.new_used === 'new' || cust.new_used === 'used') add('Include ' + (cust.new_used === 'new' ? 'used cars' : 'brand new cars') + ' too', { clear: ['new_used'] });
    return out.slice(0, 5);
  }
  function paintWiden() {
    var box = $('#deckWiden'), opts = widenOptions(S.cust || {});
    box._opts = opts;
    box.innerHTML = opts.length ? '<p class="ct-sub">Or widen one thing, and I will show you what fits:</p>' + opts.map(function (o, i) {
      return '<button class="ct-btn ct-btn-ghost" type="button" data-widen="' + i + '">' + esc(o.label) + ' (' + o.n + (o.n === 1 ? ' car' : ' cars') + ')</button>'; }).join('') : '';
  }
  /* What the customer asked for, in words: "M3, 2024 or newer, up to £40,000" */
  function criteriaOf(c) {
    return { new_used: c.new_used || 'both', budget_type: c.budget_type || null, cash_gbp: c.cash_gbp || null, monthly_gbp: c.monthly_gbp || null,
      fuel: c.fuel || 'open', fuel_must: M.fuelPrefs(c).must, body: c.body || 'any', models: c.models || [], models_must: c.models_must || [], mileage_bands: c.mileage_bands || [], year_from: c.year_from || null,
      colours: c.colours || [], colours_must: c.colours_must || [], specs: c.specs || [], specs_must: c.specs_must || [] };
  }
  function describeCriteria(k) {
    var budget = k.budget_type === 'cash' && k.cash_gbp ? 'up to \u00a3' + Number(k.cash_gbp).toLocaleString('en-GB') : k.budget_type === 'monthly' && k.monthly_gbp ? 'up to \u00a3' + Number(k.monthly_gbp).toLocaleString('en-GB') + ' a month' : '';
    return [k.models.length ? k.models.join(', ') : 'Any model', k.year_from ? k.year_from + ' or newer' : '', k.fuel !== 'open' ? k.fuel : '', k.body !== 'any' ? k.body : '', k.new_used === 'new' ? 'brand new' : k.new_used === 'used' ? 'used' : '', budget].filter(Boolean).join(', ');
  }
  function notifyMe() {
    var cust = S.cust || {}, msg = $('#notifyMsg'), k = criteriaOf(cust), label = describeCriteria(k);
    msg.className = 'ct-msg'; msg.textContent = 'Saving...';
    store.alertRequest({ customer_id: cust.id, criteria: k, label: label }).then(function () {
      msg.className = 'ct-msg ok'; msg.textContent = 'Done. I will message you the moment a car like this comes in.'; track('alert_request', { models: k.models.length, year: !!k.year_from }); })
      .catch(function (err) { msg.className = 'ct-msg'; msg.textContent = plainErr(err); });
  }
  function paintEmpty() {
    var why = S.emptyWhy || { kind: 'seen' }, who = whoObj(), ask = 'https://wa.me/' + String(waNum()).replace(/\D/g, '');
    var askLink = '<a class="ct-btn ct-btn-ghost" target="_blank" rel="noopener" href="' + esc(ask + '?text=' + encodeURIComponent(hiWho() + ', I could not find a car in my search on Dan Sells Finder. Can you help?')) + '">Message ' + esc(who) + '</a>';
    var t = 'That is everyone for now.', p = 'New cars arrive most mornings. Turn on alerts and I will tell you when one fits.', acts = '<a class="ct-btn" href="#matches">See your matches</a>';
    if (why.kind === 'budget') { t = 'Nothing in your budget right now.'; p = M.budgetGapText(why.gap, who); acts = '<a class="ct-btn" href="#profile">Change my budget</a>' + askLink; }
    else if (why.kind === 'nonew') { t = 'No brand new cars in stock that fit.'; p = 'Brand new cars come in and out of stock. ' + whoSays('can', 'can') + ' order one to your spec.'; acts = '<a class="ct-btn" href="#profile">Change my choices</a>' + askLink; }
    else if (why.kind === 'choices') { t = 'No cars match every choice you made.'; p = 'Try opening up the body, fuel or colour on your profile.'; acts = '<a class="ct-btn" href="#profile">Change my choices</a>' + askLink; }
    $('#deckEmptyT').textContent = t; $('#deckEmptyP').textContent = p; $('#deckEmptyActs').innerHTML = acts;
    paintWiden(); $('#notifyMsg').textContent = '';
  }
  /* the profile's sections open when they already hold an answer, so a returning customer sees what they chose */
  function openSections(c) { var sec = function (k) { return $('#profileForm details.ct-sec[data-sec="' + k + '"]'); };
    sec('budget').open = !!(c.monthly_gbp || c.cash_gbp || c.deposit_gbp);
    /* the car picks (fuel, body, models, colours, every spec) are the core of a profile: always open, for staff and customers */
    sec('car').open = true;
    sec('px').open = !!(c.px && c.px.reg);
    sec('more').open = !!(c.desk && Object.keys(c.desk).length);
  }
  /* The swipe card shows a short, clean name: 'BMW 120 1.5 120i MHT M Sport DCT Euro 6 (s/s) 5dr' reads 'BMW 120i M Sport'.
     Engine size, battery size, gearbox, emissions and door count go; the details view keeps the full name. */
  function shortTitle(m) { var s = String(m || '').replace(/^BMW\s+/i, ''), t;
    s = s.replace(/\([^)]*\)/g, ' ').replace(/\bEuro\s*\d\b/gi, ' ').replace(/\b\d+(\.\d+)?\s*kWh\b/gi, ' ').replace(/\b\d\.\d\b/g, ' ')
      .replace(/\b(MHT|GPF|DCT|Auto|Steptronic|Sport Automatic|\d+dr)\b/gi, function (w) { return /^sport automatic$/i.test(w) ? w : ' '; });
    t = s.split(/\s+/).filter(Boolean);
    t = t.filter(function (w, i) { var n = t[i + 1]; return !(i === 0 && n && n.length > w.length && n.indexOf(w) === 0) && w !== t[i - 1]; });
    return t.length ? 'BMW ' + t.join(' ') : String(m || ''); }
  /* short fuel labels for the card chips: 'Petrol (mild hybrid)' reads 'Mild hybrid', 'Plug-in hybrid' and 'PHEV' read 'Plug in hybrid' */
  function chipFuel(f) { var t = String(f || ''); if (/^petrol\s*\(mild hybrid\)$/i.test(t)) return 'Mild hybrid'; if (/^diesel\s*\(mild hybrid\)$/i.test(t)) return 'Diesel mild hybrid';
    if (/^(plug[\s\u2010-\u2015-]*in hybrid|phev)$/i.test(t)) return 'Plug in hybrid'; return t.replace(/\s*[\u2010-\u2015-]+\s*/g, ' '); }
  function cardHtml(x) {
    var c = x.car, f = M.finance(c), isNew = c.kind === 'new';
    var img = isNew ? '<div class="ct-noimg-ph">' + esc(c.model.replace(/^BMW /, '')) + '</div>' : (photos(c).length ? photoHtml(c, 0, true) : noPhoto(c));
    var ns = c.kind === 'new_stock', src = stockLabel(c);
    var tags = isNew ? [c.group] : ns ? [c.colour, chipFuel(c.fuel), c.gearbox, c.offer ? '' : ready(c)] : [c.year, c.mileage, c.colour, chipFuel(c.fuel), c.gearbox]; /* colour and mileage tell same name cars apart */
    var money = isNew ? '<div class="ct-mon">Ordered to your spec, or from new stock. I quote new car figures live.</div>'
      : c.offer && f ? dealHtml(c, f, true)
      : '<div class="ct-price">' + esc(c.price || 'Price on request') + '</div>' + (f ? '<div class="ct-mon">' + esc(f.headline) + '</div><p class="ct-rep"><b>Representative example.</b> ' + esc(f.example) + '</p><p class="ct-replink"><u>Representative example in Info</u>, tap the card</p>' : '<div class="ct-mon">' + esc(noQuoteText(c, x.budgetMaybe)) + '</div>');
    var just = M.justArrived(c) ? '<span class="ct-just">Just arrived</span>' : '';
    var ser = !isNew && photos(c).length && c.series ? '<span class="ct-series" aria-hidden="true">' + esc(String(c.series).replace(/^BMW\s+/i, '')) + '</span>' : ''; /* tall screens: the series name, large and faint, above the car */
    return '<div class="ct-tarea">' + img + ser + gauge(x.score) + just +
      '</div>' + '<div class="ct-stamp ct-stamp-like" aria-hidden="true">SHORTLIST</div><div class="ct-stamp ct-stamp-nope" aria-hidden="true">PASS</div><div class="ct-stamp ct-stamp-super" aria-hidden="true">KEYS PLEASE</div><canvas class="ct-tread" aria-hidden="true"></canvas>' +
      '<div class="ct-meta"><div class="ct-mtop">' + (isNew || ns ? '<span class="ct-plate ct-plate-new">' + (ns ? (c.offer ? esc(c.offer.badge) : 'NEW, IN STOCK') : 'NEW') + '</span>' + (c.offer ? '<span class="ct-deal-tag">' + esc(c.offer.label) + '</span>' : '') : plate(c.reg)) + '<div class="ct-src">' + esc(src) + '</div></div><h3 title="' + esc(c.model) + '">' + esc(shortTitle(c.model)) + '</h3><div class="ct-tags">' + tags.filter(Boolean).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') +
      (isNew ? [] : [c.power, c.body, c.drive === 'FourWheel' || /xDrive/.test(c.model || '') ? 'xDrive' : '']).filter(Boolean).map(function (t) { return '<span class="ct-xtag">' + esc(t) + '</span>'; }).join('') + /* tall screens only */
      x.reasons.filter(function (r) { return r !== 'Just arrived'; }).map(function (r) { return '<span>&#10003; ' + esc(r) + '</span>'; }).join('') +
      (x.notes || []).map(function (n) { return '<span class="ct-note">' + esc(n) + '</span>'; }).join('') + '</div>' + money + '</div>';
  }
  /* 'N new since your last visit': the previous visit is the later of this device's and the profile's record.
     Worked out once per page load, then today's visit is saved for next time. */
  function visitKey() { return 'sdLastVisit' + (S.cust && S.cust.id ? ':' + S.cust.id : ''); }
  function noteVisit() {
    if (S.visitNoted === visitKey()) return; S.visitNoted = visitKey(); S.sinceN = 0;
    var dev = null; try { dev = localStorage.getItem(visitKey()) || localStorage.getItem('sdLastVisit'); } catch (e) {}
    var own = S.session && S.session.role === 'customer';
    return (own ? store.lastVisit() : Promise.resolve(null)).catch(function () { return null; }).then(function (prof) {
      var prev = [dev, prof].filter(Boolean).sort().pop() || null;
      S.sinceN = M.newSince(S.deck.map(function (x) { return x.car; }), prev); sinceLine();
      var now = new Date().toISOString();
      try { localStorage.setItem(visitKey(), now); localStorage.setItem('sdLastVisit', now); } catch (e) {}
      if (own) store.setLastVisit(now);
    });
  }
  function sinceLine() {
    var el = $('#sinceLast'); if (!el) { el = document.createElement('p'); el.id = 'sinceLast'; el.className = 'ct-since'; el.setAttribute('aria-live', 'polite'); $('#deck').parentNode.insertBefore(el, $('#deck')); }
    var n = S.sinceN || 0; el.hidden = !n || $('#deck').hidden; el.textContent = n === 1 ? '1 new car since your last visit' : n + ' new cars since your last visit';
  }
  /* The light list has no seats, drive or equipment. A customer with spec choices (7 seats, for one) is matched on the
     full file, read once and only then; if it cannot be read the light list stands and those cars score as before. */
  function needsFull(c) { c = c || {}; return !!(((c.specs_must || []).length || (c.specs || []).length) && (S.newStock || []).length); }
  function ensureFull() { if (S.fullNs) return S.fullNs;
    S.fullNs = fetch('../lookup/new-stock.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) { var by = {};
      (d.cars || []).forEach(function (x) { by[String(x.order_number)] = x; }); (S.newStock || []).forEach(function (c) { if (by[c.order_number]) M.mergeNewDetail(c, by[c.order_number]); }); })
      .catch(function () { S.fullNs = null; }); return S.fullNs; }
  function showDeck() { if (needsFull(S.cust) && !S.fullDone) { S.fullDone = true; ensureFull().then(function () { S.deck = []; if (!$('#deck').hidden) { buildDeck(); drawDeck(); } }); }
    if (!S.deck.length) buildDeck(); drawDeck(); noteVisit(); if (S.session && S.session.role === 'customer') setTimeout(maybeTutorial, 450); }
  function drawDeck() {
    var deck = $('#deck'), fly = $$('.ct-card', deck).filter(function (el) { return el._flung && !el._done; }); deck.innerHTML = '';
    var top = S.deck.filter(function (x) { return !(S.flying || {})[x.car.reg]; }).slice(0, 3);
    /* warm the next few photos so a fast swipe never shows a blank card */
    S.deck.slice(1, 4).forEach(function (x) { var u = x.car && (x.car.image || (x.car.images || [])[0]); if (u && !(S.pre = S.pre || {})[u]) { S.pre[u] = new Image(); S.pre[u].decoding = 'async'; S.pre[u].src = u; } });
    var canUndo = !!(S.undo && S.undo.length); paintFree();
    $('#deckEmpty').hidden = !!top.length; $('#deckActions').hidden = !top.length && !canUndo; deck.hidden = !top.length;
    $('#btnUndo').disabled = !canUndo; ['#btnPass', '#btnInfo', '#btnSuper', '#btnLike'].forEach(function (s) { $(s).disabled = !top.length; });
    if (!top.length) paintEmpty();
    var rb = $('#relaxBar'); rb.hidden = !S.relax; if (S.relax) $('#relaxText').textContent = 'Showing a wider search: ' + S.relaxLabel + '.';
    if (window.ctNoStock) window.ctNoStock.paint(!top.length);
    var left = $('#deckLeft'); if (!left) { left = document.createElement('p'); left.id = 'deckLeft'; left.className = 'ct-sub ct-left'; left.setAttribute('aria-live', 'polite'); $('#deckActions').parentNode.insertBefore(left, $('#deckActions').nextSibling); }
    sinceLine();
    left.hidden = !top.length; left.textContent = S.deck.length === 1 ? 'Last car in your deck' : S.deck.length + ' cars left to see';
    top.slice().reverse().forEach(function (x, i, arr) {
      var el = document.createElement('div'); el.className = 'ct-card'; el.innerHTML = cardHtml(x); el.dataset.reg = x.car.reg;
      var depth = arr.length - 1 - i; el.style.transform = 'translateY(' + depth * 10 + 'px) scale(' + (1 - depth * 0.04) + ')'; el.style.zIndex = 10 - depth;
      if (depth === 0) drag(el, x); deck.appendChild(el);
    });
    fly.forEach(function (el) { deck.appendChild(el); });   /* a card mid swipe finishes its flight above the new top card */
    if (window.sdFit) window.sdFit();   /* card-premium.js: the deck and buttons fill the space down to the nav */
    if (fly.length) deck.hidden = false;
    settlePhotos(deck);
  }
  function drag(el, x) {
    var sx = 0, sy = 0, dx = 0, dy = 0, t0 = 0, down = false, lastX = 0, lastT = 0, vx = 0;
    var like = $('.ct-stamp-like', el), nope = $('.ct-stamp-nope', el), sup = $('.ct-stamp-super', el), tread = treadTrail(el);
    function set() { el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + dx * 0.06 + 'deg)'; like.style.opacity = Math.max(0, Math.min(1, dx / 100)); nope.style.opacity = Math.max(0, Math.min(1, -dx / 100));
      sup.style.opacity = Math.max(0, Math.min(1, (-dy / 0.4 - Math.abs(dx)) / 160)); tread.draw(dx, dy); el.classList.toggle('is-go', dx > 40); el.classList.toggle('is-stop', dx < -40); }
    /* the whole card drags, including the text: no native text drag or selection gets in the way */
    el.addEventListener('dragstart', function (e) { e.preventDefault(); });
    el.addEventListener('pointerdown', function (e) { if (e.button > 0) return; down = true; dx = dy = 0; sx = e.clientX; sy = e.clientY; t0 = lastT = performance.now(); lastX = e.clientX; el.style.transition = 'none'; try { el.setPointerCapture(e.pointerId); } catch (er) {} el.style.cursor = 'grabbing'; if (e.pointerType === 'mouse') e.preventDefault(); });
    el.addEventListener('pointermove', function (e) { if (!down) return; dx = e.clientX - sx; dy = (e.clientY - sy) * 0.4; var now = performance.now(); vx = (e.clientX - lastX) / Math.max(1, now - lastT); lastX = e.clientX; lastT = now; set(); });
    function up() { if (!down) return; down = false; el.style.cursor = '';
      /* a short tap with little movement anywhere on the photo or the info opens the details; anything more is a drag */
      if (Math.abs(dx) < 10 && Math.abs(dy) < 4 && performance.now() - t0 < 500) { dx = dy = 0; set(); if (!shielded()) openSheet(x); return; }
      if (-dy / 0.4 > 150 && Math.abs(dx) < 90) { fling(el, x, 2, 0); return; }
      if (dx > 110 || (vx > 0.6 && dx > 45)) fling(el, x, 1, vx); else if (dx < -110 || (vx < -0.6 && dx < -45)) fling(el, x, -1, vx);
      else { el.style.transition = 'transform .45s cubic-bezier(.2,1.5,.4,1)'; dx = dy = 0; set(); like.style.opacity = nope.style.opacity = sup.style.opacity = 0; tread.clear(); el.classList.remove('is-go', 'is-stop'); } }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el._fling = function (dir) { fling(el, x, dir, 0); };
  }
  /* Short phones: the buttons float over the foot of the card. A sideways drag that starts on one of them swipes the card,
     so the buttons never take away part of the card's swipe area. A tap still presses the button. */
  function floatDrag() {
    var acts = $('#deckActions'), st = null;
    acts.addEventListener('pointerdown', function (e) {
      st = null; if (e.button > 0 || !e.target.closest('.ct-act') || getComputedStyle(acts).position !== 'fixed') return;
      st = { id: e.pointerId, x: e.clientX, y: e.clientY, type: e.pointerType };
    });
    acts.addEventListener('pointermove', function (e) {
      if (!st || e.pointerId !== st.id) return;
      var dx = e.clientX - st.x, dy = e.clientY - st.y; if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy)) return;
      var s = st, card = topCard(); st = null; if (!card || openOverlays().length) return;
      var o = { bubbles: true, cancelable: true, pointerId: s.id, pointerType: s.type, isPrimary: true, button: 0, buttons: 1 };
      card.dispatchEvent(new PointerEvent('pointerdown', Object.assign({ clientX: s.x, clientY: s.y }, o)));
      try { card.setPointerCapture(s.id); } catch (er) {}
      card.dispatchEvent(new PointerEvent('pointermove', Object.assign({ clientX: e.clientX, clientY: e.clientY }, o)));
    });
    ['pointerup', 'pointercancel'].forEach(function (t) { acts.addEventListener(t, function () { st = null; }); });
  }
  function fling(el, x, dir, v) {
    if (el._flung || !el.isConnected || x._decided) return; el._flung = true; (S.flying = S.flying || {})[x.car.reg] = 1;
    var w = window.innerWidth, rm = reduced(); el.style.transition = rm ? 'opacity .2s' : 'transform .38s cubic-bezier(.3,.7,.4,1)';
    if (rm) el.style.opacity = 0;
    else if (dir === 2) el.style.transform = 'translate(0,-' + (window.innerHeight + 200) + 'px) scale(.9)';
    else el.style.transform = 'translate(' + dir * (w + 200) + 'px,-40px) rotate(' + dir * (30 + Math.min(20, Math.abs(v) * 10)) + 'deg)';
    $(dir === 2 ? '.ct-stamp-super' : dir > 0 ? '.ct-stamp-like' : '.ct-stamp-nope', el).style.opacity = 1;
    platform.haptic(dir === 2 ? [20, 30, 20, 30, 40] : dir > 0 ? [10, 30, 16] : 10);
    setTimeout(function () { el._done = true; delete S.flying[x.car.reg]; decide(x, dir > 0, dir === 2); }, rm ? 200 : 300);
  }
  /* The deck always advances first; saving happens after and a failed save only shows a small note. */
  function saveSwipe(reg, liked, extra) {
    var cid = S.cust && S.cust.id;
    (S.saving = S.saving || {})[reg] = Promise.resolve().then(function () { if (!cid) throw new Error('no customer'); return store.setSwipe(cid, reg, liked, extra); })
      .catch(function (err) { console.warn('Dan Sells Finder swipe save', err); toast('That swipe did not save. Carry on swiping.'); });
  }
  /* Undo: put the last swiped card (up to UNDO_MAX back) on top again, and remove its swipe, like and shortlist */
  var UNDO_MAX = 5;
  function undoSwipe() {
    var rec = (S.undo || []).pop(); if (!rec) return; var x = rec.x, reg = x.car.reg, cid = S.cust && S.cust.id;
    if (rec.prev) S.swipes[reg] = rec.prev; else delete S.swipes[reg];
    x._decided = false; S.deck = S.deck.filter(function (y) { return y.car.reg !== reg; }); S.deck.unshift(x);
    closeOverlay($('#matchModal'));
    try { drawDeck(); } catch (e) { console.warn('Dan Sells Finder deck', e); }
    badge(); toast('Undone: ' + x.car.model + ' is back');
    var saved = (S.saving && S.saving[reg]) || Promise.resolve();
    saved.then(function () { if (!cid) throw new Error('no customer'); return store.unswipe(cid, reg, rec.prev || null); })
      .catch(function (err) { console.warn('Dan Sells Finder undo save', err); toast('That undo did not save. Swipe the car again.'); });
    track('swipe_undo', { kind: x.car.kind });
  }
  function decide(x, liked, superLike) {
    if (x._decided) return; x._decided = true;
    var i = S.deck.indexOf(x); if (i !== -1) S.deck.splice(i, 1); else S.deck = S.deck.filter(function (y) { return y.car.reg !== x.car.reg; });
    var prev = S.swipes[x.car.reg];
    S.swipes[x.car.reg] = { liked: liked, at: Date.now(), shortlisted: !!superLike };
    (S.undo = S.undo || []).push({ x: x, prev: prev }); if (S.undo.length > UNDO_MAX) S.undo.shift();
    try { drawDeck(); } catch (e) { console.warn('Dan Sells Finder deck', e); }
    saveSwipe(x.car.reg, liked, superLike ? { shortlisted: true } : null);
    track(superLike ? 'super_like' : liked ? 'swipe_right' : 'swipe_left', { reg: brandNew(x.car) ? '' : x.car.reg, kind: x.car.kind, score: x.score });
    if (superLike) { badge(); matchMoment(x); freeCheck(); return; }
    badge();
    if (liked) { if (x.score > 90) matchMoment(x);
      else if (isGuest() && !gContact() && !S.askedLike && !freeOn()) { S.askedLike = true; askContact({ why: 'like', car: x.car }); }   /* a guest is asked once per visit, on their first like */
      else toast(isGuest() && !gContact() ? 'Liked. Saved on this phone' : 'Added to your shortlist'); } /* right swipe always shortlists; only over 90% gets the match pop up, shortlist first, test drive below */
    freeCheck();
  }
  /* Book a test drive: hands off to Dan's approval only booking link, or WhatsApp while there is none. Never on the swipe screen. */
  function tdGone(c) { var st = String(c.status || c.availability || '').toLowerCase(); return !!(c.sold || c.reserved || /sold|reserv/.test(st)); }
  function tdText(c) { return [c.year, c.model, c.reg && c.kind !== 'new' ? 'reg ' + c.reg : '', c.price].filter(Boolean).join(', '); }
  function tdHref(c) { var u = String(CFG.TEST_DRIVE_BOOKING_URL || '').trim(), car = tdText(c);
    if (!u) return 'https://wa.me/' + String(CFG.DAN_WA || waNum()).replace(/\D/g, '') + '?text=' + encodeURIComponent(hiWho() + ', I would like to arrange a test drive of the ' + car + '. When suits?');
    var k = CFG.TEST_DRIVE_NOTES_PARAM, cu = S.cust || {}, q = [];
    if (S.session && S.session.role === 'customer') { if (cu.name) q.push('name=' + encodeURIComponent(cu.name)); if (cu.email) q.push('email=' + encodeURIComponent(cu.email)); }
    if (k) q.push(encodeURIComponent(k) + '=' + encodeURIComponent('Test drive: ' + car + '\nBooked via Dan Sells Finder'));
    return q.length ? u + (u.indexOf('?') < 0 ? '?' : '&') + q.join('&') : u; }
  function tdButton(a, c) { if (tdGone(c)) { a.textContent = 'Reserved, see similar'; a.removeAttribute('href'); a.removeAttribute('target'); a.setAttribute('data-close', ''); a.setAttribute('data-td-similar', '1'); return; }
    a.removeAttribute('data-close'); a.removeAttribute('data-td-similar'); a.setAttribute('target', '_blank'); a.textContent = 'Book a test drive'; a.href = tdHref(c);
    a.onclick = function () { track('test_drive_click', { kind: c.kind, via: CFG.TEST_DRIVE_BOOKING_URL ? 'link' : 'whatsapp' }); }; }
  function tdHtml(c) { return tdGone(c) ? '<div class="ct-row"><button class="ct-btn ct-btn-big ct-td" type="button" data-td-similar="1">Reserved, see similar</button></div>'
    : '<div class="ct-row"><a class="ct-btn ct-btn-big ct-td" target="_blank" rel="noopener" href="' + esc(tdHref(c)) + '">Book a test drive</a></div>'; }
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-td-similar]'); if (!t) return; e.preventDefault(); var sh = $('#sheet'); if (sh) sh.hidden = true; var m = $('#matchModal'); if (m) m.hidden = true; });
  function matchMoment(x) {
    var c = x.car, m = $('#matchModal'); var mm = $('#mmCar'); S.matchCar = c;
    if (c.image) { mm.src = c.image; mm.hidden = false; } else mm.hidden = true;
    $('#mmText').textContent = S.session.role !== 'customer' ? (S.cust.name || 'Your customer') + ' and the ' + c.model + ' look made for each other. Added to their shortlist.' : 'You and the ' + c.model + ' look made for each other. Added to your shortlist.';
    tdButton($('#mmTd'), c); var a = $('#mmWa'); a.href = c.kind === 'new' ? askModelWa(c) : carWa(c); a.textContent = 'Message ' + whoObj() + ' on WhatsApp';
    var g = isGuest() && !gContact() && !freeOn(); $('#mmSave').hidden = !g; $('#mmShort').hidden = g; if (g) S.askedLike = true;
    m.hidden = false; try { (g ? $('#mmSave') : $('[data-close]', m)).focus({ preventScroll: true }); } catch (e) {} confetti($('#confetti')); platform.haptic([20, 40, 20, 40, 60]); track('match', { kind: c.kind, score: x.score });
  }
  function confetti(cv) { if (reduced()) return;
    var ctx = cv.getContext('2d'), W = cv.width = innerWidth * devicePixelRatio, H = cv.height = innerHeight * devicePixelRatio;
    var cols = ['#ff4f7b', '#1c69d4', '#ffffff', '#ffd166', '#3ce07f'], P = [];
    for (var i = 0; i < 160; i++) P.push({ x: W / 2, y: H * 0.42, vx: (Math.random() - 0.5) * 22 * devicePixelRatio, vy: (-Math.random() * 18 - 6) * devicePixelRatio, r: (4 + Math.random() * 6) * devicePixelRatio, c: cols[i % 5], a: Math.random() * 6, s: Math.random() * 0.3 - 0.15 });
    var t = 0; (function f() { ctx.clearRect(0, 0, W, H); P.forEach(function (p) { p.vy += 0.5 * devicePixelRatio; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.s;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); });
      if (++t < 150 && !$('#matchModal').hidden) requestAnimationFrame(f); else ctx.clearRect(0, 0, W, H); })();
  }
  function openSheet(x, from) {
    S.sheetAt = Date.now(); S.sheetFrom = from || 'deck';
    /* Back closes the sheet: one history entry while it is open (same address, so no screen change) */
    if ($('#sheet').hidden && !S.sheetHist) { try { history.pushState({ ctSheet: 1 }, '', location.href); S.sheetHist = true; } catch (e) {} }
    var c = x.car, f = M.finance(c), isNew = c.kind === 'new';
    if (c.kind === 'new_stock' && !c.detail && !c._detailAsked) { c._detailAsked = true; S.sheetCar = c;
      fetch('../lookup/order/' + encodeURIComponent(c.order_number) + '.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { if (!d) return; M.mergeNewDetail(c, d); if (S.sheetCar === c && !$('#sheet').hidden) openSheet(x); }).catch(function () {}); }
    S.sheetCar = c;
    var imgs = photos(c);
    var ns = c.kind === 'new_stock';
    var specs = isNew ? [['Range', c.group]] : ns ? [['Version', c.description], ['Colour', c.colour], ['Fuel', c.fuel], ['Gearbox', c.gearbox], ['Drive', c.drive], ['Seats', c.seats], ['Upholstery', c.upholstery], ['Wheels', c.wheels], ['Order number', c.order_number], ['Ready', ready(c).replace(/^Ready /, '')]] : [['Arrived', M.arrivedText(c)], ['Year', c.year], ['Mileage', c.mileage], ['Fuel', c.fuel], ['Gearbox', c.gearbox], ['Body', c.body], ['Colour', c.colour], ['Power', c.power], ['Seats', c.seats], ['Drive', c.drive], ['Reg', c.reg]];
    $('#sheetBody').innerHTML = (imgs.length ? '<div class="ct-gal">' + imgs.slice(0, 10).map(function (u, k) { return photoHtml({ images: imgs, model: c.model }, k, false); }).join('') + '</div>' : '') +
      '<h2>' + esc(c.model) + '</h2><p class="ct-sub">' + (M.justArrived(c) ? '<span class="ct-just ct-just-inline">Just arrived</span> ' : '') + esc(isNew ? 'Brand new BMW, ordered to your spec' : c.offer ? 'Brand new, unregistered, in stock. ' + c.offer.label : stockLabel(c)) + '</p>' +
      '<div class="ct-specs">' + specs.filter(function (s) { return s[1]; }).map(function (s) { return '<div><span>' + s[0] + '</span>' + esc(s[1]) + '</div>'; }).join('') + '</div>' +
      descHtml(c) +
      (isNew ? '<p>New car figures change with allocation, so I quote them live.</p>' : c.offer && f ? dealHtml(c, f, false) : '<div class="ct-price">' + esc(c.price || 'Price on request') + '</div>' + finHtml(f, c)) +
      tdHtml(c) + (isNew ? buyOrAsk(c) : '<div class="ct-row"><a class="ct-btn ct-wa" target="_blank" rel="noopener" href="' + esc(carWa(c)) + '">WhatsApp ' + esc(whoObj()) + '</a></div>');
    $('#sheet').hidden = false;
  }
  /* About this car: the listing's own words, minus the dealer boilerplate shared by every car and anything naming the
     dealer group (std-brand.js), with dashes read as spaces to match the site */
  function descHtml(c) { var d = c && c.listing_id != null && (window.ctDesc || {})[String(c.listing_id)], t = d && d.text; if (!t || typeof t !== 'string') return '';
    var paras = window.ctBrand ? window.ctBrand.cleanDesc(t) : [];
    var ps = paras.map(function (p) { return p.replace(/\s*[\u2010-\u2015-]+\s*/g, ' ').replace(/\s+/g, ' ').trim(); })
      .filter(function (p) { return p && !/^Buy with confidence/i.test(p) && !/^Welcome to BMW/i.test(p) && !/^We assist you with everything/i.test(p); }); if (!ps.length) return '';
    return '<div class="ct-desc"><h4>About this car</h4>' + ps.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>'; }
  function photos(c) { var l = (c.images && c.images.length ? c.images : []).slice(0, 10); if (c.image && l.indexOf(c.image) === -1 && !l.length) l = [c.image]; return l; }
  function noPhoto(c) { return '<div class="ct-noimg-ph">' + esc(String(c.model || '').replace(/^BMW /, '')) + '<small>Photos coming soon</small></div>'; }
  /* Every photo starts with a spinner. load clears it, error shows the model name. Each load is checked against the
     photo the card wants now, so a slow photo from an earlier card or filter can never blank the current one. */
  function photoHtml(c, i, dots) { var l = photos(c); if (!l.length) return '';
    var u = esc(l[i || 0]); return '<div class="ct-ph is-loading" data-i="' + (i || 0) + '" data-model="' + esc(String(c.model || '').replace(/^BMW /, '')) + '"><div class="ct-ph-bg" style="background-image:url(\'' + u + '\')"></div><span class="ct-spin" aria-hidden="true"></span><img class="ct-ph-img" src="' + u + '" data-want="' + u + '" alt="' + esc(c.model) + '" draggable="false"' + (dots ? '' : ' loading="lazy"') + '>' +
      (dots && l.length > 1 ? '<div class="ct-dots">' + l.map(function (_, k) { return '<i' + (k === (i || 0) ? ' class="on"' : '') + '></i>'; }).join('') + '</div>' : '') + '</div>'; }
  function stepPhoto(el, c, dir) { var ph = $('.ct-ph', el), l = photos(c); if (!ph || l.length < 2) return false; var i = (+ph.getAttribute('data-i') + dir + l.length) % l.length;
    ph.setAttribute('data-i', i); var u = l[i], im = $('.ct-ph-img', ph); ph.classList.remove('is-broken'); ph.classList.add('is-loading'); im.setAttribute('data-want', u); im.src = u; settlePhotos(ph); $('.ct-ph-bg', ph).style.backgroundImage = "url('" + u.replace(/'/g, '%27') + "')";
    $$('.ct-dots i', ph).forEach(function (d, k) { d.className = k === i ? 'on' : ''; }); platform.haptic(6); return true; }
  /* rev counter: 0 to 100 over 240 degrees, red line from 85 */
  function gauge(sc) { var a0 = -210, sweep = 240, r = 26, cx = 32, cy = 32;
    function pt(v, rr) { var a = (a0 + sweep * v / 100) * Math.PI / 180; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; }
    function arc(v1, v2, rr) { var p1 = pt(v1, rr), p2 = pt(v2, rr), big = (v2 - v1) * sweep / 100 > 180 ? 1 : 0; return 'M' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + 'A' + rr + ' ' + rr + ' 0 ' + big + ' 1 ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1); }
    var ticks = ''; for (var t = 0; t <= 100; t += 10) { var q1 = pt(t, 22), q2 = pt(t, t % 50 ? 19.5 : 17.5); ticks += '<line x1="' + q1[0].toFixed(1) + '" y1="' + q1[1].toFixed(1) + '" x2="' + q2[0].toFixed(1) + '" y2="' + q2[1].toFixed(1) + '"/>'; }
    var n = pt(sc, 20);
    return '<div class="ct-gauge" role="img" aria-label="' + sc + ' percent match"><svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">' +
      '<path d="' + arc(0, 100, r) + '" class="g-bg"/><path d="' + arc(85, 100, r) + '" class="g-red"/><path d="' + arc(0, Math.max(1, sc), r) + '" class="g-val"/>' +
      '<g class="g-tick">' + ticks + '</g><line class="g-needle" x1="32" y1="32" x2="' + n[0].toFixed(1) + '" y2="' + n[1].toFixed(1) + '"/><circle cx="32" cy="32" r="3" class="g-hub"/></svg>' +
      '<span class="g-num">' + sc + '<small>%</small></span><span class="g-lab">match</span></div>'; }
  function plate(reg) { return '<span class="ct-plate" aria-label="Registration ' + esc(reg) + '">' + esc(String(reg).replace(/^([A-Z]{2}\d{2})([A-Z]{3})$/, '$1 $2')) + '</span>'; }
  /* A retailer deal (M.applyOffers): price, the monthly in big type, deposit and saving, the full figures and the legal line */
  function dealHtml(c, f, card) { var o = c.offer, g0 = function (n) { return '\u00a3' + Number(n).toLocaleString('en-GB', { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 }); };
    var dep = o.deposit ? g0(o.deposit) + ' deposit' + (!card && o.deposit_contribution > 0 ? ' (' + g0(o.customer_deposit) + ' + ' + g0(o.deposit_contribution) + ' ' + (o.deposit_contribution_label || 'contribution') + ')' : '') : '';
    var bits = card ? [dep, o.saving ? 'Save ' + g0(o.saving) : '']
      : [dep, o.saving ? 'Save ' + g0(o.saving) : '', o.retailer_contribution > 0 ? 'Includes ' + g0(o.retailer_contribution) + ' retailer contribution' : '', o.term_months ? o.term_months + ' months, ' + o.product : o.product];
    bits = bits.filter(Boolean);
    return '<div class="ct-deal' + (card ? '' : ' ct-deal-sheet') + '"><div class="ct-deal-row"><div class="ct-price">' + esc(c.price || 'Price on request') + '</div>' +
      '<div class="ct-mon ct-deal-mon">' + esc(f.monthly) + '/month</div></div>' + (!card && o.recommended_otr ? '<p class="ct-legal">BMW recommended on the road price ' + esc(g0(o.recommended_otr)) + '</p>' : '') +
      '<div class="ct-deal-bits">' + bits.map(function (b) { return '<span>' + esc(b) + '</span>'; }).join('') + (card ? '<em class="ct-legal">' + esc(o.legal) + '</em>' : '') + '</div>' +
      (card ? '' : '<p class="ct-legal">' + esc(o.legal) + '</p>') + '<p class="ct-rep"><b>Representative example.</b> ' + esc(f.example) + '</p>' + (card ? '<p class="ct-replink"><u>Representative example in Info</u>, tap the card</p>' : '') +
      (!card && o.quote_url ? '<p class="ct-legal"><a target="_blank" rel="noopener" href="' + esc(o.quote_url) + '">See the full BMW Financial Services quote</a></p>' : '') + '</div>'; }
  function finHtml(f, c) { return f ? '<div class="ct-repx"><b>' + esc(f.headline) + '</b><br><b>Representative example.</b> ' + esc(f.example) + '</div>' : '<p class="ct-mon">' + esc(noQuoteText(c)) + '</p>'; }
  /* no lender quote: a rough estimate (never shown, match-core.js estimateMonthly) says whether a monthly budget may stretch to it */
  function noQuoteText(c, maybe) { if (maybe == null) maybe = !!(c && S.cust && M.budgetMaybe && M.budgetMaybe(c, S.cust));
    return maybe ? 'This may be in budget, ask ' + whoObj() + ' for figures' : 'Monthly: ask for a quote'; }
  function reduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  /* tyre tread marks behind the card while it is dragged */
  function treadTrail(el) { var cv = $('.ct-tread', el), ctx = cv && cv.getContext('2d'), pts = [];
    function size() { var r = el.getBoundingClientRect(); cv.width = r.width * 2; cv.height = r.height * 2; }
    return { draw: function (dx, dy) { if (!ctx || reduced()) return; if (!pts.length) size(); pts.push([dx, dy]); if (pts.length > 40) pts.shift();
        ctx.clearRect(0, 0, cv.width, cv.height); var col = dx > 0 ? '60,207,122' : '229,72,77';
        for (var i = 1; i < pts.length; i++) { var a = i / pts.length; ctx.strokeStyle = 'rgba(' + col + ',' + (a * 0.55) + ')'; ctx.lineWidth = 14; ctx.setLineDash([6, 5]);
          [cv.width * 0.3, cv.width * 0.7].forEach(function (x0) { ctx.beginPath(); ctx.moveTo(x0 - pts[i - 1][0] * 2, cv.height * 0.92 - pts[i - 1][1] * 2); ctx.lineTo(x0 - pts[i][0] * 2, cv.height * 0.92 - pts[i][1] * 2); ctx.stroke(); }); } },
      clear: function () { pts = []; if (ctx) ctx.clearRect(0, 0, cv.width, cv.height); } }; }
  function photoState(img, ok) { var ph = img.closest('.ct-ph'); if (!ph) return;
    var want = img.getAttribute('data-want'); if (want && img.getAttribute('src') !== want) return; /* stale load */
    ph.classList.remove('is-loading'); ph.classList.toggle('is-broken', !ok);
    if (ok && img.naturalWidth) { var r = img.naturalWidth / img.naturalHeight; ph.classList.toggle('is-odd', r < 1.3 || r > 2.4); ph.style.setProperty('--ph-r', (1 / r).toFixed(4)); } /* portrait, square or panorama photos are shown whole */
    if (!ok && !$('.ct-ph-fail', ph)) { var f = document.createElement('div'); f.className = 'ct-ph-fail'; f.textContent = ph.getAttribute('data-model') || 'Photo unavailable'; ph.appendChild(f); }
    if (ok) { var x = $('.ct-ph-fail', ph); if (x) x.remove(); } }
  document.addEventListener('load', function (e) { if (e.target.classList && e.target.classList.contains('ct-ph-img')) photoState(e.target, e.target.naturalWidth > 0); }, true);
  document.addEventListener('error', function (e) { if (e.target.classList && e.target.classList.contains('ct-ph-img')) photoState(e.target, false); }, true);
  /* photos already in the cache can finish before the listener sees them */
  function settlePhotos(root) { $$('.ct-ph-img', root).forEach(function (im) { if (im.complete) photoState(im, im.naturalWidth > 0); }); }
  /* In the open details, a clearly sideways drag still says no or yes and moves on to the next car.
     Up and down stays a normal scroll (touch-action: pan-y), and the photo strip keeps its own sideways scroll. */
  function sheetSwipe() { var p = $('#sheet .ct-sheet-in'), sx = 0, sy = 0, dx = 0, on = false, horiz = null, id = null;
    p.addEventListener('pointerdown', function (e) { if (e.button > 0 || S.sheetFrom === 'matches' || e.target.closest('.ct-gal,a,button,input,textarea,select')) return; on = true; horiz = null; dx = 0; sx = e.clientX; sy = e.clientY; id = e.pointerId; });
    p.addEventListener('pointermove', function (e) { if (!on || e.pointerId !== id) return; var mx = e.clientX - sx, my = e.clientY - sy;
      if (horiz === null && (Math.abs(mx) > 12 || Math.abs(my) > 12)) { horiz = Math.abs(mx) > Math.abs(my) * 1.6; if (horiz) { try { p.setPointerCapture(id); } catch (er) {} p.style.transition = 'none'; } else on = false; }
      if (horiz) { dx = mx; p.style.transform = 'translateX(' + dx + 'px) rotate(' + dx * 0.02 + 'deg)'; p.classList.toggle('is-go', dx > 50); p.classList.toggle('is-stop', dx < -50); e.preventDefault(); } });
    function end() { if (!on) return; on = false; if (!horiz) return; p.style.transition = 'transform .3s ease'; p.classList.remove('is-go', 'is-stop');
      if (Math.abs(dx) > 90) { var dir = dx > 0 ? 1 : -1; p.style.transform = 'translateX(' + dir * 120 + '%)';
        setTimeout(function () { $('#sheet').hidden = true; p.style.transition = 'none'; p.style.transform = ''; var reg = S.sheetCar && S.sheetCar.reg, t = topCard();
          if (t && t.dataset.reg === reg && t._fling) t._fling(dir); else { var x = S.deck.find(function (y) { return y.car.reg === reg; }); if (x) decide(x, dir > 0, false); }
          track('sheet_swipe', { dir: dir }); }, 220); }
      else p.style.transform = ''; }
    p.addEventListener('pointerup', end); p.addEventListener('pointercancel', function () { if (on && horiz) end(); on = false; }); }
  /* first visit tutorial over a demo card: like, pass, tap for details, swipe in details. Once per device, replay from How it works. */
  var TUT = 'sd_discover_tutorial_v1';
  function initTutorial() { var link = document.createElement('button'); link.type = 'button'; link.className = 'ct-howto'; link.id = 'howTo'; link.textContent = 'How it works';
    link.addEventListener('click', function () { showTutorial(true); }); var acts = $('#deckActions'); acts.parentNode.insertBefore(link, acts.nextSibling); }
  function maybeTutorial() { var seen = null; try { seen = localStorage.getItem(TUT); } catch (e) {} if (!seen && !$('#deck').hidden) showTutorial(false); }
  function showTutorial(replay) { if ($('#tut')) return; var rm = reduced(), o = document.createElement('div'); o.className = 'ct-tut' + (rm ? ' is-static' : ''); o.id = 'tut';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'How Dan Sells Finder works');
    var STEPS = [['like', 'Swipe right to add a car to your shortlist'], ['pass', 'Swipe left to pass'], ['tap', 'Tap the card for all the details'], ['info', 'Still swipe in the details to decide']];
    var demo = '<div class="tut-card"><div class="tut-ph"><span>BMW X3</span></div><div class="tut-meta"><b>BMW X3 xDrive20d</b><i></i><i class="s"></i></div><em class="tut-st tut-yes">SHORTLIST</em><em class="tut-st tut-no">PASS</em></div>' +
      '<div class="tut-sheet"><div class="tut-ph"></div><b>Full details</b><i></i><i></i><i class="s"></i></div><div class="tut-hand" aria-hidden="true"><svg viewBox="0 0 48 48" width="54" height="54"><path d="M19 6a3 3 0 0 1 6 0v15l2-1a3 3 0 0 1 4 1l1 1a3 3 0 0 1 4 1l1 1a3 3 0 0 1 4 2v8c0 7-5 12-12 12h-2c-4 0-7-2-9-5l-7-10a3 3 0 0 1 5-3l3 3z" fill="#f4f1ea" stroke="#0a0c0f" stroke-width="1.6"/></svg></div>';
    o.innerHTML = '<div class="ct-tut-in"><button class="ct-tut-skip" type="button">Skip</button>' +
      (rm ? '<h2>How it works</h2><ol class="tut-list">' + STEPS.map(function (s) { return '<li class="tut-' + s[0] + '"><span class="tut-ico"></span>' + esc(s[1]) + '</li>'; }).join('') + '</ol>'
          : '<div class="tut-stage" data-step="0">' + demo + '</div><p class="tut-cap" aria-live="polite">' + esc(STEPS[0][1]) + '</p><div class="tut-dots">' + STEPS.map(function () { return '<i></i>'; }).join('') + '</div>') +
      '<button class="ct-btn tut-go" type="button">Got it</button></div>';
    document.body.appendChild(o); var timers = [];
    function close() { timers.forEach(clearTimeout); try { localStorage.setItem(TUT, String(Date.now())); } catch (e) {} o.remove(); track('tutorial_' + (done ? 'done' : 'skipped'), { replay: !!replay }); }
    var done = false; $('.ct-tut-skip', o).addEventListener('click', close); $('.tut-go', o).addEventListener('click', function () { done = true; close(); });
    o.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    if (!rm) { var st = $('.tut-stage', o), cap = $('.tut-cap', o), dots = $$('.tut-dots i', o);
      STEPS.forEach(function (s, k) { timers.push(setTimeout(function () { st.setAttribute('data-step', k); st.className = 'tut-stage s-' + s[0]; void st.offsetWidth; cap.textContent = s[1]; dots.forEach(function (d, j) { d.className = j === k ? 'on' : ''; }); }, k * 2600)); });
      timers.push(setTimeout(function () { done = true; $('.tut-go', o).focus(); }, STEPS.length * 2600)); }
    try { $('.tut-go', o).focus({ preventScroll: true }); } catch (e) {} track('tutorial_shown', { replay: !!replay, reduced: rm }); }
  /* the card the customer can see on top: never one that is already flying away */
  function topCard() { var l = $$('#deck .ct-card').filter(function (el) { return !el._flung; }); return l[l.length - 1] || null; }
  var OVERLAYS = ['#sheet', '#matchModal', '#buyModal', '#iosGuide', '#revvyPrompt'];
  /* the first-visit tutorial counts too: while it is up, arrow keys and buttons must not swipe the cards hidden behind it */
  function openOverlays() { return OVERLAYS.map(function (s) { return $(s); }).concat([$('.ct-tut')]).filter(function (el) { return el && !el.hidden; }); }
  function closeOverlay(el) { if (!el) return; if (el.classList.contains('ct-tut')) { var sk = $('.ct-tut-skip', el); if (sk) sk.click(); else el.remove(); return; } el.hidden = true; if (el.id === 'matchModal') { var c = $('#confetti'); try { c.getContext('2d').clearRect(0, 0, c.width, c.height); } catch (e) {} } }
  function initDeck() {
    $('#deckWiden').addEventListener('click', function (e) { var b = e.target.closest('[data-widen]'); if (!b) return; var o = $('#deckWiden')._opts[+b.getAttribute('data-widen')];
      if (!o) return; S.relax = o.relax; S.relaxLabel = o.label.replace(/ to see$/, '').toLowerCase(); S.deck = []; showDeck(); });
    $('#relaxReset').addEventListener('click', function () { S.relax = null; S.deck = []; showDeck(); });
    $('#notifyBtn').addEventListener('click', notifyMe);
    $('#btnLike').addEventListener('click', function () { if (shielded()) return; var t = topCard(); if (t && t._fling) t._fling(1); });
    $('#btnPass').addEventListener('click', function () { if (shielded()) return; var t = topCard(); if (t && t._fling) t._fling(-1); });
    $('#btnSuper').addEventListener('click', function () { var t = topCard(); if (t && t._fling) t._fling(2); });
    $('#btnInfo').addEventListener('click', function () { if (shielded()) return; var t = topCard(), x = t && S.deck.find(function (y) { return y.car.reg === t.dataset.reg; }); if (x) openSheet(x); });
    $('#btnUndo').addEventListener('click', undoSwipe);
    /* While any pop up or sheet is open the deck takes no input at all, and Escape closes the top one. */
    document.addEventListener('keydown', function (e) { var open = openOverlays();
      if (open.length) { if (e.key === 'Escape') { e.preventDefault(); closeOverlay(open[open.length - 1]); } else if (/^Arrow/.test(e.key) && !/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) e.preventDefault(); return; }
      if ($('[data-screen=discover]').hidden || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return;
      if (e.repeat) { if (/^Arrow/.test(e.key)) e.preventDefault(); return; } /* holding a key never swipes cards unseen */
      if (e.key === 'ArrowDown' || ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z'))) { e.preventDefault(); $('#btnUndo').click(); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); $('#btnLike').click(); } if (e.key === 'ArrowLeft') { e.preventDefault(); $('#btnPass').click(); } if (e.key === 'ArrowUp') { e.preventDefault(); $('#btnSuper').click(); } });
    ['#btnLike', '#btnPass', '#btnSuper', '#btnUndo'].forEach(function (s) { $(s).addEventListener('click', function (e) { if (openOverlays().length) e.stopImmediatePropagation(); }, true); });
    $('#deck').addEventListener('pointerdown', function (e) { if (openOverlays().length) e.stopPropagation(); }, true);
    floatDrag();
    $$('[data-close]').forEach(function (b) { b.addEventListener('click', function () { closeOverlay(b.closest('.ct-sheet,.ct-match,.ct-ios')); }); });
    /* the click that follows the opening tap must not land on the backdrop and close it straight away */
    $('#sheet').addEventListener('click', function (e) { if (e.target.id === 'sheet' && Date.now() - (S.sheetAt || 0) > 450) e.target.hidden = true; });
    sheetSwipe(); initTutorial(); watchSheet();
  }

  /* ---------------- matches ---------------- */
  function liked() { return Object.keys(S.swipes).filter(function (r) { return S.swipes[r].liked; }).sort(function (a, b) { return S.swipes[b].at - S.swipes[a].at; }).map(byReg).filter(Boolean); }
  function badge() { var n = liked().length, b = $('#matchBadge'); b.hidden = !n; b.textContent = n; }
  function showMatches() {
    var L = liked(), staff = S.session.role !== 'customer';
    $('#mSub').textContent = L.length ? (staff ? 'Everything ' + (S.cust.name || 'your customer') + ' liked.' : 'Every car you swiped right on. Message ' + whoObj() + ' about any of them.') : 'No matches yet. Swipe right on a car you like.';
    $('#matchList').innerHTML = L.map(function (c) { var f = M.finance(c), isNew = c.kind === 'new';
      return '<article class="ct-m" data-open="' + esc(c.reg) + '" tabindex="0" aria-label="' + esc('Full details: ' + c.model) + '">' + (isNew ? '<div class="ct-noimg">' + esc(c.model.replace(/^BMW /, '')) + '</div>' : photos(c).length ? photoHtml(c, 0, false) : '<div class="ct-noimg">' + esc(String(c.model || '').replace(/^BMW /, '')) + '<small>Photos coming soon</small></div>') +
        '<div class="ct-m-b">' + (S.swipes[c.reg] && S.swipes[c.reg].shortlisted ? '<span class="ct-keys">Keys please</span>' : '') + (isNew ? '' : plate(c.reg)) + '<h3>' + esc(c.model) + '</h3><p>' + esc(isNew ? 'Brand new, ' + c.group : c.kind === 'new_stock' ? ['New, in stock', c.colour, c.fuel, ready(c)].filter(Boolean).join(', ') : [c.year, c.mileage, c.fuel, c.source === 'group' ? 'We can source this' : 'On my forecourt'].filter(Boolean).join(' \u00b7 ')) + '</p>' +
        (isNew ? '<p>I quote new car figures live.</p>' : '<div class="ct-price">' + esc(c.price || 'Price on request') + '</div>' + finHtml(f, c)) +
        (isNew ? '' : '<div class="ct-row"><a class="ct-btn ct-wa" target="_blank" rel="noopener" href="' + esc(carWa(c)) + '">WhatsApp about ' + esc(c.kind === 'new_stock' ? 'this car' : M.normReg(c.reg)) + '</a></div>') +
        buyOrAsk(c) +
        '<button class="ct-unlike" type="button" data-unlike="' + esc(c.reg) + '">Remove from matches</button></div></article>'; }).join('');
    $('#sendBox').hidden = !L.length; $('#sendBtn').textContent = staff ? 'Send these matches to Dan' : 'Send my matches to us';
  }
  function initMatches() {
    $('#matchList').addEventListener('click', function (e) { var bb = e.target.closest('[data-buy]'); if (bb) { var car = byReg(bb.getAttribute('data-buy')); if (car) askBuy(car); return; } });
    $('#buyYes').addEventListener('click', confirmBuy);
    var openFromMatches = function (e) { var a = e.target.closest('[data-open]'); if (!a || e.target.closest('a,button,input,select,textarea')) return;
      var c = byReg(a.getAttribute('data-open')); if (c) openSheet({ car: c, score: 0, reasons: [] }, 'matches'); };
    $('#matchList').addEventListener('click', openFromMatches);
    $('#matchList').addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-open]')) { e.preventDefault(); openFromMatches(e); } });
    $('#matchList').addEventListener('click', function (e) { var b = e.target.closest('[data-unlike]'); if (!b) return; var r = b.getAttribute('data-unlike'); S.swipes[r] = { liked: false, at: Date.now() }; saveSwipe(r, false); showMatches(); badge(); });
    $('#sendBtn').addEventListener('click', sendLead);
  }
  function sendLead() {
    var c = S.cust, L = liked(), msg = $('#sendMsg'), px = c.px || {};
    var lead = 'CT-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    var body = { _subject: 'Dan Sells Finder matches: ' + (c.name || '') + ' (' + L.length + ')', form_page: 'swipe-drive', lead_id: lead, name: c.name, phone: c.phone, email: c.email || S.session.email, postcode: c.postcode,
      budget: c.budget_type === 'cash' ? 'Cash up to \u00a3' + (c.cash_gbp || '?') : 'Monthly up to \u00a3' + (c.monthly_gbp || '?'), deposit: c.deposit_gbp || '', annual_mileage: c.annual_mileage,
      colours: (c.colours || []).join(', ') || 'Any', colours_must_have: (c.colours_must || []).join(', '), specs_wanted: (c.specs || []).map(function (k) { var o = M.specOptions().find(function (x) { return x.key === k; }); return o ? o.label : k; }).join(', '), specs_must_have: (c.specs_must || []).map(function (k) { var o = M.specOptions().find(function (x) { return x.key === k; }); return o ? o.label : k; }).join(', '),
      fuel: fuelText(c), preferred_mileage: bandsText(c), body_or_size: c.body, models_must_have: (c.models_must || []).join(', ') || 'None', models_would_like: (c.models || []).filter(function (m) { return (c.models_must || []).indexOf(m) === -1; }).join(', ') || 'None', new_or_used: c.new_used,
      px_reg: px.reg || 'None', px_mileage: px.mileage || '', px_condition: px.condition || '', px_finance_outstanding: c.px_settlement_gbp != null ? c.px_settlement_gbp : px.finance_outstanding == null ? '' : px.finance_outstanding,
px_valuation_from_dan: c.px_valuation_gbp == null ? '' : M.gbp(c.px_valuation_gbp), px_valued_on: c.px_valued_on ? fmtDate(c.px_valued_on) : '', px_valuation_entered_by: c.px_valuation_gbp == null ? '' : c.px_valuation_set_by === 'customer' ? 'Customer' : (c.px_valuation_set_by_name || 'Dan'),
      px_settlement_figure: c.px_settlement_gbp == null ? '' : M.gbp(c.px_settlement_gbp), px_settlement_valid_until: c.px_settlement_valid_until ? fmtDate(c.px_settlement_valid_until) : '',
      px_condition_ratings: ratingsText(c.px_condition_ratings), px_terms_confirmed_at: c.px_terms_confirmed_at ? new Date(c.px_terms_confirmed_at).toLocaleString('en-GB') + ' by ' + (c.px_terms_confirmed_by || '') : '',
      px_equity: equity(c) ? equity(c).label + ': ' + equity(c).text : '',
            px_photo_links: (px.photos || []).map(function (p) { return p.link; }).filter(Boolean).join(' ') || ((px.photos || []).length ? (px.photos.length + ' photo(s) on the customer device, demo mode, not uploaded') : 'None'),
      liked_regs: L.filter(function (x) { return !brandNew(x); }).map(function (x) { return x.reg; }).join(', '),
      liked_new_models: L.filter(function (x) { return brandNew(x); }).map(function (x) { return x.model + (x.order_number ? ' (order ' + x.order_number + ')' : ''); }).join(', '),
      liked_cars: L.map(function (x) { return x.model + (brandNew(x) ? ' (new' + (x.order_number ? ', order ' + x.order_number : '') + ')' : ' ' + x.reg + ' ' + (x.price || '')); }).join(' | '),
      /* a customer's own send always goes to Dan (BETA rule); the colleague on the record is only noted for Dan */
      owner_staff_name: custSide() ? 'Dan' : S.owner ? (S.owner.name || '') : (S.session.role === 'staff' ? S.session.name : 'Dan'), owner_staff_email: custSide() ? '' : S.owner ? (S.owner.email || '') : (S.session.role === 'staff' ? S.session.email : ''),
      record_colleague: custSide() && S.owner ? (S.owner.name || '') : '',
      submitted_by: S.session.role, app_mode: LIVE ? 'live' : 'demo' };
    msg.className = 'ct-msg'; msg.textContent = 'Sending...';
    saveBuyRequest({ type: 'matches', cars: L.map(function (x) { return { reg: x.reg, model: x.model, price: x.kind === 'new' ? '' : (x.price || ''), kind: x.kind }; }) }).then(function (r) { body.request_id = r ? r.id : ''; });
    fetch(CFG.FORMSPREE, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); msg.className = 'ct-msg ok'; msg.textContent = 'Sent. ' + whoSays('will', 'will') + ' be in touch, usually the same day.'; track('matches_sent', { count: L.length, lead_id: lead }); })
      .catch(function () { msg.textContent = 'That did not send. Tap WhatsApp on any car instead.'; });
  }

  /* ---------------- buy this car / buy requests ---------------- */
  /* Saves the lead in buy_requests, then asks the edge function to email Dan. If the function is not deployed
     yet the record is still saved and the customer still sees the confirmation and a WhatsApp fallback. */
  function saveBuyRequest(extra) {
    if (!S.cust) return Promise.resolve(null);
    var r = Object.assign({ id: uuid(), customer_id: S.cust.id }, extra);
    return Promise.resolve().then(function () { return store.buyRequest(r); })
      .then(function (row) { Promise.resolve().then(function () { return store.notifyBuy(row.id); }).catch(function (e) { console.warn('Dan Sells Finder notify', e); }); track('buy_request', { type: r.type }); return row; })
      .catch(function (e) { console.warn('Dan Sells Finder buy request', e); return null; });
  }
  /* customer side WhatsApp text: a real new car names its order number so Dan can find it straight away */
  function carWa(c) { if (c.kind !== 'new_stock') return M.waLink(waNum(), c, waWho());
    return 'https://wa.me/' + String(waNum()).replace(/\D/g, '') + '?text=' + encodeURIComponent(hiWho() + ', I like the new ' + c.model + (c.colour ? ' in ' + c.colour : '') + ' in stock on Dan Sells Finder (order ' + c.order_number + ', ' + c.price + '). Is it still available?'); }
  function buyWa(c, ref) { var reg = c.kind === 'new' ? '' : c.kind === 'new_stock' ? ', order ' + c.order_number : ', reg ' + M.normReg(c.reg);
    return 'https://wa.me/' + String(waNum()).replace(/\D/g, '') + '?text=' + encodeURIComponent(hiWho() + ', I would like to buy the ' + c.model + reg + (c.kind === 'new' || !c.price ? '' : ' (' + c.price + ')') + ' I found on Dan Sells Finder.' + (ref ? ' Ref ' + ref.slice(0, 8).toUpperCase() + '.' : '')); }
  function askBuy(c) { S.buyCar = c;
    $('#buyTitle').textContent = 'Buy the ' + c.model + '?'; $('#buyText').textContent = whoSays('will', 'will') + ' call you to take a deposit and arrange collection.';
    $('#buyAsk').hidden = false; $('#buyDone').hidden = true; $('#buyYes').disabled = false; $('#buyModal').hidden = false; }
  function confirmBuy() { var c = S.buyCar; if (!c) return; var btn = $('#buyYes'); btn.disabled = true; btn.textContent = 'Sending...';
    if (c.kind === 'new') { btn.disabled = false; $('#buyModal').hidden = true; window.open(askModelWa(c), '_blank', 'noopener'); return; }   /* model cards are not a car to buy */
    saveBuyRequest({ type: 'buy', car_reg: c.reg, car_id: String(c.order_number || c.id || c.reg), car_model: c.kind === 'new_stock' ? c.model + (c.colour ? ', ' + c.colour : '') + ', order ' + c.order_number : c.model, car_price: c.price || '' }).then(function (row) {
      btn.textContent = 'Yes, buy this car'; var who = whoObj();
      $('#buyAsk').hidden = true; $('#buyDone').hidden = false;
      $('#buyDoneText').textContent = row ? 'Done. ' + whoSays('has', 'have') + ' your request for the ' + c.model + ' and will call you to take a deposit and arrange collection.' : 'That did not reach ' + who + ' just now. Tap WhatsApp below so nothing is missed.';
      var a = $('#buyWa'); a.href = buyWa(c, row && row.id); a.textContent = row ? 'Or WhatsApp ' + who + ' now' : 'WhatsApp ' + who + ' about it';
      platform.haptic([20, 40, 20]); });
  }
  function showBuys() { var el = $('#buyList'); el.innerHTML = '<p class="ct-sub">Loading...</p>';
    store.buyRequests().then(function (l) {
      el.innerHTML = l.map(function (b) { var c = b.customers || {}, buy = b.type === 'buy';
        var what = buy ? esc(b.car_model || '') + (b.car_reg && /^NEW\d/.test(b.car_reg) ? ' <span class="ct-pill">Order ' + esc(b.car_reg.slice(3)) + '</span>' : b.car_reg && !/^NEW-/.test(b.car_reg) ? ' <span class="ct-pill">' + esc(b.car_reg) + '</span>' : '') + (b.car_price ? ' · ' + esc(b.car_price) : '')
          : 'Sent ' + (b.cars || []).length + ' matches: ' + esc((b.cars || []).map(function (x) { return x.model + (x.kind === 'new' ? ' (new)' : ' ' + x.reg); }).join(', '));
        return '<div class="ct-c' + (b.status === 'new' ? ' ct-buy-new' : '') + '"><h3>' + esc(c.name || 'Customer') + ' <span class="ct-pill' + (buy ? ' hot' : '') + '">' + (buy ? 'Buy this car' : 'Matches') + '</span></h3><p>' + what + '</p>' +
          '<p>' + esc(new Date(b.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })) + (b.status === 'called' && b.called_at ? ' · Called ' + esc(new Date(b.called_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })) : '') + '</p>' +
          '<div class="ct-row">' + (c.phone ? '<a class="ct-btn ct-sm" href="tel:' + esc(String(c.phone).replace(/\s/g, '')) + '">Call ' + esc(c.phone) + '</a>' : '') +
          (b.status === 'called' ? '<button class="ct-btn ct-btn-ghost ct-sm" type="button" data-buy-st="new" data-id="' + esc(b.id) + '">Called ✓ (undo)</button>' : '<button class="ct-btn ct-btn-ghost ct-sm" type="button" data-buy-st="called" data-id="' + esc(b.id) + '">Mark as called</button>') + '</div></div>'; }).join('') || '<p class="ct-sub">No buy requests yet.</p>';
    }).catch(function (e) { el.innerHTML = '<p class="ct-msg">' + esc(plainErr(e)) + '</p>'; });
  }
  function initBuys() {
    $('#buyList').addEventListener('click', function (e) { var b = e.target.closest('[data-buy-st]'); if (!b) return; b.disabled = true;
      store.setBuyStatus(b.getAttribute('data-id'), b.getAttribute('data-buy-st')).then(showBuys).catch(function (err) { b.disabled = false; toast(plainErr(err)); }); });
  }

  /* ---------------- me ---------------- */
  /* Saved "Tell me when it arrives" alerts, each with its own Stop button (desk.alerts) */
  function myAlerts() { var box = $('#myAlerts'); if (!box) return; var l = (S.cust && S.cust.desk && S.cust.desk.alerts) || []; box.hidden = !l.length; if (!l.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<h3>Stock alerts</h3>' + l.map(function (a, i) { return '<div class="ct-enq-r"><div><b>' + esc(a.model) + '</b><span>' + esc((a.specs || []).map(function (k) { return M.specLabel ? M.specLabel(k) : k; }).join(', ') || 'Any spec') + '</span></div><button class="ct-btn ct-btn-ghost ct-sm" type="button" data-stop-alert="' + i + '">Stop this alert</button></div>'; }).join('');
    box.onclick = function (e) { var b = e.target.closest('[data-stop-alert]'); if (!b) return; var i = +b.getAttribute('data-stop-alert'), desk = Object.assign({}, S.cust.desk), gone = desk.alerts[i];
      desk.alerts = desk.alerts.filter(function (_, j) { return j !== i; }); var row = Object.assign({}, S.cust, { desk: desk });
      if (gone) { row.models_must = (row.models_must || []).filter(function (m) { return m !== gone.model; }); }
      delete row.px_valuation_set_by_name; if (LIVE) { delete row.px_valuation_set_by; delete row.px_valuation_set_by_user; }
      b.disabled = true; store.saveCustomer(row).then(function (s) { S.cust = s; S.deck = []; myAlerts(); toast('Alert stopped'); track('alert_stopped', {}); })
        ['catch'](function (err) { b.disabled = false; toast(plainErr(err)); }); }; }
  function showMe() {
    var c = S.cust || {}, staff = S.session.role !== 'customer', none = staff && !S.cust;
    $$('[data-cust-only]').forEach(function (e) { e.hidden = none; });

    $('#meName').textContent = staff ? (c.name || 'Customer') : (c.name || 'You'); $('#meEmail').textContent = staff ? 'Signed in as ' + S.session.email : S.session.email;
    var b = c.budget_type === 'cash' ? (c.cash_gbp ? 'Up to ' + M.gbp(c.cash_gbp) : '') : (c.monthly_gbp ? 'Up to ' + M.gbp(c.monthly_gbp) + ' a month' : '');
    $('#meSummary').innerHTML = '<dl><dt>Budget</dt><dd>' + esc(b || 'Not set') + '</dd><dt>Fuel</dt><dd>' + esc(fuelText(c)) + '</dd><dt>Mileage</dt><dd>' + esc(bandsText(c)) + '</dd><dt>Colours</dt><dd>' + esc((c.colours || []).join(', ') || 'Any') + '</dd><dt>Spec</dt><dd>' + esc((c.specs || []).map(function (k) { var o = M.specOptions().find(function (x) { return x.key === k; }); return o ? o.label : k; }).join(', ') || 'Any') + '</dd><dt>Models</dt><dd>' + esc(modelsText(c)) + '</dd><dt>Part exchange</dt><dd>' + esc(c.px && c.px.reg ? c.px.reg : 'None') + '</dd></dl>' + pxMoneyHtml(c);
    $('#boughtBtn').textContent = staff ? 'Record a bought car' : "I've bought my car";
    if (none) { $('#meName').textContent = 'Your account'; $('#meEmail').textContent = 'Signed in as ' + S.session.email + (S.session.role === 'admin' ? ' (admin)' : ''); }
    if (!none) store.purchases(c.id).then(function (ps) { $('#meBought').innerHTML = ps.filter(function (p) { return !p.cancelled; }).map(purchaseHtml).join('') || '<p class="ct-sub">Nothing recorded yet.</p>'; });
    $('#emailAlerts').hidden = staff || !c.email_alerts; $('#emailAlertsBox').checked = store.emailOn();
    store.notify().then(function (v) {
      /* only say On when this phone really has permission */
      if ((v === 'push' || v === 'both') && (!platform.pushSupported() || Notification.permission !== 'granted')) v = v === 'both' ? 'email' : 'off';
      notifyState(v); });
    termsBox(); myAlerts();
    installInfo();
  }
  function notifyState(v) { $$('#notifySeg button').forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-v') === v ? 'true' : 'false'); });
    var on = v === 'push' || v === 'both'; $('#notifyState').textContent = 'Phone notifications: ' + (on ? 'On' : 'Off, tap Turn on to hear when a car fits you') + (v === 'email' || v === 'both' ? '. Email alerts: On' : '');
    var b = $('#notifySeg [data-v=push]'); if (b) b.textContent = on ? 'On' : 'Turn on'; }
  /* The site notice on the Me page: only says confirmed after this person pressed Confirm here (or on the site). */
  var TERMS = 'Dan Sells Finder is an independent app that brings real BMW stock and the information that matters into one easy place for you. It is not an official BMW website. Full terms and conditions can be found <a href="terms.html" target="_blank" rel="noopener">here</a>.';
  function termsAt() { try { return localStorage.getItem('sdTermsAt') || ''; } catch (e) { return ''; } }
  function termsBox() { var el = $('#meTerms'); if (!el) return; var at = termsAt();
    el.innerHTML = '<h3>Please read and confirm</h3><p class="ct-sub">' + TERMS + '</p>' + (at ? '<p class="ct-msg ok">You confirmed this on ' + esc(new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })) + '.</p>'
      : '<p class="ct-sub">Not confirmed yet.</p><div class="ct-row"><button class="ct-btn" type="button" id="termsOk">Confirm and continue</button></div>'); }
  function purchaseHtml(p) { var ins = (p.insurances || []).map(function (i) { return (i.type === 'other' && i.label ? i.label : INS_L[i.type]) + (i.ends_on ? ', ends ' + fmtDate(i.ends_on) : ''); });
    return '<div class="ct-c"><h3>' + esc(p.model) + ' <span class="ct-pill">' + esc(p.reg) + '</span></h3><p>Bought ' + esc(fmtDate(p.purchase_date)) + ', ' + esc(String(p.finance_type).toUpperCase()) + (p.term_months ? ' over ' + esc(p.term_months) + ' months' : '') + '</p>' +
      (ins.length ? '<p>Cover: ' + esc(ins.join('; ')) + '</p>' : '') + '<p><span class="ct-pill hot">Reminder ' + esc(fmtDate(p.remind_on || addMonths(p.purchase_date, 33))) + '</span></p>' +
      '<div class="ct-row"><button class="ct-btn ct-btn-ghost ct-sm" type="button" data-edit-p="' + esc(p.id) + '">Edit</button><button class="ct-btn ct-btn-ghost ct-sm" type="button" data-cancel-p="' + esc(p.id) + '">Cancel reminder</button></div></div>'; }
  function initMe() {
    $('#notifySeg').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var v = b.getAttribute('data-v'); var msg = $('#notifyMsg'); msg.className = 'ct-msg';
      notifyState(v);
      store.setNotify(v); track('notify_pref', { value: v });
      if (v !== 'push' && v !== 'both') { msg.textContent = v === 'off' ? 'Phone notifications are off.' : 'Email alerts are on.'; return; }
      if (platform.ios && !platform.standalone) { $('#iosGuide').hidden = false; msg.textContent = 'Add the app to your Home Screen first, then turn alerts on from there.'; return; }
      if (!platform.pushSupported()) { msg.textContent = 'This browser does not support phone alerts.'; return; }
      platform.subscribePush().then(function (sub) { return store.savePush(sub); }).then(function (saved) { msg.className = 'ct-msg ok'; msg.textContent = saved ? 'Alerts are on. I will tell you when a new car fits.' : 'Alerts allowed on this phone. They start once the backend is connected (demo mode).'; track('push_enabled'); })
        .catch(function () { notifyState('off'); store.setNotify('off'); msg.textContent = 'Notifications were not allowed. You can switch them on in your phone settings, then tap Turn on again.'; }); });
    $('#emailAlertsBox').addEventListener('change', function (e) { var msg = $('#emailAlertsMsg'); msg.className = 'ct-msg'; msg.textContent = 'Saving...';
      store.setEmailOn(e.target.checked).then(function () { msg.className = 'ct-msg ok'; msg.textContent = e.target.checked ? 'Email alerts are on.' : 'Email alerts are off. You will not get match emails.'; track('email_pref', { on: e.target.checked }); })
        .catch(function (err) { e.target.checked = !e.target.checked; msg.className = 'ct-msg'; msg.textContent = plainErr(err); }); });
    $('#meBought').addEventListener('click', purchaseClick);
    $('#meTerms').addEventListener('click', function (e) { if (!e.target.closest('#termsOk')) return; try { localStorage.setItem('sdTermsAt', new Date().toISOString()); localStorage.setItem('dsc_ack', '1'); } catch (x) {} termsBox(); track('terms_confirmed'); toast('Thanks, confirmed'); });
    $('#signOut').addEventListener('click', function () { store.signOut().then(function () { S.session = S.cust = null; sessionStorage.removeItem('ctActing'); location.hash = 'signin'; }); });
  }
  function purchaseClick(e) {
    var ed = e.target.closest('[data-edit-p]'), ca = e.target.closest('[data-cancel-p]'); if (!ed && !ca) return;
    var id = (ed || ca).getAttribute(ed ? 'data-edit-p' : 'data-cancel-p'); var cid = (ed || ca).closest('[data-cid]'); cid = cid ? cid.getAttribute('data-cid') : S.cust.id;
    var pre = cid !== (S.cust && S.cust.id) ? setActing(cid) : Promise.resolve();
    pre.then(function () { return store.purchases(S.cust.id); }).then(function (ps) { var p = ps.find(function (x) { return x.id === id; }); if (!p) return;
      if (ca) { if (!confirm('Cancel the reminder for ' + p.reg + '?')) return; p.cancelled = true; store.savePurchase(p).then(function () { return S.session.role !== 'customer' && S.cust.dealt_purchase_id === p.id ? store.markDealt(S.cust.id, null) : null; }).then(function () { toast('Reminder cancelled'); route(); }); }
      else { S.editPurchase = p; go('bought'); } });
  }

  /* ---------------- bought ---------------- */
  function showBought() {
    var f = $('#boughtForm'), p = S.editPurchase || {}, staff = S.session.role !== 'customer';
    $('#boughtSub').textContent = staff ? 'Record what ' + (S.cust.name || 'the customer') + ' bought. You get a reminder email 33 months from the purchase date.' : 'Congratulations. Save the details and I will remind you when you may be able to change it.';
    f.elements.reg.value = p.reg || ''; f.elements.model.value = p.model || ''; f.elements.purchase_date.value = p.purchase_date || new Date().toISOString().slice(0, 10); f.elements.term_months.value = p.term_months || '';
    setChoice(f, 'finance_type', p.finance_type || 'pcp');
    var have = {}; (p.insurances || []).forEach(function (i) { have[i.type] = i; });
    $('#insList').innerHTML = INS.map(function (i) { var h = have[i[0]]; return '<label><input type="checkbox" value="' + i[0] + '"' + (h ? ' checked' : '') + '> ' + i[1] +
      (i[0] === 'other' ? ' <input type="text" data-ins-label placeholder="Name it" value="' + esc(h && h.label || '') + '">' : '') +
      '<span class="ct-end">Ends <input type="date" data-ins-end value="' + esc(h && h.ends_on || '') + '"></span></label>'; }).join('');
    showDeps(f); remPreview();
  }
  function remPreview() { var f = $('#boughtForm'), d = f.elements.purchase_date.value; $('#remPreview').innerHTML = d ? 'Reminder on <b>' + esc(fmtDate(addMonths(d, 33))) + '</b>: you may be able to change your car then, and it is a good time to check any cover you hold before it ends.' : ''; }
  function initBought() {
    var f = $('#boughtForm'); bindChoice(f); f.elements.purchase_date.addEventListener('change', remPreview);
    f.addEventListener('submit', function (e) { e.preventDefault(); var el = f.elements, msg = $('#boughtMsg');
      if (!el.reg.value.trim() || !el.model.value.trim() || !el.purchase_date.value) { msg.textContent = 'Reg, model and date please.'; return; }
      var ins = $$('#insList label').filter(function (l) { return $('input[type=checkbox]', l).checked; }).map(function (l) { var t = $('input[type=checkbox]', l).value; var o = { type: t, label: t === 'other' ? ($('[data-ins-label]', l).value.trim() || 'Other cover') : INS_L[t] };
        var end = $('[data-ins-end]', l).value; if (end) o.ends_on = end; return o; });
      var ft = choice(f, 'finance_type');
      var p = Object.assign({}, S.editPurchase || {}, { customer_id: S.cust.id, reg: M.normReg(el.reg.value), model: el.model.value.trim(), purchase_date: el.purchase_date.value, finance_type: ft, term_months: ft === 'cash' ? null : (+el.term_months.value || null), insurances: ins, cancelled: false });
      var btn = $('button[type=submit]', f); busy(btn, true); msg.textContent = '';
      store.savePurchase(p).then(function (saved) { var stf = S.session.role !== 'customer'; return (stf ? store.markDealt(S.cust.id, (saved && saved.id) || p.id) : Promise.resolve()).then(function () { return stf; }); })
        .then(function (stf) { busy(btn, false); S.editPurchase = null; track('bought_saved', { finance_type: ft, by: S.session.role }); toast(stf ? 'Marked as dealt. Alerts paused until ' + fmtDate(addMonths(p.purchase_date, 33)) : 'Saved. Reminder set for ' + fmtDate(addMonths(p.purchase_date, 33))); go(stf ? 'team' : 'me'); })
        .catch(function (err) { busy(btn, false); msg.textContent = plainErr(err); }); });
  }

  /* ---------------- staff ---------------- */
  function setActing(id) { return store.customers().then(function (l) { S.cust = l.find(function (c) { return c.id === id; }) || null; sessionStorage.setItem('ctActing', id); S.deck = []; S.relax = null; return loadCust(); }); }
  /* New enquiries: Find my BMW and Tell me when it arrives sign ups (customers.desk.enquiry) nobody has actioned yet */
  var ENQ_SRC = { referral: 'Referral', 'find-my-bmw': 'Find my BMW', 'dan-sells-finder': 'Dan Sells Finder', alerts: 'Stock alert', home: 'Stock alert, homepage', 'new-cars': 'Stock alert, new cars', 'new-cars-empty': 'Stock alert, new cars', stock: 'Stock alert, used stock', 'stock-empty': 'Stock alert, used stock' };
  function enqSource(s) { s = String(s || '').replace(/^alert:/, ''); return ENQ_SRC[s] || (s ? 'Stock alert, ' + s : 'Website'); }
  function enqWhen(at) { var d = new Date(at); if (isNaN(d)) return ''; var mins = Math.round((Date.now() - d) / 60000);
    return mins < 60 ? (mins <= 1 ? 'just now' : mins + ' minutes ago') : mins < 1440 ? Math.round(mins / 60) + (Math.round(mins / 60) === 1 ? ' hour ago' : ' hours ago') : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
  function openEnquiries(list) { return (list || []).filter(function (c) { var e = c.desk && c.desk.enquiry; return e && !e.actioned_at && !c.closed_at; })
    .sort(function (a, b) { return String(b.desk.enquiry.at).localeCompare(String(a.desk.enquiry.at)); }); }
  function paintEnq(list) { var box = $('#enqBox'); if (!box) return; var rows = openEnquiries(list); S.enq = rows; box.hidden = !rows.length; if (!rows.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<h2 id="enqH">New enquiries <span class="ct-pill hot">' + rows.length + '</span></h2>' + rows.map(function (c) { var e = c.desk.enquiry;
      return '<div class="ct-enq-r" data-eid="' + esc(c.id) + '"><div><b>' + esc(e.first_name || (c.name || '').split(' ')[0] || 'New customer') + '</b><span>' + esc(enqSource(e.source)) + (e.repeat ? ', again' : '') + ' \u00b7 ' + esc(enqWhen(e.at)) + '</span></div>' +
        '<div class="ct-row"><button class="ct-btn ct-sm" type="button" data-enq="open">Open card</button><button class="ct-btn ct-btn-ghost ct-sm" type="button" data-enq="done">Mark as actioned</button></div></div>'; }).join(''); }
  function enqClick(e) { var b = e.target.closest('[data-enq]'); if (!b) return; var id = b.closest('[data-eid]').getAttribute('data-eid'), c = (S.enq || []).find(function (x) { return x.id === id; }); if (!c) return;
    if (b.getAttribute('data-enq') === 'open') { S.custTab = 'open'; var card = document.querySelector('#custList [data-cid="' + id + '"]');
      if (card) { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); card.classList.add('ct-flash'); setTimeout(function () { card.classList.remove('ct-flash'); }, 2200); } track('enquiry_open'); return; }
    b.disabled = true; var desk = Object.assign({}, c.desk || {}); desk.enquiry = Object.assign({}, desk.enquiry, { actioned_at: new Date().toISOString(), actioned_by_name: (S.session && S.session.name) || '' });
    var row = Object.assign({}, c, { desk: desk }); delete row.px_valuation_set_by_name; if (LIVE) { delete row.px_valuation_set_by; delete row.px_valuation_set_by_user; } S.cust = c; store.saveCustomer(row).then(function () { toast('Marked as actioned'); track('enquiry_actioned'); showTeam(); })
      .catch(function (err) { b.disabled = false; toast(plainErr(err)); }); }
  /* Referrals (admin only): one row per refer.html referral. Both people already have records; the reward is ticked here once paid */
  var REF_ST = { new: 'New', contacted: 'Contacted', sold: 'Bought', lost: 'Not going ahead' };
  /* Purchase progress ticked in the Congratulations follow up (customers.desk.purchase_progress) */
  function progPills(g) { var T = { stock: 'New stock', order: 'New order', used: 'Used' };
    var it = [['Deposit Paid', !!g.deposit], g.finance === 'na' ? ['Cash Buyer', true] : ['Proposal Form', g.finance === 'yes'], ['Signed Order Form', !!g.order]];
    return '<p class="ct-prog"><span class="ct-prog-h">Purchase progress' + (T[g.type] ? ' \u00b7 ' + T[g.type] : '') + '</span>' + it.map(function (x) { return '<span class="ct-pill' + (x[1] ? ' ok' : '') + '">' + (x[1] ? '\u2713 ' : '') + esc(x[0]) + '</span>'; }).join('') + (g.seen === 'no' ? '<span class="ct-pill flag">Not seen in person</span>' : '') + '</p>'; }
  function refBadge(c) { var r = c && c.desk && c.desk.referred_by; return r && r.first_name ? '<span class="ct-pill ref">Referred by ' + esc(r.first_name) + '</span>' : ''; }
  function paintReferrals(list) { var box = $('#custList');
    return store.referrals().then(function (refs) { S.refs = refs; var unpaid = refs.filter(function (r) { return !r.paid_out_at; }).length;
      box.innerHTML = '<div class="rf-head"><span class="rf-k">Referrals</span><span class="rf-n">' + refs.length + '</span><span class="rf-k">Unpaid</span><span class="rf-n">' + unpaid + '</span></div>' + (refs.map(function (r) {
        var d = new Date(r.created_at), when = isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
        return '<div class="rf-r' + (r.paid_out_at ? ' paid' : '') + '" data-rid="' + esc(r.id) + '"><div class="rf-who"><b>' + esc(r.referrer_first_name || 'Unknown') + '</b><span class="rf-arrow" aria-hidden="true"></span><b>' + esc(r.referred_first_name || 'Unknown') + '</b></div>' +
          '<div class="rf-meta"><span>' + esc(when) + '</span><span class="ct-pill' + (r.reward_choice === 'credit' ? ' ref' : '') + '">' + esc(r.reward_label || r.reward_choice) + '</span></div>' +
          '<div class="ct-row rf-ctl"><label class="ct-f ct-inline"><span>Status</span><select data-rst>' + Object.keys(REF_ST).map(function (k) { return '<option value="' + k + '"' + (r.status === k ? ' selected' : '') + '>' + REF_ST[k] + '</option>'; }).join('') + '</select></label>' +
          '<label class="rf-paid"><input type="checkbox" data-rpaid' + (r.paid_out_at ? ' checked' : '') + '/> <span>Paid out</span></label>' + (r.referred_customer_id && (list || []).some(function (c) { return c.id === r.referred_customer_id; }) ? '<button class="ct-btn ct-btn-ghost ct-sm" type="button" data-ropen="' + esc(r.referred_customer_id) + '">Open ' + esc(r.referred_first_name || 'card') + '</button>' : '') + '</div>' +
          (r.paid_out_at ? '<p class="rf-stamp">Paid ' + esc(new Date(r.paid_out_at).toLocaleDateString('en-GB')) + (r.paid_out_by_name ? ' by ' + esc(r.paid_out_by_name) : '') + '</p>' : '') + '</div>'; }).join('') || '<p class="ct-sub">No referrals yet. They appear here when someone uses the Refer a friend page.</p>'); }); }
  function refClick(e) { var t = e.target, row = t.closest && t.closest('[data-rid]'); if (!row || S.custTab !== 'referrals') return; var id = row.getAttribute('data-rid');
    if (t.hasAttribute('data-ropen')) { S.custTab = 'open'; var cid = t.getAttribute('data-ropen'); showTeam(); setTimeout(function () { var card = document.querySelector('#custList [data-cid="' + cid + '"]'); if (card) { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); card.classList.add('ct-flash'); } }, 600); return; }
    if (e.type !== 'change') return;
    var p = t.hasAttribute('data-rpaid') ? store.setReferralPaid(id, t.checked).then(function () { toast(t.checked ? 'Marked as paid out' : 'Paid out removed'); track('referral_paid', { on: t.checked }); })
      : t.hasAttribute('data-rst') ? store.setReferralStatus(id, t.value).then(function () { toast('Status saved'); }) : null;
    if (p) { t.disabled = true; p.then(showTeam).catch(function (err) { t.disabled = false; toast(plainErr(err)); }); } }
  function showTeam() {
    var admin = S.session.role === 'admin';
    $('#teamTitle').textContent = admin ? 'All customers' : 'My customers'; $('#ownerFilterWrap').hidden = !admin; $('#invitesLink').hidden = !admin;
    Promise.all([store.customers(), store.staffList(), demoDb && store.mode === 'demo' ? Promise.resolve(demoDb().swipes || {}) : Promise.resolve(null)]).then(function (r) {
      var list = r[0], staff = r[1], sw = r[2] || {}, names = {}; staff.forEach(function (s) { names[s.id] = s.name || s.email; });
      paintEnq(list);
      var of = $('#ownerFilter'); if (admin) { var cur = of.value; of.innerHTML = '<option value="">Everyone</option><option value="none">Dan direct</option>' + staff.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name || s.email) + '</option>'; }).join(''); of.value = cur; }
      var fv = admin ? of.value : ''; list = list.filter(function (c) { return !fv || (fv === 'none' ? !c.owner_staff_id : c.owner_staff_id === fv); });
      $('#refTab').hidden = !admin; if (S.custTab === 'referrals' && !admin) S.custTab = 'open';
      if (S.custTab === 'referrals') { $$('#custTabs button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-tab') === 'referrals' ? 'true' : 'false'); }); return paintReferrals(list); }
      var arch = S.custTab === 'archived', nArch = list.filter(function (c) { return c.closed_at; }).length; $('#archN').textContent = nArch ? String(nArch) : '';
      $$('#custTabs button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-tab') === (arch ? 'archived' : 'open') ? 'true' : 'false'); });
      list = list.filter(function (c) { return arch ? !!c.closed_at : !c.closed_at; });
      if (arch) { $('#custList').innerHTML = list.sort(function (a, b) { return String(b.closed_at).localeCompare(String(a.closed_at)); }).map(function (c) {
          return '<div class="ct-c closed" data-cid="' + esc(c.id) + '"><h3>' + esc(c.name || 'Unnamed') + '</h3><p>' + esc([c.phone, c.postcode].filter(Boolean).join(' \u00b7 ')) + '</p>' +
            '<p><span class="ct-pill closed">Closed</span> ' + esc(fmtDate(String(c.closed_at).slice(0, 10))) + (c.closed_by_name ? ' by ' + esc(c.closed_by_name) : '') + '. No alerts or reminders.</p>' +
            '<div class="ct-row"><button class="ct-btn ct-sm" type="button" data-act="reopen">Reopen</button><button class="ct-btn ct-btn-ghost ct-sm" type="button" data-act="matches">Shortlist</button></div></div>'; }).join('') || '<p class="ct-sub">No closed customers.</p>'; return; }
      var since = Date.now() - 2 * 86400000;
      return Promise.all(list.map(function (c) { return Promise.all([store.purchases(c.id), r[2] ? Promise.resolve(sw[c.id] || {}) : store.swipes(c.id)]).then(function (x) { return { c: c, ps: x[0], sw: x[1] }; }); })).then(function (rows) {
        $('#custList').innerHTML = rows.map(function (row) { var c = row.c, okc = consentOK(c); var ranked = M.rank(S.cars.filter(function (car) { return !row.sw[car.reg]; }), c).filter(function (x) { return x.score >= 55; });
          var freshN = ranked.filter(function (x) { return S.fresh && S.fresh[x.car.reg]; }).length; var likes = Object.keys(row.sw).filter(function (k) { return row.sw[k].liked; }).length;
          var p = row.ps.filter(function (x) { return !x.cancelled; })[0];
          return '<div class="ct-c" data-cid="' + esc(c.id) + '"><h3>' + esc(c.name || 'Unnamed') + '</h3>' + (refBadge(c) ? '<p>' + refBadge(c) + '</p>' : '') + '<p>' + esc([c.phone, c.postcode].filter(Boolean).join(' \u00b7 ')) + (admin ? ' \u00b7 Owner: ' + esc(c.owner_staff_id ? names[c.owner_staff_id] || 'Colleague' : 'Dan direct') : '') + '</p>' +
            '<p>' + (freshN ? '<span class="ct-pill hot">' + freshN + ' new today</span>' : '') + '<span class="ct-pill">' + ranked.length + ' matches</span><span class="ct-pill">' + likes + ' liked</span>' + (function () { var g = Object.keys(row.sw).filter(function (k) { return row.sw[k].source === 'guest_link'; }), gl = g.filter(function (k) { return row.sw[k].liked; }).length; return g.length ? '<span class="ct-pill hot">Email link: ' + g.length + ' swiped, ' + gl + ' liked</span>' : ''; })() + (c.user_id ? '<span class="ct-pill">Claimed</span>' : '') + (okc ? '' : '<span class="ct-pill flag">No messaging consent</span>') + '</p>' +
            (c.px && c.px.reg ? '<p>PX ' + esc(c.px.reg) + (c.px_terms_confirmed_at ? ' \u00b7 terms confirmed ' + esc(new Date(c.px_terms_confirmed_at).toLocaleDateString('en-GB')) : '') + '</p>' : '') + (ratingsText(c.px_condition_ratings) ? '<p>' + esc(ratingsText(c.px_condition_ratings)) + '</p>' : '') + pxMoneyHtml(c) +
            (c.due_to_change_at ? '<p><span class="ct-pill due">Due to change</span> Back on matching since ' + esc(fmtDate(String(c.due_to_change_at).slice(0, 10))) + (c.px && c.px.equity_assumed_gbp === 0 ? '. PX equity assumed \u00a30 until valued' : '') + '</p>' : '') +
            (c.guest_update && c.guest_update.proposed && (c.guest_update.proposed.phone || c.guest_update.proposed.email) ? '<p><span class="ct-pill flag">New details</span> Customer sent ' + esc([c.guest_update.proposed.phone ? 'mobile ' + c.guest_update.proposed.phone : '', c.guest_update.proposed.email ? 'email ' + c.guest_update.proposed.email : ''].filter(Boolean).join(' and ')) + ' from the swipe link. <button class="ct-btn ct-sm" type="button" data-act="applyupd">Apply</button> <button class="ct-btn ct-btn-ghost ct-sm" type="button" data-act="dismissupd">Dismiss</button></p>' : '') +
            (c.stock_reply ? '<p><span class="ct-pill' + (c.stock_reply === 'offmarket' ? ' flag' : '') + '">Email reply</span> ' + esc(STOCK_REPLY[c.stock_reply] || c.stock_reply) + (c.stock_reply_at ? ', ' + esc(fmtDate(String(c.stock_reply_at).slice(0, 10))) : '') + (c.close_suggested_at && c.stock_reply === 'offmarket' ? '. Close them?' : '') + '</p>' : '') +
            (c.dealt_at ? '<p><span class="ct-pill">Dealt</span> Alerts paused' + (p ? ' until <b>' + esc(fmtDate(p.remind_on || addMonths(p.purchase_date, 33))) + '</b>' : '') + '</p>' : '') +
            (admin && c.desk && c.desk.purchase_progress ? progPills(c.desk.purchase_progress) : '') +
            (p ? '<p>Bought ' + esc(p.model) + ' (' + esc(p.reg) + '). Reminder <b>' + esc(fmtDate(p.remind_on || addMonths(p.purchase_date, 33))) + '</b></p>' : '') +
            (admin ? '<div class="ct-row ct-hubrow">' + (okc ? '<button class="ct-btn ct-sm ct-hubb" type="button" data-hub="followups">Start follow up journey</button><button class="ct-btn ct-sm ct-hubb" type="button" data-hub="quote">Send quotation</button>' : '') + '<button class="ct-btn ct-sm ct-hubb" type="button" data-hub="present">Product presentation</button></div>' : '') +
            '<div class="ct-row"><button class="ct-btn ct-sm" type="button" data-act="swipe">Swipe for them</button><button class="ct-btn ct-btn-ghost ct-sm" type="button" data-act="matches">Shortlist</button><button class="ct-btn ct-btn-ghost ct-sm" type="button" data-act="edit">Edit</button><button class="ct-btn ct-btn-ghost ct-sm" type="button" data-act="bought">' + (p ? 'Edit bought car' : 'Mark as dealt') + '</button>' +
            (c.dealt_at ? '<button class="ct-btn ct-btn-ghost ct-sm" type="button" data-act="resume">Resume alerts</button>' : '') +
            (p ? '<button class="ct-btn ct-btn-ghost ct-sm" type="button" data-cancel-p="' + esc(p.id) + '">Cancel reminder</button>' : '') +
            '<button class="ct-btn ct-sm" type="button" data-act="crd">Print customer page</button>' + (okc ? (!c.user_id && c.email ? '<button class="ct-btn ct-btn-ghost ct-sm" type="button" data-act="claim">Invite to claim</button>' : '') + '<button class="ct-btn ct-btn-ghost ct-sm" type="button" data-act="stock">Send customer latest stock</button><button class="ct-btn ct-btn-ghost ct-sm" type="button" data-act="copylink">Copy swipe link</button><button class="ct-btn ct-btn-ghost ct-sm" type="button" data-act="walink">Send swipe link on WhatsApp</button>' : '<button class="ct-btn ct-btn-ghost ct-sm" type="button" data-act="consent">Record consent to message</button>') + '<button class="ct-btn ct-btn-ghost ct-sm" type="button" data-act="close">Close customer</button></div></div>'; }).join('') || '<p class="ct-sub">No customers yet. Add your first one.</p>';
      });
    });
  }
  function initTeam() {
    $('#addCust').addEventListener('click', function () { S.cust = null; S.pendingId = null; sessionStorage.removeItem('ctActing'); S.swipes = {}; go('profile'); });
    $('#ownerFilter').addEventListener('change', showTeam);
    $('#custTabs').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (!b) return; S.custTab = b.getAttribute('data-tab'); showTeam(); });
    $('#stockNo').addEventListener('click', function () { $('#stockModal').hidden = true; S.stockSend = null; });
    $('#stockModal').addEventListener('click', function (e) { if (e.target === e.currentTarget) { $('#stockModal').hidden = true; S.stockSend = null; } });
    $('#stockYes').addEventListener('click', function () { var x = S.stockSend; if (!x || !stockCanSend(x.c)) return; var btn = $('#stockYes'); btn.disabled = true; btn.textContent = 'Sending...';
      store.sendLatestStock(x.c.id, x.cars.map(function (h) { return h.car.reg; })).then(function (r) { $('#stockModal').hidden = true; S.stockSend = null; track('latest_stock_sent', { cars: x.cars.length });
        toast(r && r.ok === false ? 'Not sent: ' + (r.reason || 'try again') : 'Latest stock sent to ' + (x.c.name || 'the customer')); showTeam(); })
        .catch(function (err) { btn.disabled = false; btn.textContent = 'Send email'; toast(plainErr(err)); }); });
    $('#closeNo').addEventListener('click', function () { $('#closeModal').hidden = true; S.closing = null; });
    $('#closeModal').addEventListener('click', function (e) { if (e.target === e.currentTarget) { $('#closeModal').hidden = true; S.closing = null; } });
    $('#closeYes').addEventListener('click', function () { var c = S.closing; if (!c) return; var btn = $('#closeYes'); btn.disabled = true;
      store.setClosed(c.id, true).then(function () { btn.disabled = false; $('#closeModal').hidden = true; S.closing = null; track('customer_closed'); showTeam();
        undo((c.name || 'Customer') + ' closed', function () { return store.setClosed(c.id, false).then(function () { toast((c.name || 'Customer') + ' reopened'); showTeam(); }); }); })
        .catch(function (err) { btn.disabled = false; toast(plainErr(err)); }); });
    $('#undoBtn').addEventListener('click', function () { var f = S.undoFn; $('#undoToast').hidden = true; clearTimeout(S.undoT); S.undoFn = null; if (f) f().catch(function (err) { toast(plainErr(err)); }); });
    if ($('#enqBox')) $('#enqBox').addEventListener('click', enqClick);
    $('#custList').addEventListener('change', refClick); $('#custList').addEventListener('click', refClick);
    $('#custList').addEventListener('click', function (e) { if (e.target.closest('[data-cancel-p]')) return purchaseClick(e); var b = e.target.closest('[data-act]'); if (!b) return; var id = b.closest('[data-cid]').getAttribute('data-cid'), act = b.getAttribute('data-act');
      if (act === 'close') { var cc = null; store.customers().then(function (l) { cc = l.find(function (x) { return x.id === id; }); if (!cc) return; S.closing = cc;
          $('#closeTitle').textContent = 'Close ' + (cc.name || 'this customer') + '?';
          $('#closeText').textContent = (cc.name ? 'They' : 'This customer') + "'ll move to Archived and stop getting alerts. You can reopen them any time.";
          $('#closeYes').disabled = false; $('#closeModal').hidden = false; $('#closeYes').focus(); }); return; }
      if (act === 'copylink' || act === 'walink') { var waWin = act === 'walink' ? window.open('', '_blank') : null; /* opened inside the tap so phones do not block it */ store.customers().then(function (l) { var cc = l.find(function (x) { return x.id === id; }); if (!cc) return; if (!consentOK(cc)) { if (waWin) waWin.close(); toast(NO_CONSENT); return; }
          return store.guestLink(cc.id).then(function (r) { if (!r || !r.ok) { if (waWin) waWin.close(); toast('No link: ' + ((r && r.reason) || 'try again')); return; }
            if (act === 'copylink') { (navigator.clipboard ? navigator.clipboard.writeText(r.url) : Promise.reject()).then(function () { toast('Swipe link copied. It works for ' + (r.days || 30) + ' days'); }, function () { window.prompt('Copy this swipe link', r.url); }); track('swipe_link_copied'); return; }
            var first = String(cc.name || '').split(' ')[0], num = String(cc.phone || '').replace(/\D/g, '').replace(/^0/, '44');
            var text = 'Hi' + (first ? ' ' + first : '') + ', it\'s ' + (S.session.name ? S.session.name.split(' ')[0] : 'Dan') + ' from Dan Sells in Sidcup. I have picked out some cars in stock I think you will like. Have a quick swipe through them here: ' + r.url;
            var wu = 'https://wa.me/' + (num.length >= 11 ? num : '') + '?text=' + encodeURIComponent(text); if (waWin) { try { waWin.opener = null; } catch (e) {} waWin.location.href = wu; } else platform.openExternal(wu); track('swipe_link_whatsapp'); }); }).catch(function (err) { if (waWin) waWin.close(); toast(plainErr(err)); }); return; }
      if (act === 'applyupd' || act === 'dismissupd') { store.customers().then(function (l) { var cc = l.find(function (x) { return x.id === id; }); if (!cc) return; var pr = (cc.guest_update && cc.guest_update.proposed) || {};
          var patch = Object.assign({}, cc, { guest_update: null }); if (act === 'applyupd') { if (pr.phone) patch.phone = pr.phone; if (pr.email) patch.email = pr.email; }
          S.cust = cc; return store.saveCustomer(patch).then(function () { toast(act === 'applyupd' ? 'New details applied' : 'Dismissed'); showTeam(); }); }).catch(function (err) { toast(plainErr(err)); }); return; }
      if (act === 'crd') { store.customers().then(function (l) { var cc = l.find(function (x) { return x.id === id; }); if (cc && window.ctCrd) window.ctCrd.open(cc, S.session); track('crd_print_open'); }).catch(function (err) { toast(plainErr(err)); }); return; }
      if (act === 'consent') { setActing(id).then(function () { go('profile'); setTimeout(function () { var b = $('#consentBox'); if (b) b.scrollIntoView({ block: 'center' }); }, 400); }); return; }
      if (act === 'stock') { store.customers().then(function (l) { var cc = l.find(function (x) { return x.id === id; }); if (cc) askStock(cc); }); return; }
      if (act === 'reopen') { store.setClosed(id, false).then(function () { toast('Customer reopened'); showTeam(); }).catch(function (err) { toast(plainErr(err)); }); return; }
      setActing(id).then(function () {
        if (act === 'swipe') go('discover'); else if (act === 'matches') go('matches'); else if (act === 'edit') go('profile');
        else if (act === 'bought') store.purchases(id).then(function (ps) { S.editPurchase = ps.filter(function (x) { return !x.cancelled; })[0] || null; go('bought'); });
        else if (act === 'resume') store.markDealt(id, null).then(function () { toast('Alerts back on for ' + (S.cust.name || 'this customer')); showTeam(); }).catch(function (err) { toast(plainErr(err)); });
        else if (act === 'claim') { if (!consentOK(S.cust)) { toast(NO_CONSENT); return; } if (!LIVE) { toast('Demo mode: the claim email is sent once the backend is connected'); return; }
          sb.from('customer_claims').insert({ customer_id: id, email: S.cust.email, created_by: sbUser.id }).select().single().then(function (r) { if (r.error) throw r.error;
            return sb.auth.signInWithOtp({ email: S.cust.email, options: { emailRedirectTo: APP_URL + '?claim=' + r.data.id } }); }).then(function () { toast('Claim link sent to ' + S.cust.email); }).catch(function () { toast('That did not send'); }); }
      }); });
  }
  function showInvites() { store.invites().then(function (l) { $('#invList').innerHTML = l.map(function (i) { return '<div class="ct-c"><h3>' + esc(i.name) + '</h3><p>' + esc(i.email) + ' \u00b7 WhatsApp ' + esc(i.whatsapp) + '</p><p><span class="ct-pill' + (i.accepted_at ? '' : ' hot') + '">' + (i.accepted_at ? 'Signed in' : 'Invited, waiting') + '</span></p></div>'; }).join(''); }); }
  function initInvites() { $('#inviteForm').addEventListener('submit', function (e) { e.preventDefault(); var el = e.target.elements, msg = $('#invMsg');
    var inv = { name: el.name.value.trim(), email: el.email.value.trim().toLowerCase(), whatsapp: el.whatsapp.value.replace(/\D/g, '').replace(/^0/, '44') };
    var f = e.target, btn = $('button[type=submit]', f); if (btn.disabled) return; clearErrs(f); banner(f, ''); msg.textContent = ''; $('#invShare').hidden = true;
    var bad = [];
    if (!inv.name) bad.push(fieldErr(f, 'name', 'Add their name.'));
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(inv.email)) bad.push(fieldErr(f, 'email', 'Add the email they will sign in with.'));
    if (inv.whatsapp.length < 11) bad.push(fieldErr(f, 'whatsapp', 'Add their full mobile number, for example 07700 900000.'));
    bad = bad.filter(Boolean); if (bad.length) { bad[0].focus(); return; }
    busy(btn, true, 'Inviting...');
    var prior = store.findProfile ? store.findProfile(inv.email) : Promise.resolve(null);
    prior.then(function (p) { return store.invite(inv).then(function () { return p; }); }).then(function (p) { busy(btn, false);
        var already = p && p.role === 'customer';
        banner(f, LIVE ? 'Invite saved for ' + inv.name + '. No email is sent, so send them the message below.' + (already ? ' Note: ' + inv.email + ' has already signed in once as a customer, so ask Dan to switch their role to staff.' : '') : 'Saved in demo mode. No email is sent.', true);
        shareInvite(inv); f.reset(); showInvites(); toast('Invite saved'); track('staff_invited'); })
      .catch(function (err) { busy(btn, false); console.warn('invite', err); banner(f, plainErr(err)); }); }); }
  function shareInvite(inv) { var link = location.origin + '/swipe-drive/';
    var text = 'Hi ' + inv.name.split(' ')[0] + ', I have added you to Dan Sells Finder. Open ' + link + ' and sign in with ' + inv.email + ' (that exact email). You will get a sign in link and code by email, and you will see your customers once you are in. Dan';
    var box = $('#invShare'); box.hidden = false; $('#invShareText').textContent = text;
    $('#invWa').href = 'https://wa.me/' + inv.whatsapp + '?text=' + encodeURIComponent(text);
    $('#invCopy').onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast('Invite message copied'); }, function () {
      var r = document.createRange(); r.selectNodeContents($('#invShareText')); var s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('Message selected, copy it'); }); }; }

  /* ---------------- install ---------------- */
  function installInfo() {
    var el = $('#installInfo');
    if (platform.standalone) { el.innerHTML = '<p class="ct-sub">You are using the app. Nice.</p>'; return; }
    if (platform.ios) { el.innerHTML = '<p class="ct-sub">Add Dan Sells Finder to your Home Screen to use it like an app and get alerts.</p><button class="ct-btn ct-btn-ghost" type="button" id="iosOpen">Show me how</button>'; $('#iosOpen').onclick = function () { $('#iosGuide').hidden = false; track('ios_guide_open'); }; return; }
    el.innerHTML = '<button class="ct-btn" type="button" id="instNow">Install the app</button><div id="installHelp" class="ct-sub" role="status" aria-live="polite"></div>';
    $('#instNow').onclick = doInstall;
  }
  /* No install prompt from the browser (desktop, iOS, already dismissed): say how to do it by hand */
  function installHelp() {
    var android = /android/i.test(navigator.userAgent);
    var html = platform.ios ? 'On iPhone or iPad: tap the Share button in Safari, then Add to Home Screen.'
      : android ? 'On Android: open the browser menu (the three dots), then tap Install app or Add to Home screen.'
      : 'On a computer: click the install icon at the right of the address bar in Chrome or Edge, or open the browser menu and choose Install Dan Sells Finder. In Safari on a Mac choose File, then Add to Dock.';
    if (platform.ios) { $('#iosGuide').hidden = false; return; }
    function show() { var h = $('#installHelp'); if (h && h.offsetParent !== null) { h.innerHTML = '<p>' + esc(html) + '</p>'; h.scrollIntoView({ block: 'center' }); } else toast(platform.ios || /android/i.test(navigator.userAgent) ? html : 'Click the install icon in the address bar, or open the browser menu and choose Install Dan Sells Finder.'); }
    if ($('[data-screen=me]').hidden && S.session) { go('me'); setTimeout(show, 50); } else show(); track('install_help'); }
  function doInstall() { var p = platform.deferredInstall; if (!p) { installHelp(); return; } platform.deferredInstall = null;
    var shown; try { shown = p.prompt(); } catch (err) { console.warn('install prompt', err); installHelp(); return; }
    if (shown && shown.catch) shown.catch(function (err) { console.warn('install prompt', err); installHelp(); });
    p.userChoice.then(function (c) { track('install_' + c.outcome); platform.deferredInstall = null; $('#installBtn').hidden = true; installInfo(); }); }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); platform.deferredInstall = e; $('#installBtn').hidden = false; });
  window.addEventListener('appinstalled', function () { track('installed'); $('#installBtn').hidden = true; });
  $('#installBtn').addEventListener('click', doInstall);
  /* The Add to Home Screen guide only comes up once a customer's profile is saved (never over the profile form, the sign in or a guest's first look) */
  function iosReady() { var h = (location.hash || '').slice(1), staff = S.session && S.session.role !== 'customer';
    return !!(S.session && !isGuest() && (staff || (S.cust && S.cust.id && S.cust.name && S.cust.updated_at)) && ['profile', 'signin', 'start', ''].indexOf(h) === -1 && !openOverlays().length); }
  function iosNudge() { if (!platform.ios || platform.standalone || sessionStorage.getItem('ctIosSeen') || !iosReady()) return;
    setTimeout(function () { if (!iosReady() || sessionStorage.getItem('ctIosSeen')) return; sessionStorage.setItem('ctIosSeen', '1'); $('#iosGuide').hidden = false; track('ios_guide_auto'); }, 1800); }

  /* ---------------- guest: browse first, no account ----------------
     A public visitor answers three questions and swipes real cars straight away. Everything stays on this device
     (sd_guest_v1) until they choose to leave a name and a mobile or email, which is asked only when they like or
     match a car, or tap test drive, WhatsApp, Buy or Send. Their details then go to Dan alone (Formspree email, and
     the funnel-lead function creates their Dan Sells Finder record with Dan as owner). If they later sign in, their
     answers, consent and swipes are carried into the new account (guestCarry). Nothing here writes to the database
     directly: a guest has no sign in. */
  var GK = 'sd_guest_v1';
  var CONSENT_GUEST = 'I agree that SwipeToDrive can contact me by WhatsApp, phone call, email or app notification about the cars I like, and when a car that matches my answers comes into stock. I can stop at any time by replying STOP on WhatsApp, or in SwipeToDrive under Me.';
  function gDb() { try { return JSON.parse(localStorage.getItem(GK)) || {}; } catch (e) { return {}; } }
  function gPut(d) { try { localStorage.setItem(GK, JSON.stringify(d)); } catch (e) { toast('This phone is out of storage space'); } }
  function gContact() { return gDb().contact || null; }
  function isGuest() { return !!(S.session && S.session.guest); }
  var guestStore = {
    mode: 'guest',
    session: function () { return Promise.resolve(null); },
    lastVisit: function () { return Promise.resolve(null); }, setLastVisit: function () { return Promise.resolve(); },
    customers: function () { var d = gDb(); return Promise.resolve(d.cust ? [d.cust] : []); },
    saveCustomer: function (c) { var d = gDb(); c = safePrefs(Object.assign({}, c), d.cust || null); c.id = 'guest'; c.owner_staff_id = null; c.user_id = null; c.updated_at = new Date().toISOString(); d.cust = c; gPut(d); return Promise.resolve(c); },
    swipes: function () { return Promise.resolve(gDb().swipes || {}); },
    setSwipe: function (cid, reg, liked, extra) { var d = gDb(); d.swipes = d.swipes || {}; d.swipes[reg] = Object.assign({ liked: liked, at: Date.now() }, extra || {}); gPut(d); return Promise.resolve(); },
    unswipe: function (cid, reg, prev) { var d = gDb(); d.swipes = d.swipes || {}; if (prev) d.swipes[reg] = prev; else delete d.swipes[reg]; gPut(d); return Promise.resolve(); },
    purchases: function () { return Promise.resolve([]); },
    owner: function () { return Promise.resolve(null); },
    buyRequest: function (r) { var d = gDb(); r.id = uuid(); r.created_at = new Date().toISOString(); (d.buys = d.buys || []).push(r); gPut(d); return Promise.resolve(r); },
    notifyBuy: function () { return Promise.resolve({ ok: false, reason: 'guest' }); },
    alertRequest: function (r) { var d = gDb(); (d.alerts = d.alerts || []).push(r); gPut(d); return Promise.resolve(r); },
    notify: function () { return Promise.resolve('off'); }, setNotify: function () { return Promise.resolve(); },
    emailOn: function () { return false; }, setEmailOn: function () { return Promise.resolve(); }, savePush: function () { return Promise.resolve(false); },
    signOut: function () { return Promise.resolve(); }
  };
  /* anything a guest does that needs the real store (sign in, the emailed link) goes straight to it */
  (function () { var real = LIVE ? supa : demo; Object.keys(real).forEach(function (k) { if (!(k in guestStore) && typeof real[k] === 'function') guestStore[k] = function () { return real[k].apply(real, arguments); }; }); })();
  function startGuest(cust) {
    store = guestStore; S.session = { uid: 'guest', role: 'customer', guest: true, email: '', name: '' }; S.owner = null; S.undo = [];
    return guestStore.saveCustomer(cust).then(function (saved) { S.cust = saved; return guestStore.swipes(); }).then(function (sw) { S.swipes = sw; S.deck = []; S.relax = null; badge(); });
  }
  /* ---------------- first open: 15 free swipes, then Revvy ----------------
     A new visitor taps Start swiping and swipes with open defaults (guest-free.js). No questions and no contact ask
     during the free swipes. After the 15th Revvy flies in; "Maybe later" keeps them swiping and Revvy asks once more
     15 swipes later, then never again on its own (Me keeps a "Tell Revvy what you like" button). */
  var F = window.ctFree;
  function freeOn() { return isGuest() && F.pending({ cust: S.cust }); }
  function freeData() { var d = gDb(); return { cust: S.cust, swipes: S.swipes, free: d.free }; }
  function startFree() { var d = gDb(), c = d.cust || F.freeCust(); track('guest_free_start', { returning: !!d.cust });
    return startGuest(c).then(function () { go('discover'); }); }
  /* during the free swipes the learning bar takes the place of the Chat to Revvy row, so the deck keeps its height */
  function paintFree() { var bar = $('#freeBar'); if (!bar) return; var p = isGuest() ? F.progress(freeData()) : null; bar.hidden = !p; document.body.classList.toggle('ct-free-on', !!p); if (!p) return;
    $('#freeN').textContent = p.n + ' / ' + p.of; $('#freeLine').style.transform = 'scaleX(' + (p.n / p.of).toFixed(3) + ')'; }
  var freeTimer = null;
  function freeCheck() { if (!isGuest() || !F.shouldPrompt(freeData())) return; clearTimeout(freeTimer);
    var tries = 0; (function wait() { freeTimer = setTimeout(function () {
      if ((location.hash || '') !== '#discover' || !F.shouldPrompt(freeData())) return;
      if ((openOverlays().length || !$('#askSheet').hidden) && ++tries < 60) return wait();   /* after the match pop up or a car sheet closes */
      revvyIn(); }, tries ? 700 : 520); })(); }
  function revvyIn() { var o = $('#revvyPrompt'), d = gDb(), fd = freeData(), n = F.count(fd), likes = F.likes(fd), again = F.state(fd).shown > 0;
    d.free = F.markShown({ free: d.free, swipes: S.swipes, cust: S.cust }).free; gPut(d); paintFree();
    var bot = $('#rvpBot'); if (bot && window.RevvyChar && !$('.rvc', bot)) bot.appendChild(window.RevvyChar.make('rvc-rvp'));
    $('#rvpK').textContent = n + ' cars swiped';
    $('#rvpTitle').textContent = again ? 'Still swiping? Love it.' : 'You\u2019ve got taste.';
    $('#rvpP').textContent = again ? 'Three quick questions and I\u2019ll only show you the cars you\u2019ll actually love. I won\u2019t ask again.' : 'Let\u2019s learn a little more about you so I only show you the cars you\u2019ll actually love.';
    $('#rvpStats').innerHTML = '<span><b>' + likes + '</b> liked</span><span><b>' + (n - likes) + '</b> passed</span><span><b>3</b> questions</span>';
    o.classList.remove('is-in'); o.hidden = false; void o.offsetWidth; o.classList.add('is-in');
    var rv = $('.rvc', bot); if (rv && window.RevvyChar) { window.RevvyChar.setEl(rv, 'idle'); setTimeout(function () { window.RevvyChar.setEl(rv, 'wink', 1600); }, reduced() ? 0 : 900); }
    platform.haptic([12, 40, 12]);
    setTimeout(function () { try { $('#rvpGo').focus({ preventScroll: true }); } catch (e) {} }, 300);
    track('revvy_prompt', { swipes: n, likes: likes, again: again }); }
  /* a quick second tap on a Revvy button must not land on the card or the swipe buttons underneath */
  function revvyOut() { var o = $('#revvyPrompt'); o.classList.remove('is-in'); o.hidden = true; S.shieldUntil = performance.now() + 450; }
  function shielded() { return performance.now() < (S.shieldUntil || 0); }
  function initFree() { var o = $('#revvyPrompt'); if (!o) return;
    $('#rvpGo').addEventListener('click', function () { revvyOut(); S.freeFrom = 'revvy'; track('revvy_prompt_go', { swipes: F.count(freeData()) }); go('start'); });
    $$('[data-rvp-later]', o).forEach(function (b) { b.addEventListener('click', function () { var d = gDb(); d.free = F.skip({ free: d.free, swipes: S.swipes, cust: S.cust }).free; gPut(d);
      revvyOut(); var last = F.lastPrompt({ free: d.free }); toast(last ? 'No problem. Tell Revvy what you like any time from Me.' : 'No problem. Keep swiping.'); track('revvy_prompt_later', { swipes: F.count(freeData()), last: last }); }); });
    $('#rvpSignin').addEventListener('click', function () { revvyOut(); track('revvy_prompt_signin'); }); }

  /* the three questions */
  var WIZ_SAY = ['Hi, I\u2019m Revvy. Start swiping straight away, no account and no questions. I learn your taste as you go.', 'First, how would you like to pay? A rough figure is fine, or leave it blank.',
    'Any shape or fuel in mind? Tap twice on a shape to only see that one.', 'Last one. Brand new, used, or either?'];
  function wizStep(n) { var f = $('#startForm'); $$('.ct-wiz-step', f).forEach(function (st) { st.hidden = +st.getAttribute('data-step') !== n; });
    $('.ct-start-hero').hidden = n > 0; $('#wizSay').textContent = (S.wizSay && S.wizSay[n]) || WIZ_SAY[n] || ''; var rv = $('#wizRevvy .rvc'); if (rv && window.RevvyChar) window.RevvyChar.setEl(rv, n ? 'wink' : 'idle', 1400);
    if (n) { try { f.scrollIntoView({ block: 'start' }); } catch (e) {} } track('guest_step', { step: n }); }
  function showStart() { var f = $('#startForm'), c = (isGuest() && S.cust) || gDb().cust || {};
    var rv = $('#wizRevvy'); if (rv && window.RevvyChar && !$('.rvc', rv)) rv.insertBefore(window.RevvyChar.make('rvc-lg rvc-wiz'), rv.firstChild);
    /* a guest who swiped freely and has not answered yet: their likes pencil in shape, fuel and new or used */
    var h = F.pending({ cust: c }) ? F.hints({ swipes: S.swipes }, byReg) : null; S.wizSay = null;
    if (h) { c = Object.assign({}, c, { body: h.body || c.body, fuel: h.fuel.length ? h.fuel.join(',') : c.fuel, new_used: h.new_used || c.new_used });
      S.wizSay = { 1: 'You liked ' + h.likes + ' cars. Now, how would you like to pay? A rough figure is fine, or leave it blank.', 2: 'I have pencilled in what the cars you liked have in common. Tap to change anything.' }; }
    else if (F.pending({ cust: c })) S.wizSay = { 1: 'Three quick questions. First, how would you like to pay? A rough figure is fine, or leave it blank.' };
    setChoice(f, 'budget_type', c.budget_type || 'monthly'); f.elements.monthly_gbp.value = c.monthly_gbp || ''; f.elements.cash_gbp.value = c.cash_gbp || '';
    setBody('#wizBody', c.body, M.bodyMust(c)); var fl = M.fuelList ? M.fuelList(c.fuel) : []; setChoice(f, 'fuel', fl.length ? fl : ['open']); setChoice(f, 'new_used', c.new_used || 'both');
    showDeps(f); wizStep(isGuest() ? 1 : 0); }
  function initStart() { var f = $('#startForm'); if (!f) return; bindChoice(f); bindBody($('#wizBody'));
    f.addEventListener('click', function (e) { var b = e.target.closest('[data-wiz-go]'); if (b) wizStep(+b.getAttribute('data-wiz-go'));
      if (e.target.closest('[data-free-go]')) startFree(); });
    f.addEventListener('submit', function (e) { e.preventDefault(); var el = f.elements, old = gDb().cust || {}, bv = bodyVal('#wizBody'), fuel = [].concat(choice(f, 'fuel') || []).filter(function (x) { return x !== 'open'; });
      var num = function (v) { v = Math.round(+v); return v > 0 ? v : null; };
      var c = Object.assign({}, old, { budget_type: choice(f, 'budget_type') || 'monthly', monthly_gbp: num(el.monthly_gbp.value), cash_gbp: num(el.cash_gbp.value), body: bv.body, body_must: bv.must,
        fuel: fuel.join(',') || 'open', fuel_must: [], new_used: choice(f, 'new_used') || 'both', annual_mileage: old.annual_mileage || 8000 });
      c.desk = Object.assign({}, old.desk || {}, { lead_source: 'swipetodrive-guest', body_must: bv.must || undefined }); delete c.desk.prefs_pending;
      var ct = gContact(); if (ct) { c.name = ct.name; c.phone = ct.phone || null; c.email = ct.email || null; }
      var fromRevvy = S.freeFrom === 'revvy', wasFree = F.pending({ cust: old }); S.freeFrom = null; S.wizSay = null;
      startGuest(c).then(function () { if (wasFree) { var d = gDb(); F.finish(d); gPut(d); }
        track('guest_start', { budget: c.budget_type, body: c.body, must: !!c.body_must, fuel: c.fuel, new_used: c.new_used, after_free: wasFree ? F.count({ swipes: S.swipes }) : 0 }); go('discover');
        if (wasFree && !(fromRevvy && !gContact())) setTimeout(function () { toast('Revvy has tuned your deck to your answers'); }, 350);   /* the save step says it instead */
        /* then the save or sign up step, once, and only for someone who came from Revvy's prompt and has not left details */
        if (fromRevvy && !gContact()) setTimeout(function () { if (isGuest() && !gContact() && (location.hash || '') === '#discover' && !openOverlays().length) { S.askedLike = true; askContact({ why: 'revvy' }); } }, 1500); }); });
  }
  /* guest "Me": what they told us, save details, sign in, forget */
  function showGuestMe() { var c = S.cust || {}, ct = gContact();
    $('#gmTitle').textContent = ct ? 'Hi ' + String(ct.name).split(' ')[0] : 'You are browsing as a guest';
    $('#gmSub').textContent = ct ? 'We have your details and the cars you like. Your swipes are saved on this phone.' : 'Your answers and swipes are saved on this phone only.';
    var money = c.budget_type === 'cash' ? (c.cash_gbp ? 'Cash, up to ' + M.gbp(c.cash_gbp) : 'Cash') : (c.monthly_gbp ? 'Monthly, up to ' + M.gbp(c.monthly_gbp) + ' a month' : 'Monthly');
    if (F.pending({ cust: c })) { $('#gmSummary').innerHTML = '<p>You have not told Revvy what you are after yet, so you are seeing a bit of everything.</p><p><b>Cars you like:</b> ' + liked().length + ' of ' + F.count({ swipes: S.swipes }) + ' swiped</p><button type="button" class="ct-btn" data-free-ask>Tell Revvy what you like</button>'; }
    else $('#gmSummary').innerHTML = '<p><b>Budget:</b> ' + esc(money) + '</p><p><b>Shape:</b> ' + esc(!c.body || c.body === 'any' ? 'Any' : c.body + (M.bodyMust(c) ? ', must have' : '')) + '</p><p><b>Fuel:</b> ' + esc(fuelText(c)) + '</p><p><b>New or used:</b> ' + esc(c.new_used === 'new' ? 'Brand new' : c.new_used === 'used' ? 'Used' : 'Either') + '</p><p><b>Cars you like:</b> ' + liked().length + '</p>';
    $('#gmSave').textContent = ct ? 'Update my details' : 'Save my details'; }
  function initGuestMe() {
    $('#gmSave').addEventListener('click', function () { askContact({ why: 'save' }); });
    $('#gmSummary').addEventListener('click', function (e) { if (e.target.closest('[data-free-ask]')) { S.freeFrom = 'me'; go('start'); } });
    $('#gmForget').addEventListener('click', function () { if (!window.confirm('Clear your answers and swipes from this phone?')) return; try { localStorage.removeItem(GK); } catch (e) {} S.session = S.cust = null; S.swipes = {}; S.deck = []; store = LIVE ? supa : demo; track('guest_forget'); go('start'); });
  }
  /* The contact ask */
  var ASK_COPY = {
    like: ['Save this car', 'Leave your name and a mobile or email, and we will hold onto the cars you like and get back to you.'],
    match: ['It\u2019s a match. Save it', 'Leave your name and a mobile or email, and we will check it is still here and get back to you.'],
    td: ['Book a test drive', 'So we know who is coming, leave your name and a mobile or email first.'],
    wa: ['Message us on WhatsApp', 'Leave your name and a mobile or email so we can match your message to the cars you like.'],
    buy: ['Ask us about this car', 'Leave your name and a mobile or email and we will get back to you about it.'],
    send: ['Send us your cars', 'Leave your name and a mobile or email and we will get back to you about them.'],
    notify: ['Hear when one comes in', 'Leave your name and a mobile or email and we will tell you when a car that fits arrives.'],
    save: ['Save your details', 'Leave your name and a mobile or email so we can help you find the right car.'],
    revvy: ['Your deck is tuned', 'Want to keep your picks? Leave your name and a mobile or email and your answers and swipes are kept for you, on any phone.']
  };
  var askOpts = null;
  function askContact(o) { askOpts = o || { why: 'save' }; var sh = $('#askSheet'), f = $('#askForm'), ct = gContact() || {}, cp = ASK_COPY[askOpts.why] || ASK_COPY.save, car = askOpts.car;
    $('#askTitle').textContent = cp[0]; $('#askWhy').textContent = cp[1]; $('#askConsentText').textContent = CONSENT_GUEST;
    $('#askCar').hidden = !car; if (car) $('#askCar').innerHTML = (car.image ? '<img src="' + esc(car.image) + '" alt="" width="72" height="54">' : '') + '<div><b>' + esc(car.model) + '</b><span>' + esc([car.kind === 'new' ? '' : car.price, car.kind === 'used' ? car.year : ''].filter(Boolean).join(', ')) + '</span></div>';
    f.hidden = false; $('#askDone').hidden = true; f.elements.name.value = ct.name || ''; f.elements.phone.value = ct.phone || ''; f.elements.email.value = ct.email || ''; $('#askConsent').checked = !!ct.consent_at; $('#askMsg').textContent = ''; clearErrs(f);
    var rv = $('#askRv'); if (rv && window.RevvyChar && !$('.rvc', rv)) rv.appendChild(window.RevvyChar.make()); if (rv && window.RevvyChar && $('.rvc', rv)) window.RevvyChar.setEl($('.rvc', rv), 'wink', 1400);
    closeOverlay($('#matchModal')); sh.hidden = false; try { f.elements.name.focus({ preventScroll: true }); } catch (e) {} track('guest_ask', { why: askOpts.why }); }
  function closeAsk() { $('#askSheet').hidden = true; askOpts = null; }
  function phoneUK07(p) { var d = String(p || '').replace(/[^\d+]/g, '').replace(/^\+?44/, '0').replace(/^00/, ''); return /^07\d{9}$/.test(d) ? d : null; }
  function guestAnswers(c) { return { pay: c.budget_type, mo: c.monthly_gbp || undefined, cash: c.cash_gbp || undefined, fuel: M.fuelList ? M.fuelList(c.fuel) : [], body: c.body && c.body !== 'any' ? [c.body] : [], body_must: !!M.bodyMust(c), interest: c.new_used }; }
  /* the lead: an email to Dan (Formspree) and Dan's SwipeToDrive record (funnel-lead). Either one landing is a success. */
  function guestLead(ct, o) {
    var c = S.cust || {}, L = liked(), car = o && o.car, lead = 'STD-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    var body = { _subject: 'Dan Sells Finder guest: ' + ct.name + ' (' + L.length + ' liked)' + (car ? ', ' + car.model : ''), form_page: 'swipe-drive-guest', lead_id: lead, name: ct.name, phone: ct.phone || '', email: ct.email || '',
      reason: { like: 'Liked a car', match: 'Matched a car', td: 'Tapped Book a test drive', wa: 'Tapped WhatsApp', buy: 'Asked about a car', send: 'Sent their cars', notify: 'Asked to hear when one comes in', save: 'Saved their details', revvy: 'Saved after Revvy\u2019s questions' }[(o && o.why) || 'save'],
      car: car ? tdText(car) : '', budget: F.pending({ cust: c }) ? 'Not answered yet (browsing freely)' : c.budget_type === 'cash' ? 'Cash' + (c.cash_gbp ? ' up to \u00a3' + c.cash_gbp : '') : 'Monthly' + (c.monthly_gbp ? ' up to \u00a3' + c.monthly_gbp : ''),
      body_or_size: (c.body || 'any') + (M.bodyMust(c) ? ' (must have)' : ''), fuel: fuelText(c), new_or_used: c.new_used || 'both',
      liked_cars: L.map(function (x) { return x.model + (brandNew(x) ? ' (new' + (x.order_number ? ', order ' + x.order_number : '') + ')' : ' ' + x.reg + ' ' + (x.price || '')); }).join(' | ') || 'None yet',
      consent: ct.consent_text, consent_at: ct.consent_at, owner_staff_name: 'Dan', submitted_by: 'guest', app_mode: LIVE ? 'live' : 'demo' };
    if (!LIVE) return Promise.resolve({ ok: true, demo: true, body: body });   /* demo and tests: nothing leaves the device */
    var fs = fetch(CFG.FORMSPREE, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.ok; }).catch(function () { return false; });
    var fl = fetch(CFG.SUPABASE_URL + '/functions/v1/funnel-lead', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'swipetodrive-guest', name: ct.name, phone: ct.phone || '', email: ct.email || '', alert_consent: true, answers: guestAnswers(c),
        likes: Object.keys(S.swipes).filter(function (r) { return S.swipes[r].liked; }).slice(0, 60).map(function (r) { return { reg: r, shortlisted: !!S.swipes[r].shortlisted }; }) }) })
      .then(function (r) { return r.json().catch(function () { return {}; }); }).then(function (j) { if (j && j.ref) { var d = gDb(); d.claim = j.ref; gPut(d); } return !!(j && j.ok); }).catch(function () { return false; });
    return Promise.all([fs, fl]).then(function (r) { track('generate_lead', { form_page: 'swipe-drive-guest', why: (o && o.why) || 'save' }); return { ok: r[0] || r[1], email: r[0], record: r[1] }; });
  }
  function askNext(o) { var car = o && o.car, n = $('#askNext'); n.innerHTML = '';
    var link = function (cls, href, text) { var a = document.createElement('a'); a.className = 'ct-btn ct-btn-big ' + cls; a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = text; a.addEventListener('click', function () { setTimeout(closeAsk, 300); }); n.appendChild(a); };
    if (o && o.why === 'td' && car) link('ct-td', tdHref(car), 'Book the test drive');
    else if (o && (o.why === 'wa' || o.why === 'buy' || o.why === 'match') && car) link('ct-wa', car.kind === 'new' ? askModelWa(car) : carWa(car), 'Open WhatsApp');
    else if (o && o.href) link(/wa\.me/.test(o.href) ? 'ct-wa' : '', o.href, /wa\.me/.test(o.href) ? 'Open WhatsApp' : 'Carry on');
    n.hidden = !n.children.length; }
  function initAsk() { var f = $('#askForm'); if (!f) return;
    $$('[data-ask-x]').forEach(function (b) { b.addEventListener('click', closeAsk); });
    $('#askSheet').addEventListener('click', function (e) { if (e.target.id === 'askSheet') closeAsk(); });
    f.addEventListener('submit', function (e) { e.preventDefault(); var el = f.elements, bad = [], btn = $('#askGo'); if (btn.disabled) return; clearErrs(f); $('#askMsg').textContent = '';
      if (el._gotcha.value) { closeAsk(); return; }
      var name = el.name.value.trim(), ph = el.phone.value.trim(), em = el.email.value.trim();
      if (!name || name.length > 40 || /[<>@]/.test(name)) bad.push(fieldErr(f, 'name', 'Add your name.'));
      if (ph && !phoneUK07(ph)) bad.push(fieldErr(f, 'phone', 'Please use a UK mobile starting 07 or +447.'));
      if (em && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(em)) bad.push(fieldErr(f, 'email', 'That email does not look right.'));
      if (!ph && !em) bad.push(fieldErr(f, 'phone', 'Add a mobile or an email, so we can reply.'));
      if (!$('#askConsent').checked) bad.push(fieldErr(f, $('#askConsent'), 'Tick to agree, so we can get back to you.'));
      bad = bad.filter(Boolean); if (bad.length) { bad[0].focus(); return; }
      var ct = { name: name, phone: phoneUK07(ph) || '', email: em.toLowerCase(), consent_at: new Date().toISOString(), consent_text: CONSENT_GUEST }, o = askOpts || { why: 'save' };
      busy(btn, true, 'Sending...');
      guestLead(ct, o).then(function (r) { busy(btn, false);
        if (!r.ok) { $('#askMsg').textContent = 'That did not send. Check your signal and try again, or WhatsApp us on 07827 138197.'; return; }
        var d = gDb(); d.contact = ct; d.lead_at = ct.consent_at; if (d.cust) { d.cust.name = ct.name; d.cust.phone = ct.phone || null; d.cust.email = ct.email || null; d.cust.comms_consent_at = ct.consent_at; d.cust.comms_consent_text = ct.consent_text; } gPut(d);
        if (S.cust) { S.cust = d.cust || S.cust; }
        $('#askDoneT').textContent = 'Thanks, ' + name.split(' ')[0];
        $('#askDoneP').textContent = o.why === 'notify' ? 'We have your details and will tell you when a car that fits comes in.' : 'We have your details and the cars you like, and will be in touch, usually the same day.';
        askNext(o); $('#askAcct').hidden = !(LIVE && ct.email); $('#askLinkMsg').textContent = '';
        f.hidden = true; $('#askDone').hidden = false;
        var rv = $('#askRv .rvc'); if (rv && window.RevvyChar) window.RevvyChar.setEl(rv, 'thumbs', 2400);
        if (o.why === 'send') { $('#sendMsg').className = 'ct-msg ok'; $('#sendMsg').textContent = 'Sent. We will be in touch, usually the same day.'; }
        if (o.why === 'notify') { $('#notifyMsg').className = 'ct-msg ok'; $('#notifyMsg').textContent = 'Done. We will tell you when a car like this comes in.'; }
        track('guest_contact', { why: o.why, phone: !!ct.phone, email: !!ct.email }); }); });
    $('#askLink').addEventListener('click', function () { var ct = gContact(), m = $('#askLinkMsg'); if (!ct || !ct.email || !LIVE) return; m.className = 'ct-msg'; m.textContent = 'Sending...';
      supa.sendLink(ct.email).then(function () { m.className = 'ct-msg ok'; m.textContent = 'Check your inbox. Open the link on this phone and your swipes come with you.'; track('guest_link_sent'); })
        .catch(function () { m.textContent = 'That did not send. You can sign in later from Me.'; }); });
    /* the gate: test drive, WhatsApp, Buy, Send and Notify ask a guest for their details first */
    document.addEventListener('click', function (e) { if (!isGuest() || gContact()) return; var t = e.target.closest && e.target.closest('#mmTd, #mmWa, a.ct-td, a.ct-wa, a.ct-ask, [data-buy], #sendBtn, #notifyBtn, #mmSave');
      if (!t || t.closest('#askSheet')) return; e.preventDefault(); e.stopImmediatePropagation();
      var car = !$('#matchModal').hidden ? S.matchCar : !$('#sheet').hidden ? S.sheetCar : (t.getAttribute('data-buy') ? byReg(t.getAttribute('data-buy')) : null);
      if (!car) { var art = t.closest('[data-open]'); if (art) car = byReg(art.getAttribute('data-open')); }
      var why = t.id === 'mmSave' ? 'match' : t.matches('#mmTd, a.ct-td') ? 'td' : t.matches('[data-buy]') ? 'buy' : t.id === 'sendBtn' ? 'send' : t.id === 'notifyBtn' ? 'notify' : 'wa';
      askContact({ why: why, car: car, href: t.getAttribute('href') || '' }); }, true);
  }
  /* sign in after browsing as a guest: their answers, consent and swipes join the new (or claimed) record, owned by Dan */
  function guestCarry(sess) { var d = gDb(); if (!sess || sess.role !== 'customer' || (!d.cust && !F.count(d)) || d.carried) return Promise.resolve();
    var g = d.cust || {}, ct = d.contact || {}, noop = function () {};
    return (LIVE && d.claim ? Promise.resolve(supa.claim(d.claim)).then(noop, noop) : Promise.resolve()).then(function () { return store.customers(); }).then(function (list) {
      var ex = list[0] || null, empty = function (v) { return v == null || v === '' || (Array.isArray(v) && !v.length); };
      /* answers fill only what the account has not set; a guest who never answered brings swipes but no answers */
      var row = F.carryPrefs(ex || {}, g || {});
      S.cust = ex;
      if (empty(row.name) && (ct.name || g.name)) row.name = ct.name || g.name; if (empty(row.phone) && ct.phone) row.phone = ct.phone;
      if (ct.consent_at && !row.comms_consent_at) { row.comms_consent_at = ct.consent_at; row.comms_consent_text = ct.consent_text; }
      return store.saveCustomer(row).catch(function (err) { if (!/comms_consent/.test(String((err && (err.message || err.details)) || ''))) throw err; var r2 = Object.assign({}, row); delete r2.comms_consent_at; delete r2.comms_consent_text; return store.saveCustomer(r2); });
    }).then(function (saved) { S.cust = saved; var sw = d.swipes || {};
      /* every guest swipe, like and pass, that the account does not already have; the account's own swipes are never changed */
      return store.swipes(saved.id).then(function (have) { return Promise.all(F.carrySwipes(sw, have).map(function (x) { return store.setSwipe(saved.id, x.reg, x.liked, x.extra).catch(noop); })); }); })
      .then(function () { try { localStorage.removeItem(GK); } catch (e) {} track('guest_carried', { swipes: F.count(d), likes: F.likes(d), free: F.pending(d) }); setTimeout(function () { toast('Your answers and swipes are saved to your account'); }, 900); })
      .catch(function (e) { console.warn('guest carry', e); }); }

  /* ---------------- boot ---------------- */
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(function (r) { window.__ctSW = r.scope; }).catch(function () {});
  initSignin(); initStart(); initFree(); initGuestMe(); initAsk(); initProfile(); initDeck(); initMatches(); initMe(); initBought(); initTeam(); initInvites(); initBuys();
  var dl = platform.deepLink();
  (function () { var a = window.AlertSave && window.AlertSave.get(), el = $('#alertNote'); if (!a || !el) return;
    el.hidden = false; el.textContent = 'One step left. Enter your email to save your alert for the ' + a.model + '. If you are new, you will set a password or use the link we email you.'; })();
  (LIVE ? supa.init() : Promise.resolve())
    .then(function () { if (LIVE) { mountPw(); sb.auth.onAuthStateChange(function (ev) { if (ev === 'PASSWORD_RECOVERY') showRecover(); if (ev === 'SIGNED_IN' && (!S.session || S.session.guest)) supa.session().then(afterSignIn); if (ev === 'SIGNED_OUT') { S.session = S.cust = null; route(); } }); } return loadStock(); })
    .then(function () {
      /* staff 'new today' comes from the arrivals ledger, the same on every device, not from what this browser saw last */
      S.fresh = {}; S.cars.forEach(function (c) { if (c.arrived_days === 0) S.fresh[c.reg] = 1; });
      try { localStorage.removeItem('ctSeenRegs'); } catch (e) {}
      return store.session(); })
    .then(function (sess) { if (sess && LIVE && dl.claim) return supa.claim(dl.claim).then(function () { history.replaceState(null, '', location.pathname); return store.session(); }); return sess; })
    .then(function (sess) { if (sess) { track('sign_in', { method: LIVE ? 'magic_link' : 'demo', role: sess.role }); return afterSignIn(sess); }
      var g = gDb(); if (g.cust && !(window.AlertSave && window.AlertSave.get())) return startGuest(g.cust).then(route);   /* a returning guest carries on where they left off */
      return route(); })
    .then(function () { var l = $('#loader'); if (l) l.hidden = true; })
    .then(iosNudge)
    .catch(function (e) { console.warn('Dan Sells Finder start', e); route(); var l = document.getElementById('loader'); if (l) l.hidden = true; });
  window.ctDebug = { S: S, free: function () { return gDb().free || null; }, get store() { return store; }, /* live: a guest's store until they sign in */ safePrefs: safePrefs, platform: platform, route: route, allModels: allModels, DESK: DESK, colourList: colourList, pool: pool, redeck: function () { S.deck = []; if (location.hash === '#discover') showDeck(); } };
})();
