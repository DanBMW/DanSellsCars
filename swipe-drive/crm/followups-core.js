/* Follow up tracker core: encryption, scheduling and wording.
   Runs in the browser and in node (tests). Customer details are encrypted on the
   device with a key derived from Dan's passphrase. The passphrase is never stored or sent. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('crypto').webcrypto);
  else root.FollowUps = factory(root.crypto);
})(typeof self !== 'undefined' ? self : this, function (wc) {
  'use strict';
  var subtle = wc.subtle, ITER = 600000, CC = '', WA = 'https://wa.me/447827138197';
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
      phone: (f.phone || '').trim(), car: (f.car || '').trim(), reg: String(f.reg || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), notes: (f.notes || '').trim(), term: term, path: path,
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
    /* 6 months, and the fallback. Every later check in has its own reason to get in touch: see CHECKIN below */
    checkin: [
      { s: 'Found your favourite feature yet, {name}?', p: ['Six months in, and most people still have a few buttons on their {car} they have never pressed! Ask me about any of them, or come in and I will show you: {refresh}', 'Or send me your question on WhatsApp: {wa}'] },
      { s: 'Getting the most from your {car}, {name}?', p: ['You have had your {car} for {n} months, which is usually when the same questions start coming up. How do I turn that warning off? Can I save my own settings? What does this button do?', 'If any of that sounds familiar, come back and see me for a controls refresher. There is no charge, and it works much better now than on handover day, because you know exactly what you want to ask. You can choose a time here: {refresh}', 'Make a note of anything that bothers you on your next few drives and bring the list with you.', 'If it is only one quick question, WhatsApp is fastest: {wa}'] },
      { s: '{name}, which button have you never pressed?', p: ['Be honest, how much of your {car} have you actually explored? After {n} months, nearly everybody has one button they have been quietly avoiding!', 'Handover day is a lot to take in, and half of it has gone by the time you get home. So if there is something you would like to work better, or a feature you know is in there somewhere, come and see me and we will go through it together. Coffee is on me: {refresh}', 'My favourite thing is when somebody finds a feature they use every day afterwards, so bring me your awkward questions.', 'If it cannot wait, film it, send it to me on WhatsApp and I will talk you through it: {wa}'] }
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
  /* one subject per check in, so no two emails to the same customer repeat: 12 anniversary and service, 18 mileage, 24 valuation,
     30 what is new, 36 MOT and warranty dates, 42 has life changed. 36 and 42 are only reached on agreements of 54 and 60 months. */
  var CHECKIN = {
    12: [
      { s: 'Happy first birthday to your {car}!', p: ['A whole year with your {car} already! The My BMW app will show you when it next wants a service, and I can point you to the right person here if you need one.', 'Anything you need, WhatsApp me: {wa}'] },
      { s: 'One year with your {car}, {name}', p: ['Happy anniversary! It has been a year since you collected your {car}, and I hope it still makes you smile when you walk up to it.', 'A year is a sensible time to check when it is next due a service. The car works this out for itself, and you will find it in the My BMW app. If you would like an introduction to our service team, just say and I will arrange it.', 'One small favour if you have been happy with how I looked after you. Most of my customers come from recommendations, so if a friend or relative is thinking about a BMW, you can pass them to me here: {refer}', 'You can reply to this email or find me on WhatsApp: {wa}'] },
      { s: '{name}, it has been a whole year!', p: ['Can you believe it has been a year since you drove away in your {car}? I still remember handing over the keys, and I would love to hear how your first year has been. Been anywhere good in it?', 'If a service is coming up, the My BMW app will tell you when. I know the team here well, so give me a shout if you want pointing in the right direction.', 'Most people find me through somebody they know, which I am always grateful for. If anyone has admired the car and asked where you got it, here is the link to send them: {refer}', 'Send me a photo of it on WhatsApp if you get a minute, I would love to see it: {wa}'] }
    ],
    18: [
      { s: 'Quick mileage check, {name}?', p: ['A useful one at {n} months: have a look at the mileage on your {car}. If you are on an agreement and doing more or fewer miles than planned, it is better to know now.', 'Send me the figure on WhatsApp and I will check it with you: {wa}'] },
      { s: 'Is your mileage on track, {name}?', p: ['This one is a practical nudge. At {n} months, it is worth comparing the miles on your {car} with what you expected to be doing when you bought it.', 'Life changes, and so do journeys. If you are on an agreement with a mileage limit, knowing early that you are over or under gives you more choice about what to do. If there is no limit, it is still handy to know, because mileage affects what the car is worth.', 'Send me the current reading and I will tell you how it compares. It takes a couple of minutes, and if all is well you can forget about it.', 'Reply with the mileage, or send a photo of the dash on WhatsApp: {wa}'] },
      { s: 'A two minute job for you, {name}', p: ['I have a very small job for you this time! Next time you are in your {car}, have a quick look at the mileage.', 'When we set everything up, we made our best guess at how much driving you would do. Then real life happens: a new job, a different school run, or a few more weekends away than planned. If you are on an agreement with a mileage limit, now is a great time to see whether that guess was right, while there is plenty of time to do something about it.', 'If you are bang on, brilliant. If not, do not worry, I will explain what it means in plain English.', 'Snap a photo of the dash and send it to me on WhatsApp: {wa}'] }
    ],
    24: [
      { s: 'Curious what your {car} is worth?', p: ['Two years in, would you like to know what your {car} is worth today? I can find out for you, just so you know.', 'Send me the mileage on WhatsApp and I will take a look: {wa}'] },
      { s: 'What is your {car} worth today, {name}?', p: ['You have had your {car} for two years now, and the question I get asked most at this point is what it is worth.', 'I am happy to find out for you. All I need is the current mileage and a quick note on its condition, and I will come back with a realistic idea based on the market at the moment. If you have finance on the car, we can set that against the settlement figure too, so you can see the full picture.', 'You do not need to be thinking about changing. Plenty of people simply like to know where they are.', 'Send me the mileage by reply, or message me here: {wa}'] },
      { s: 'Two years on, {name}. Fancy a valuation?', p: ['Two years with the {car}! If you are anything like most of my customers, you have probably wondered what it is worth now, even if you have no plans to part with it.', 'So here is an easy offer: tell me the mileage and whether it has picked up any battle scars, and I will find out for you. Honest answer, good or bad.', 'Some people file it away and carry on enjoying the car, which is absolutely fine by me. Others are pleasantly surprised and start having ideas! Either way, you will know, and it costs you nothing but a quick message.', 'Ping me the details on WhatsApp and leave the rest to me: {wa}'] }
    ],
    30: [
      { s: 'Come and see what is new, {name}', p: ['BMW has not stood still since you collected your {car}. If you would like to see or drive something new, pick a day and I will have it ready.', 'Tell me what has caught your eye: {wa}'] },
      { s: 'What would you like to drive next, {name}?', p: ['It has been {n} months since you collected your {car}, and the BMW range keeps moving on. There may well be something in the showroom now that was not here when you chose yours.', 'If you are curious, come and have a look. You could try a different size, see how the latest screens work, or find out whether an electric or hybrid model would suit the way you drive.', 'This is not a sales appointment. Driving a few things early makes the decision much easier when the time does come, and you will know what you like.', 'Tell me which model interests you and I will arrange it: {wa}'] },
      { s: 'Fancy a go in something different, {name}?', p: ['I walk past new BMWs every day and often find myself thinking about which customer would like which one. So, after {n} months in your {car}, what would tempt you?', 'Bigger? Sportier? Something electric, just to see what all the fuss is about? Choose anything you like the look of, and I will try to get you behind the wheel. Bring the family too, as the back seats usually get a vote.', 'There are no strings attached. You may drive it and decide you love your {car} even more, and that is a perfectly good result.', 'Message me the one you would pick and we will find a day: {wa}'] }
    ],
    36: [
      { s: 'Three years with your {car}: one date to check', p: ['If your {car} was brand new when you collected it, its first MOT is due around now. It is worth checking the date today.', 'Need a hand with it? I am on WhatsApp: {wa}'] },
      { s: 'Is your MOT due, {name}?', p: ['Here is a date that catches a lot of people out. A new car needs its first MOT three years after it was registered, so if your {car} was new when you collected it, that is about now.', 'You can check the exact date free of charge on the GOV.UK website using your registration. If it was a used car when you bought it, the same page shows when the next one is due.', 'While you are looking at dates, see whether your warranty is coming to an end as well. If it is, I can explain what cover is available so you can decide if it is worth having.', 'If you would like help with either, reply here or message me: {wa}'] },
      { s: '{name}, a little reminder about your {car}', p: ['I am being your personal calendar today! Three years have gone by since you collected your {car}, and that usually means a couple of dates are creeping up.', 'The big one is the MOT. If the car was new when you had it from me, the first one is due around now, and it is very easy to miss because you have never had to think about it before. The GOV.UK website will show you the exact date in seconds.', 'The other is your warranty. Have a look at when it finishes, and if you are not sure what you have, ask me and I will help you find out.', 'Shout if you get stuck with any of it, I am only a WhatsApp away: {wa}'] }
    ],
    42: [
      { s: 'Does your {car} still fit, {name}?', p: ['A lot can change in {n} months. Is your {car} still the right size and type for what you need?', 'If anything has changed, tell me on WhatsApp and I will keep it in mind: {wa}'] },
      { s: 'Has anything changed for you, {name}?', p: ['When you chose your {car}, we picked it around the life you had then. That was {n} months ago, so I wanted to ask whether it still fits.', 'Perhaps you have a shorter commute, a bigger family, a dog who has claimed the boot, or a new driveway where you could charge a car. Any of those can change what would suit you best next time.', 'You do not need to do anything about it now. If you tell me what is different, I will make a note of it, so that when we next talk I am already thinking about the right sort of car for you.', 'A quick reply is perfect, or send me a message: {wa}'] },
      { s: 'New dog? New job? New driveway?', p: ['Random question, {name}, but has life changed much since you collected your {car}?', 'I ask because {n} months is a long time. I have had customers go from two seats to needing three child seats, and others wave the children off to university and finally get the car they always wanted! What was perfect back then may be a bit big, a bit small or a bit sensible now.', 'If yours still does everything you need, I am delighted. If you have started to notice the odd thing that does not quite work, tell me. I will keep it in mind and look out for something that suits you better.', 'Tell me the latest on WhatsApp, I always enjoy a catch up: {wa}'] }
    ]
  };
  /* keep in touch goes round three different messages */
  var KIT = [W.kit,
    [
      { s: 'Has anything changed, {name}?', p: ['Are your plans for {car} still the same? If your budget, timing or wish list has moved, tell me and I will look again.', 'WhatsApp is easiest: {wa}'] },
      { s: 'What matters most in your next car, {name}?', p: ['When we first talked about {car}, you had an idea of what you wanted. Those ideas often shift once you have had time to think, so I wanted to check I am still looking for the right thing.', 'If you had to choose, what are the top three things on your list? It could be space, running costs, a certain colour, or simply something that is nice to sit in on a long drive.', 'Send me those three and I will use them to narrow down what is available, so you only hear about cars that are worth your time.', 'A short reply is fine, or you can message me here: {wa}'] },
      { s: 'Your top three, {name}?', p: ['Here is a little game for you. Forget everything we said before about {car}, and tell me the three things your next car absolutely has to have.', 'Heated seats? Room for the golf clubs? A sound system that makes you take the long way home? No wrong answers, and you are allowed to be fussy, because fussy makes my job easier!', 'Once I know your three, I can ignore everything that does not match and only show you the good stuff. It saves you scrolling through hundreds of adverts of an evening too.', 'Send me your list on WhatsApp and I will get looking: {wa}'] }
    ],
    [
      { s: 'Shall I keep looking, {name}?', p: ['Have you found your next car, or shall I keep an eye out? If you are all sorted, tell me and I will stop getting in touch.', 'A yes or no on WhatsApp is perfect: {wa}'] },
      { s: 'Still looking, or all sorted, {name}?', p: ['I do not want to keep filling your inbox if you have already found a car, so I thought I would ask you directly.', 'If you are sorted, congratulations! Let me know and I will stop getting in touch about {car}. You are still welcome to call on me if you ever need anything.', 'If you are still looking, tell me roughly when you would like to change. It might be next week or next year, and either is fine. I will make a note and contact you nearer the time instead of guessing.', 'One line is all I need, by email or on WhatsApp: {wa}'] },
      { s: '{name}, be honest with me!', p: ['Have you gone and bought a car without me? I promise I will not be offended!', 'If you have, I am really pleased for you, and I would love to know what you went for. Just tell me and I will stop sending you messages about {car}.', 'If you have not, no problem at all. Some people take a weekend to choose a car, and others like to take their time. Give me a rough idea of when you might be ready, and I will leave you in peace until then.', 'Put me out of my misery on WhatsApp: {wa}'] }
    ]
  ];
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
    var v = variants(stage.kind, stage)[variant]; if (!v) throw new Error('Pick one of the three wordings');
    var ps = v.p.slice(); if (/\{wa\}/.test(ps[ps.length - 1])) ps.pop();
    var lines = ['Hi ' + rec.firstName + ','].concat(ps.map(function (p) { return fill(p, rec, stage, false); }));
    if (stage.kind === 'purchase') { var pm2 = productMention(rec.progress); if (pm2) lines.push(pm2); }
    lines.push('Dan'); return lines.join('\n\n'); }
  function waLink(rec, phone, variant, stage) { var n = String(phone || '').replace(/\D/g, ''); if (n.charAt(0) === '0') n = '44' + n.slice(1); return 'https://wa.me/' + n + '?text=' + encodeURIComponent(waText(rec, variant, stage)); }
  function variants(kind, stage) { if (!W[kind]) throw new Error('Unknown stage');
    if (kind === 'checkin' && stage && CHECKIN[stage.m]) return CHECKIN[stage.m];
    if (kind === 'kit' && stage) return KIT[(parseInt(String(stage.id).slice(3), 10) || 0) % KIT.length];
    return W[kind]; }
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
    var v = variants(stage.kind, stage)[variant]; if (!v) throw new Error('Pick one of the three wordings');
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
