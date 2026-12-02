/* Follow up tracker core: encryption, scheduling and wording.
   Runs in the browser and in node (tests). Customer details are encrypted on the
   device with a key derived from Dan's passphrase. The passphrase is never stored or sent. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('crypto').webcrypto);
  else root.FollowUps = factory(root.crypto);
})(typeof self !== 'undefined' ? self : this, function (wc) {
  'use strict';
  var subtle = wc.subtle, ITER = 600000, CC = 'Sergio.Garaguso@hedinautomotive.co.uk', WA = 'https://wa.me/447827138197';
  var te = new TextEncoder(), td = new TextDecoder();
  function b64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function unb64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function rand(n) { var a = new Uint8Array(n); wc.getRandomValues(a); return a; }

  /* ---------- crypto ---------- */
  function newSalt() { return b64(rand(16)); }
  function deriveKey(pass, saltB64, iter) {
    if (!pass || pass.length < 12) return Promise.reject(new Error('Passphrase must be at least 12 characters'));
    return subtle.importKey('raw', te.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']).then(function (k) {
      return subtle.deriveKey({ name: 'PBKDF2', salt: unb64(saltB64), iterations: iter || ITER, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function encrypt(key, obj, aad) {
    var iv = rand(12);
    return subtle.encrypt({ name: 'AES-GCM', iv: iv, additionalData: te.encode(aad || 'fu1') }, key, te.encode(JSON.stringify(obj)))
      .then(function (ct) { return { v: 1, iv: b64(iv), ct: b64(ct) }; });
  }
  function decrypt(key, box, aad) {
    return subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv), additionalData: te.encode(aad || 'fu1') }, key, unb64(box.ct))
      .then(function (pt) { return JSON.parse(td.decode(pt)); });
  }
  /* vault check: a known value encrypted once so a wrong passphrase is spotted without touching records */
  function makeVault(pass) { var salt = newSalt(); return deriveKey(pass, salt).then(function (k) { return encrypt(k, { ok: 'dan-sells-followups' }, 'vault').then(function (c) { return { key: k, vault: { salt: salt, iterations: ITER, check_iv: c.iv, check_ct: c.ct } }; }); }); }
  function openVault(pass, v) {
    return deriveKey(pass, v.salt, v.iterations).then(function (k) {
      return decrypt(k, { iv: v.check_iv, ct: v.check_ct }, 'vault').then(function (o) { if (o.ok !== 'dan-sells-followups') throw 0; return k; });
    }).catch(function (e) { throw new Error(e && e.message && /12 characters/.test(e.message) ? e.message : 'That passphrase did not unlock your follow ups'); });
  }

  /* ---------- journey: one per customer, anchored on handover / agreement start ----------
     Default 48 month agreement: congrats at 0, check ins 6 to 30, review at 36, 6 months left at 42, final at 45.
     Other terms scale: check ins every 6 months until term minus 18, review term minus 12, remain term minus 6, final term minus 3. */
  var KINDS = {
    purchase: { label: 'Congratulations on your purchase' }, initial: { label: 'Initial follow up' }, checkin: { label: 'Check in' }, review: { label: 'Agreement review' },
    remain: { label: 'Only 6 months remain' }, final: { label: 'Final follow up' }, kit: { label: 'Keep in touch' }
  };
  function stagesFor(term) { term = +term || 48; if (term < 24 || term > 60) throw new Error('Agreement term must be 24 to 60 months');
    var s = [{ id: 'buy', m: null, kind: 'purchase', label: 'Congratulations on your purchase' },
      { id: 'm0', m: 0, days: 2, kind: 'initial', label: 'Initial follow up (48 hours after collection)' }];
    for (var m = 6; m <= term - 18; m += 6) s.push({ id: 'm' + m, m: m, kind: 'checkin', label: m + ' month check in' });
    s.push({ id: 'm' + (term - 12), m: term - 12, kind: 'review', label: (term - 12) + ' month agreement review' });
    s.push({ id: 'm' + (term - 6), m: term - 6, kind: 'remain', label: 'Only 6 months remain' });
    s.push({ id: 'm' + (term - 3), m: term - 3, kind: 'final', label: 'Final follow up' });
    return s; }
  function iso(d) { return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
  function parse(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) throw new Error('Bad date'); return new Date(Date.UTC(+m[1], m[2] - 1, +m[3])); }
  function addMonths(s, n) { var d = parse(s), y = d.getUTCFullYear(), m = d.getUTCMonth() + n, day = d.getUTCDate();
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return iso(new Date(Date.UTC(y, m, Math.min(day, last)))); }
  function addDays(s, n) { var d = parse(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
  /* planned date of a stage: purchase on the purchase date, everything else from collection (rec.start) */
  function planDate(rec, s) { return s.kind === 'purchase' ? (rec.purchaseDate || rec.start) : addDays(addMonths(rec.start, s.m), s.days || 0); }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 864e5); }
  function stageById(rec, id) { return stagesFor(rec.term).filter(function (s) { return s.id === id; })[0]; }
  /* the stage the customer is waiting on next, or null when the journey is complete */
  function nextStage(rec) { if (rec.path === 'kit') return { id: 'kit' + ((rec.history || []).length), m: null, kind: 'kit', label: 'Keep in touch' };
    var done = {}; (rec.history || []).forEach(function (h) { done[h.stage] = 1; });
    var st = stagesFor(rec.term); for (var i = 0; i < st.length; i++) if (!done[st[i].id]) return st[i]; return null; }
  function dueDate(rec) { var n = nextStage(rec); if (!n) return null;
    if (n.kind === 'kit') { var h = rec.history || []; return h.length ? addMonths(h[h.length - 1].date, 6) : rec.start; }
    return planDate(rec, n); }
  function withDue(rec) { var r = JSON.parse(JSON.stringify(rec)); r.due = dueDate(r); return r; }
  function status(rec, todayIso) { if (rec.stopped) return 'stopped'; if (!rec.due) return 'complete'; var d = daysBetween(todayIso, rec.due);
    return d < 0 ? 'overdue' : d === 0 ? 'due' : d <= 14 ? 'soon' : 'upcoming'; }
  function sortByDue(list) { return list.slice().sort(function (a, b) { return (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : 0; }); }
  function dueNow(list, todayIso) { return sortByDue(list.filter(function (r) { var s = status(r, todayIso); return s === 'due' || s === 'overdue'; })); }
  function markSent(rec, todayIso, variant) { var n = nextStage(rec); if (!n) throw new Error('Journey complete');
    var r = JSON.parse(JSON.stringify(rec)); r.history = (r.history || []).concat([{ stage: n.id, date: todayIso, variant: variant }]); r.lastSent = todayIso; return withDue(r); }
  /* timeline for the customer view: every stage with its planned date and state */
  function timeline(rec, todayIso) { if (rec.path === 'kit') return (rec.history || []).map(function (h) { return { id: h.stage, label: 'Keep in touch', date: h.date, state: 'sent' }; })
      .concat(rec.stopped ? [] : [{ id: 'next', label: 'Keep in touch', date: rec.due, state: status(rec, todayIso) }]);
    var h = {}; (rec.history || []).forEach(function (x) { h[x.stage] = x; }); var nx = nextStage(rec);
    return stagesFor(rec.term).map(function (s) { var x = h[s.id], plan = planDate(rec, s);
      return { id: s.id, m: s.m, kind: s.kind, label: s.label, date: x ? x.date : plan,
        state: x ? (x.skipped ? 'skipped' : 'sent') : rec.stopped ? 'stopped' : nx && nx.id === s.id ? status(rec, todayIso) : 'planned' }; }); }
  /* new record. f.stage lets Dan add someone mid journey: f.stage is the stage being sent now (e.g. m12) on f.sentDate.
     The agreement start is back calculated (sentDate minus stage months) unless f.start is given; earlier stages are marked skipped. */
  function newRecord(f, todayIso) {
    if (!f.firstName || !f.email) throw new Error('First name and email are needed');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) throw new Error('That email address does not look right');
    var term = +f.term || 48, path = f.path === 'kit' ? 'kit' : 'journey', st = stagesFor(term), stage = f.stage || 'buy', sent = f.sentDate || todayIso;
    var r = { id: f.id || b64(rand(9)).replace(/[+/=]/g, 'x'), firstName: f.firstName.trim(), lastName: (f.lastName || '').trim(), email: f.email.trim(),
      phone: (f.phone || '').trim(), car: (f.car || '').trim(), notes: (f.notes || '').trim(), term: term, path: path,
      swipeCustomerId: f.swipeCustomerId || null, products: Array.isArray(f.products) ? f.products.slice() : null, history: [], created: todayIso };
    if (f.progress && typeof f.progress === 'object') r.progress = Object.assign(normProgress(f.progress), { updated_at: f.progress.updated_at || null, updated_by_name: f.progress.updated_by_name || '' });
    if (path === 'kit') { r.start = sent; return withDue(r); }
    var at = st.filter(function (s) { return s.id === stage; })[0]; if (!at) throw new Error('Unknown stage for this agreement term');
    /* start = collection date. Back calculated from the email being sent now unless given. */
    r.start = f.start || (at.kind === 'purchase' ? sent : addDays(addMonths(sent, -at.m), -(at.days || 0)));
    r.purchaseDate = f.purchaseDate || (at.kind === 'purchase' ? sent : null);
    if (r.purchaseDate && r.purchaseDate > r.start) throw new Error('Purchase date must be on or before collection');
    var idx = st.indexOf(at); st.forEach(function (s, i) { if (i < idx) r.history.push({ stage: s.id, date: planDate(r, s), skipped: true }); });
    return withDue(r); }

  /* ---------- wording library: every stage has three versions, always in this order: 0 Short, 1 Medium, 2 Friendly ----------
     Short    1 to 3 lines, WhatsApp friendly.
     Medium   a proper email, about 80 to 140 words. This is the original wording of each stage, lightly extended.
     Friendly warm and chatty in Dan's voice.
     Rules every version keeps: the LAST paragraph is the contact line and the only place {wa} appears (the product section on the
     Congratulations and Initial emails is placed before it, and the WhatsApp version drops it because it is already a WhatsApp); no dashes;
     no prices or offers; the only numbers are {n} and 6. History records the index (0, 1, 2) in rec.history[].variant. */
  var TY = 'https://dan-sells.co.uk/purchase-thankyou.html', REFER = 'https://dan-sells.co.uk/refer.html', REFRESH = 'https://cal.com/danbmwruxley/controls-refresh';
  var STYLES = [{ id: 'short', label: 'Short', hint: 'Quick text' }, { id: 'medium', label: 'Medium', hint: 'Full email' }, { id: 'friendly', label: 'Friendly', hint: 'Warm and chatty' }];
  var W = {
    /* links.html Purchase Thank You: congratulations at the point of purchase with the useful information and FAQs page */
    purchase: [
      { s: 'Congratulations on your {car}, {name}!', p: ['Congratulations on your {car}, and thank you for choosing BMW Ruxley. Useful information and FAQs for you here: {ty}', 'Any questions, WhatsApp me: {wa}'] },
      { s: 'Congratulations on your purchase, {name}!', p: ['Congratulations on your purchase with BMW Ruxley. I am looking forward to getting you into your {car}.', 'Useful information and FAQs, covering everything between now and collection: {ty}', 'The page also shows where your order is up to, so you always know what happens next. I will keep you updated along the way as well, so there should be no surprises between now and collection.', 'Any questions, reply here or WhatsApp me and I will get straight back to you: {wa}'] },
      { s: 'Your new {car}, congratulations!', p: ['Congratulations on the {car}! Great choice, and it has been a pleasure looking after you. I am really looking forward to getting you into it.', 'I have put together a page with useful information and FAQs, so you know what is happening between now and collection. It shows where your order is up to as well, so you do not need to chase me: {ty}', 'I will keep you posted every step of the way. Any questions at all, big or small, just reply here or drop me a WhatsApp: {wa}'] }
    ],
    /* links.html template 10 Initial Follow Up: after collection, second handover offer, BMW survey, referral, coffee.
       The product presentation (product-email.js post handover) is added here. */
    initial: [
      { s: 'How is the {car}, {name}?', p: ['I hope you are enjoying the {car}! BMW will send you a short survey soon. If anything fell short, please tell me first so I can put it right.', 'Fancy a second handover to go over the tech and controls? Book here: {refresh}', 'Any questions, WhatsApp me: {wa}'] },
      { s: 'How is the new BMW? Dan at BMW Ruxley', p: ['Thank you for choosing me for your {car}, I hope you are enjoying it.', 'If any questions have come up, I am here. You can also book a second handover at a time that suits you. It is a chance to go through the tech and controls again at your own pace: {refresh}', 'You will shortly receive a short survey from BMW. It reflects directly on me, so if anything fell short, please tell me first and I will put it right.', 'Reply here or WhatsApp me any time: {wa}'] },
      { s: 'Settling in with your {car}, {name}?', p: ['Just a quick one from me to see how you are getting on with the {car}. I hope the first few days have been a real pleasure!', 'There is a lot to take in with a new car, so if anything is not quite clear, I am happy to go through it again. You can book a second handover for the tech and controls whenever suits: {refresh}', 'BMW will send you a short survey soon. It reflects on me, so if there is anything I could have done better, please tell me first and I will sort it.', 'If you know anyone thinking about a BMW, I would love to look after them too: {refer}', 'And if you are passing, pop in for a coffee. WhatsApp is the easiest way to reach me: {wa}'] }
    ],
    checkin: [
      { s: '{n} months in, how is the {car}?', p: ['{n} months with the {car} already! I hope it is all going well. If you need anything, just ask.', 'WhatsApp me any time: {wa}'] },
      { s: '{n} months in, how is the {car}? Dan at BMW Ruxley', p: ['You have had the {car} {n} months already, I hope it is going well.', 'If you would like to get to know anything on the car better, you are welcome back for a controls and tech refresher, no charge: {refresh}', 'There is nothing you need to do otherwise. If anything needs sorting, you know where I am.', 'If a friend or family member is thinking about a BMW, I would love to look after them too: {refer}', 'Reply here or WhatsApp me any time, or pop in for a coffee: {wa}'] },
      { s: '{name}, {n} months with your {car}', p: ['It is now {n} months since you drove away in your {car}, so I wanted to check in. How are you two getting on?', 'No agenda, just making sure everything is as it should be. If any questions have come up, or you fancy a catch up over a coffee, you are always welcome. I am also happy to run you through the tech and controls again if it would help: {refresh}', 'And if anyone you know is looking at a BMW, send them my way and I will look after them properly: {refer}', 'Message me on WhatsApp whenever suits you: {wa}'] }
    ],
    review: [
      { s: 'A quick look at your options, {name}', p: ['You are {n} months into your agreement on the {car}, so now is a good time to look at your options. I can do a quick no obligation review, including an idea of what the car is worth.', 'WhatsApp me and I will put it together: {wa}'] },
      { s: 'Your agreement review, {name}', p: ['You are now {n} months into your agreement on your {car}, a good time to look at your options.', 'I can give you a no obligation review, including an idea of what your car is worth. No pressure, it is simply useful to know where you stand.', 'Whether you are happy as you are or thinking about something new, I can talk you through what is possible, so nothing comes as a surprise later.', 'Reply here or WhatsApp me and I will put it together: {wa}'] },
      { s: 'Thinking ahead with your {car}', p: ['I hope the {car} is still treating you well! You are now {n} months in, which means you are in the final year of your agreement.', 'I thought it would be a good time for a no obligation review, just so you know where you stand and what your options are. I can give you an idea of what the car is worth too, with no pressure at all.', 'Whether you want to keep things as they are or have a look at something new, I will talk you through it plainly and honestly, so there are no surprises down the line.', 'Reply here or WhatsApp me and I will take a look: {wa}'] }
    ],
    remain: [
      { s: '6 months to go with your {car}', p: ['There are around 6 months left on your {car} agreement. No rush at all, I just want you to have plenty of time to choose your next step.', 'WhatsApp me whenever suits you: {wa}'] },
      { s: 'Only 6 months remain on your agreement, {name}', p: ['There are now around 6 months left on the agreement for your {car}.', 'This is a good time to think about next steps. I can talk you through your options and, if you are thinking of changing, help you find the right car with time to spare.', 'There is no rush to decide anything today. I just want you to have the information and plenty of time to choose, with no pressure from me.', 'Reply here or WhatsApp me and we can chat it through: {wa}'] },
      { s: 'Planning your next step, {name}', p: ['Time flies! There are only around 6 months left on your {car} agreement, so I wanted to get in touch early.', 'Planning ahead gives you the most choice, whether you keep the car, hand it back or look at something new. I am happy to explain each option in plain English, and I can look at what is available and what your car might be worth, so you can see how it all stacks up.', 'No pressure from me at all, I would just rather you had time on your side.', 'Send me a WhatsApp or reply here and we can have a proper chat: {wa}'] }
    ],
    final: [
      { s: 'Your agreement is nearly at its end, {name}', p: ['Your {car} agreement is in its final few months. If you would like help with your options, I will make it as easy as possible.', 'WhatsApp me and I will take care of it: {wa}'] },
      { s: 'A final check in about your {car}', p: ['Your agreement on your {car} is in its final few months, so I wanted to check in before it ends.', 'If you would like help with your options, or to arrange anything for the end of the agreement, I will make it as easy as possible.', 'Thank you for being such a great customer. Whatever you decide to do next, I would love to help, and I am here for any questions.', 'Reply here or WhatsApp me and I will take care of it: {wa}'] },
      { s: 'Before your agreement ends, {name}', p: ['I hope you have loved every mile in the {car}! You are in the final few months of your agreement now, so I wanted to check in before it ends.', 'If you have not decided what to do next, that is absolutely fine. Let me know a good time to chat and I will talk you through your options, from handing the car back to getting into something new, with no pressure.', 'Thank you for being such a great customer. Whatever you choose, I would love to help make it smooth and easy.', 'Reply here or send me a WhatsApp any time: {wa}'] }
    ],
    kit: [
      { s: 'A quick hello, {name}', p: ['It has been a while since we spoke about {car}. Still looking? I am happy to help whenever you are ready.', 'WhatsApp me any time: {wa}'] },
      { s: 'Keeping in touch, {name}', p: ['We spoke a while ago about {car}, and I wanted to see where you are with your plans.', 'If anything has changed or you would like me to look at what is available now, I am happy to help with no pressure. Timing matters when you are thinking about changing your car, so whenever you are ready I can put together options that fit.', 'Even a quick line on timing or what you have in mind helps me narrow things down.', 'Message me on WhatsApp whenever suits you: {wa}'] },
      { s: 'Still thinking about {car}?', p: ['It has been a little while since we last chatted about {car}, so I thought I would drop you a line.', 'If you are still looking, or just want to see what is around at the moment, I would be glad to help. No pressure and no hard sell, just a friendly chat and some options that fit. Even a quick line on timing or what you have in mind is plenty to get started.', 'Whenever you are ready, send me a WhatsApp and we will pick things up: {wa}'] }
    ]
  };
  function escH(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function link(u, html) { return html ? '<a href="' + u + '">' + u.replace('https://', '') + '</a>' : u; }
  function fill(s, rec, stage, html) {
    var car = rec.car || (rec.path === 'kit' ? 'your next car' : 'BMW'), name = html ? escH(rec.firstName) : rec.firstName, c = html ? escH(car) : car;
    return s.split('{name}').join(name).split('{car}').join(c).split('{n}').join(stage && stage.m != null ? stage.m : '')
      .split('{ty}').join(link(tyLink(rec), html)).split('{wa}').join(link(WA, html)).split('{refer}').join(link(REFER, html)).split('{refresh}').join(link(REFRESH, html)); }
  /* Purchase progress, same as the links.html Purchase Thank You tool. c = deposit, finance, order digits:
     1 done, 0 not yet, finance 2 = cash buyer (n/a). type = stock, order or used. seen=0 when not seen in person. */
  var PTYPES = ['stock', 'order', 'used'];
  function normProgress(p) { p = p || {}; return { deposit: !!p.deposit, finance: p.finance === 'yes' || p.finance === 'na' ? p.finance : 'no', order: !!p.order,
    type: PTYPES.indexOf(p.type) >= 0 ? p.type : null, seen: p.seen === 'yes' || p.seen === 'no' ? p.seen : null, token: validToken(p.token) ? p.token : null,
    products: Array.isArray(p.products) ? PIDS.filter(function (id) { return p.products.indexOf(id) >= 0; }) : null }; }
  /* product chips: same ids and labels as links.html (ticked = the customer has taken it) */
  var PIDS = ['tyreAlloy', 'gap', 'hedinCare', 'ceramic', 'warranty'];
  var PCHIPS = { tyreAlloy: 'Tyre & Alloy', gap: 'GAP', hedinCare: 'Club HedinCare SMART', ceramic: 'Williams Ceramic', warranty: 'Extended Warranty' };
  /* gentle mention of what they have not taken, worded from product-email.js; nothing when products were never ticked */
  function productMention(p) { p = normProgress(p); var taken = p.products || []; var PE; try { PE = PEmod(); } catch (er) { return ''; }
    var not = PE.PRODUCTS.filter(function (x) { return taken.indexOf(x.id) < 0; }); if (!not.length) return '';
    return 'There are also other protection products available to add if you would like them: ' + PE.joinList(not.map(function (x) { return x.name; })) + '.'; }
  /* unguessable progress token: 24 url safe chars (144 bits). The FAQ page looks it up for live ticks. */
  function validToken(t) { return typeof t === 'string' && /^[A-Za-z0-9_-]{22,64}$/.test(t); }
  function newToken() { var a = rand(18); return b64(a).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function progressCode(p) { p = normProgress(p); return (p.deposit ? '1' : '0') + (p.finance === 'yes' ? '1' : p.finance === 'na' ? '2' : '0') + (p.order ? '1' : '0'); }
  function tyLink(rec) { var p = normProgress(rec.progress), q = 'c=' + progressCode(p);
    if (rec.firstName) q += '&name=' + encodeURIComponent(rec.firstName); if (p.type) q += '&type=' + p.type; if (p.seen === 'no') q += '&seen=0'; if (p.token) q += '&t=' + p.token;
    return TY + '?' + q; }
  function progressSummary(p) { p = normProgress(p); var a = [];
    a.push((p.deposit ? '\u2713 ' : '\u25CB ') + 'Deposit Paid'); a.push(p.finance === 'na' ? '\u2713 Cash Buyer' : (p.finance === 'yes' ? '\u2713 ' : '\u25CB ') + 'Proposal Form'); a.push((p.order ? '\u2713 ' : '\u25CB ') + 'Signed Order Form');
    return a; }
  /* WhatsApp wording. With no variant: the original Congratulations message (kept as it was). With a variant (0 Short, 1 Medium, 2 Friendly):
     the same wording as that version of the email, greeting and "Dan" sign off, minus the contact line (it is already a WhatsApp). */
  function waText(rec, variant, stage) {
    if (variant == null) { var g = rec.firstName ? 'Congratulations ' + rec.firstName + ' on your' : 'Congratulations on your';
      var pm = productMention(rec.progress);
      return g + " purchase with BMW Ruxley, please find some useful information and FAQ's within the link below.\n\n" + tyLink(rec) + (pm ? '\n\n' + pm : ''); }
    stage = stage || nextStage(rec); if (!stage) throw new Error('Journey complete');
    var v = variants(stage.kind)[variant]; if (!v) throw new Error('Pick one of the three wordings');
    var ps = v.p.slice(); if (/\{wa\}/.test(ps[ps.length - 1])) ps.pop();
    var lines = ['Hi ' + rec.firstName + ','].concat(ps.map(function (p) { return fill(p, rec, stage, false); }));
    if (stage.kind === 'purchase') { var pm2 = productMention(rec.progress); if (pm2) lines.push(pm2); }
    lines.push('Dan'); return lines.join('\n\n'); }
  function waLink(rec, phone, variant, stage) { var n = String(phone || '').replace(/\D/g, ''); if (n.charAt(0) === '0') n = '44' + n.slice(1); return 'https://wa.me/' + n + '?text=' + encodeURIComponent(waText(rec, variant, stage)); }
  function variants(kind) { if (!W[kind]) throw new Error('Unknown stage'); return W[kind]; }
  function suggestVariant(rec) { var h = (rec.history || []).filter(function (x) { return !x.skipped; }), last = h.length ? h[h.length - 1].variant : -1; return (last + 1) % 3; }
  /* month 0: product presentation, reusing product-email.js (same included / available to add layout and AI video note).
     rec.products = ids of products the customer has; null or missing = no product section. */
  function PEmod() { if (typeof ProductEmail !== 'undefined') return ProductEmail; if (typeof require === 'function') return require('../../product-email.js'); throw new Error('product-email.js not loaded'); }
  function productSection(rec, unknown) { var PE = PEmod(), has = rec.products || [], inc = PE.PRODUCTS.filter(function (p) { return has.indexOf(p.id) >= 0; }), exc = PE.PRODUCTS.filter(function (p) { return has.indexOf(p.id) < 0; });
    var intro = unknown ? 'Below is some information on the protection products available for your new car, with a short video for each. Tap any video to watch.' : !exc.length ? 'Thank you for choosing our full range of protection. With ' + PE.joinList(inc.map(function (p) { return p.name; })) + ' all in place, you can simply enjoy the drive. Here is a reminder of what each one covers.'
      : inc.length ? 'Your car is protected with ' + PE.joinList(inc.map(function (p) { return p.name; })) + '. Below is a reminder of what you have, along with the other protection products available to add if you would like them.'
      : 'Below is some information on the protection products available for your new car, in case any would be useful. Tap any video to watch.';
    var h = '<p style="margin:0 0 14px">' + PE.esc(intro) + '</p><p style="margin:0 0 14px">Please note: the product videos in this email are AI generated.</p><table width="100%" cellpadding="0" cellspacing="0">'
      + PE.PRODUCTS.map(function (p) { var on = has.indexOf(p.id) >= 0;
        var tag = unknown ? '' : '<p style="margin:16px 0 0;font-size:12px;font-weight:bold;letter-spacing:.04em;color:' + (on ? '#1a7f37' : '#8a6d00') + '">' + (on ? '&#10003; INCLUDED WITH YOUR CAR' : 'NOT INCLUDED, AVAILABLE TO ADD') + '</p>';
        return PE.productBlock(p).replace('<td style="padding:16px 0;border-top:1px solid #e5e5e5">', '<td style="padding:0 0 16px;border-top:1px solid #e5e5e5">' + tag); }).join('')
      + '</table><p style="margin:0 0 14px"><a href="' + PE.VID + 'full-presentation.html" style="color:#1c69d4">&#9654; Watch our full protection presentation</a></p>';
    return { html: h, text: PE.toText(h), included: inc.map(function (p) { return p.id; }), available: exc.map(function (p) { return p.id; }) }; }
  function sig() { if (typeof EmailSignature !== 'undefined') return EmailSignature; if (typeof require === 'function') return require('../../email-signature.js'); throw new Error('email-signature.js not loaded'); }
  function build(rec, variant, stage) {
    stage = stage || nextStage(rec); if (!stage) throw new Error('Journey complete');
    var v = variants(stage.kind)[variant]; if (!v) throw new Error('Pick one of the three wordings');
    /* The congratulations email carries the product presentation videos. Which products the customer has comes from the follow up record
       (rec.products) or the purchase tool ticks (rec.progress.products); if neither was ticked the section is shown without included tags. */
    var ps = null, pm0 = '';
    if (stage.kind === 'purchase') {
      var pp = normProgress(rec.progress).products, have = Array.isArray(rec.products) ? rec.products : Array.isArray(pp) ? pp : null;
      try { ps = productSection({ products: have || [] }, !have); } catch (er) { ps = null; pm0 = productMention(rec.progress); }
    } else if (stage.kind === 'initial' && Array.isArray(rec.products)) ps = productSection(rec);
    var vp = pm0 ? v.p.slice(0, -1).concat([pm0], v.p.slice(-1)) : v.p;
    var paras = vp.concat(['Kind regards,']), at = paras.length - 2;
    var pStyle = sig().FONT + 'margin:0;padding:0';
    var html = '<div style="' + pStyle + ';max-width:600px"><p style="' + pStyle + '">Hi ' + escH(rec.firstName) + ',</p>'
      + paras.map(function (p, i) { return (ps && i === at ? ps.html : '') + '<br><p style="' + pStyle + '">' + fill(p, rec, stage, true) + '</p>'; }).join('') + '<br>' + sig().HTML + '</div>';
    var tp = paras.map(function (p) { return fill(p, rec, stage, false); }); if (ps) tp.splice(at, 0, ps.text);
    var text = sig().withSignature(['Hi ' + rec.firstName + ','].concat(tp).join('\n\n'));
    var subj = fill(v.s, rec, stage, false); subj = subj.charAt(0).toUpperCase() + subj.slice(1);
    return { to: rec.email, cc: CC, subject: subj, html: html, text: text, stage: stage, products: ps };
  }
  function mailto(m) { return sig().composeUrl({ to: m.to, cc: m.cc, subject: m.subject, mobile: false }); }
  function compose(m) { return sig().composeUrl({ to: m.to, cc: m.cc, subject: m.subject }); }

  /* ---------- encrypted backup: records stay encrypted, plus the vault salt so it can be reopened with the passphrase ---------- */
  function exportBackup(vault, rows) { return JSON.stringify({ kind: 'dan-sells-followups-backup', v: 1, exported: new Date().toISOString(), vault: vault, rows: rows.map(function (r) { return { id: r.id, iv: r.iv, ct: r.ct }; }) }); }
  function readBackup(json, pass) { var b = JSON.parse(json); if (b.kind !== 'dan-sells-followups-backup') throw new Error('Not a follow ups backup');
    return openVault(pass, b.vault).then(function (k) { return Promise.all(b.rows.map(function (r) { return decrypt(k, r); })); }); }

  return { ITER: ITER, CC: CC, WA: WA, WORDING: W, STYLES: STYLES, newSalt: newSalt, deriveKey: deriveKey, encrypt: encrypt, decrypt: decrypt, makeVault: makeVault, openVault: openVault,
    KINDS: KINDS, stagesFor: stagesFor, nextStage: nextStage, dueDate: dueDate, withDue: withDue, timeline: timeline, stageById: stageById, addMonths: addMonths, addDays: addDays, planDate: planDate, status: status, dueNow: dueNow, sortByDue: sortByDue, markSent: markSent, newRecord: newRecord, iso: iso,
    variants: variants, productSection: productSection, suggestVariant: suggestVariant, build: build, mailto: mailto, compose: compose, normProgress: normProgress, PCHIPS: PCHIPS, productMention: productMention, newToken: newToken, validToken: validToken, progressCode: progressCode, tyLink: tyLink, progressSummary: progressSummary, waText: waText, waLink: waLink, exportBackup: exportBackup, readBackup: readBackup };
});
