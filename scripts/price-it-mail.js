#!/usr/bin/env node
/* Price It emails (Dan, 19 December 2026: "enter your email address to be sent an update when
 * more cars are added... no marketing material shall be sent unless requested").
 * Run by the price-it-mail GitHub Action every hour, 7am to 9pm UTC.
 *
 *   1. Confirm emails. The page writes pi/subs/<random id> = {email, ts, offers, ok:false}. Each
 *      new one gets ONE email with a confirm link (price-it.html?confirm=<id>); `asked` is stamped
 *      so it is never sent twice. At most CONFIRM_CAP a run, and an address already asked in the
 *      last week is skipped, so nobody can use the form to bomb someone's inbox.
 *   2. Unconfirmed records older than 7 days are deleted. Nothing is kept for people who did not
 *      confirm.
 *   3. The weekly update, once per ISO week, from Monday 10:00 UK: when this week's ten cars are
 *      in automation/price-it-cars.json (written by the morning stock run, twenty a week), every confirmed
 *      address gets one email saying there are new cars to price. It gives nothing away (no
 *      prices, no models), the same as the page. Each send is marked under pi/mail/<week>/<id>
 *      so a crashed or repeated run never sends twice.
 *
 * Every email carries a one tap unsubscribe (price-it.html?unsub=<id>), which deletes the
 * record, and a List-Unsubscribe header. The `offers` flag is stored for Dan but this script
 * never sends offers: that would be his own email, by hand, only to people who ticked it.
 *
 * Env: FIREBASE_SA, GMAIL_USER, GMAIL_APP_PASSWORD, optional WTP_GMAIL_USER + WTP_GMAIL_APP_PASSWORD
 *      (the game's own mailbox, used as the sender when set), DRY_RUN=1, NOW (ISO, for tests).
 * Needs: npm i firebase-admin nodemailer
 */
'use strict';
const DRY = !!process.env.DRY_RUN;
const SITE = 'https://whatstheprice.co.uk/';   /* the game's own address since 21 Dec 2026 */
const CARS = 'https://dan-sells.co.uk/automation/price-it-cars.json';
const CONFIRM_CAP = 40, DAY = 864e5;
const NOW = process.env.NOW ? Date.parse(process.env.NOW) : Date.now();

function london(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', weekday: 'short', hour12: false })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { date: p.year + '-' + p.month + '-' + p.day, hour: +p.hour % 24, wd: p.weekday };
}
function isoWeek(dateStr) {   /* same as price-it-stock.js isoWeek */
  const d = new Date(dateStr + 'T12:00:00Z'), day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const y = d.getUTCFullYear(), jan4 = new Date(Date.UTC(y, 0, 4));
  const w = 1 + Math.round(((d - jan4) / DAY - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return y + '-W' + String(w).padStart(2, '0');
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* The emails match the game's look (Dan, 21 Dec): paper background, a white card with an ink
   outline, heavy black type, orange for the key number, black buttons. Email apps won't load
   web fonts, so it's Arial at heavy weights. */
const FONT = 'font-family:Arial,Helvetica,sans-serif';
const HEAD = '<div style="padding:18px 22px;border-bottom:3px solid #14120e"><span style="font-weight:900;font-size:20px;letter-spacing:-.01em;color:#14120e">' +
  '<span style="display:inline-block;background:#ff5a1f;color:#fff;border:2px solid #14120e;border-radius:6px;padding:0 6px;margin-right:8px;transform:rotate(-8deg)">?</span>WHAT\u2019S THE PRICE?</span>' +
  '<br><span style="color:#6f695d;font-size:11px;font-weight:700;letter-spacing:.12em">DAN SELLS</span></div>';
const BTN = 'display:block;text-align:center;background:#14120e;color:#fff;text-decoration:none;font-weight:800;padding:15px;border-radius:10px;font-size:16px';
function mail(id, subject, lines, cta, href) {
  const unsub = SITE + '?unsub=' + id;
  const text = [...lines, '', cta + ': ' + href, '', 'You are getting this because you asked for What\u2019s The Price? updates on whatstheprice.co.uk. Your email is used for nothing else.', 'Unsubscribe and delete your address: ' + unsub].join('\n');
  const html = '<div style="background:#f3efe6;padding:24px 12px;' + FONT + '">' +
    '<div style="max-width:520px;margin:auto;background:#fffdf8;border:3px solid #14120e;border-radius:12px;color:#14120e">' + HEAD +
    '<div style="padding:22px">' +
    lines.map((l) => '<p style="margin:0 0 12px;font-size:15px;line-height:1.5">' + esc(l) + '</p>').join('') +
    '<a href="' + esc(href) + '" style="' + BTN + ';margin-top:6px">' + esc(cta) + '</a>' +
    '<p style="color:#6f695d;font-size:12px;margin:18px 0 0;line-height:1.5">You are getting this because you asked for What\u2019s The Price? updates on whatstheprice.co.uk. Your email is used for nothing else. ' +
    '<a href="' + esc(unsub) + '" style="color:#6f695d">Unsubscribe</a> deletes your address straight away.</p></div></div></div>';
  return { subject, text, html, headers: { 'List-Unsubscribe': '<' + unsub + '>' } };
}

/* The next-day results, laid out like the game's answer screen: the crowd's figure big, the
   spread, and what the owner said if they gave a figure. Dan's voice. */
const gbp = (v) => '\u00a3' + Math.round(v).toLocaleString('en-GB');
const REACT_NAMES = { b: 'Bargain \ud83d\udd25', p: 'Bit punchy \ud83d\ude2c', d: 'Would daily it \ud83d\ude97', w: 'Dream car \ud83d\ude0d', m: 'Mods are worth it \ud83d\udee0\ufe0f' };
function reactLine(reacts) {
  const c = {}; Object.values(reacts || {}).forEach((k) => { if (REACT_NAMES[k]) c[k] = (c[k] || 0) + 1; });
  const top = Object.keys(c).sort((a, b) => c[b] - c[a]);
  if (!top.length) return '';
  return 'What people said: ' + top.map((k) => REACT_NAMES[k] + ' \u00d7' + c[k]).join(', ') + '.';
}
function resultsMail(m, card, guesses, carKey, reacts) {
  const title = m.title || [card.year, card.make, card.model].filter(Boolean).join(' ') || 'car';
  const n = guesses.length, ps = guesses.map((v) => v.p).sort((a, b) => a - b);
  const avg = n ? ps.reduce((a, b) => a + b, 0) / n : 0;
  const ms = guesses.map((v) => v.m).filter((v) => v > 0), mavg = ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : 0;
  const share = SITE + '?car=' + carKey + '&share=results&n=' + n + '&utm_source=email&utm_medium=results';
  const see = SITE + '?car=' + carKey + '&utm_source=email&utm_medium=results';
  const lines = [];
  let head, verdict = '';
  if (!n) {
    head = 'Nobody\u2019s had a guess yet';
    lines.push('Your ' + title + ' has been live for a few days, but nobody\u2019s priced it yet. It\u2019s early days for the game, so give it a push: share it and your mates will be the first to guess.');
  } else {
    head = 'The crowd says ' + gbp(avg);
    lines.push(n + (n === 1 ? ' person has' : ' people have') + ' guessed what your ' + title + ' is worth.');
    if (n > 1) lines.push('Guesses ran from ' + gbp(ps[0]) + ' to ' + gbp(ps[n - 1]) + '.');
    const own = +card.owner || 0;
    if (own) {
      const d = (avg - own) / own, pct = Math.round(Math.abs(d) * 100);
      lines.push('You said ' + gbp(own) + '.');
      verdict = pct <= 5 ? 'Bang on. You know your car.' : d > 0 ? 'The crowd rates it ' + pct + '% higher than you do. Nice surprise!' : 'The crowd has it ' + pct + '% under your figure. I did warn you you might be sad \ud83d\ude05';
    }
    if (+card.mods && mavg) lines.push('They reckon you\u2019ve spent ' + gbp(mavg) + ' on mods. You said ' + gbp(card.mods) + '.');
  }
  const rl = reactLine(reacts); if (rl) lines.push(rl);
  const offer = 'Fancy a real offer? Just reply to this email. No obligation, honestly.';
  const foot = 'You asked for this when you put your car up on whatstheprice.co.uk. This is the last email about it, and your address has now been deleted.';
  const text = ['Hi,', head + '.', ...lines, verdict, '', 'Share your results and get more guesses (it makes a picture for your Instagram story, without giving the price away): ' + share, '', 'See your car: ' + see, '', offer, '', 'Dan', '', foot].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
  const P = (t, st) => '<p style="margin:0 0 12px;' + (st || '') + '">' + esc(t) + '</p>';
  const html = '<div style="background:#f3efe6;padding:24px 12px;' + FONT + '">' +
    '<div style="max-width:520px;margin:auto;background:#fffdf8;border:3px solid #14120e;border-radius:12px;color:#14120e">' + HEAD +
    '<div style="padding:22px">' +
    '<p style="margin:0 0 6px;color:#ff5a1f;font-size:13px;font-weight:800">Your results</p>' +
    '<p style="margin:0 0 14px;font-size:15px;font-weight:700;color:#4f4a40">' + esc(title) + '</p>' +
    (n ? '<p style="margin:0 0 4px;color:#4f4a40;font-size:13px;font-weight:800">The crowd says</p><p style="margin:0 0 16px;font-size:46px;font-weight:900;line-height:1;color:#ff5a1f;letter-spacing:-.02em">' + esc(gbp(avg)) + '</p>'
       : '<p style="margin:0 0 16px;font-size:28px;font-weight:900;line-height:1.15">' + esc(head) + '</p>') +
    lines.map((l) => P(l, 'color:#4f4a40;font-size:15px;line-height:1.5')).join('') +
    (verdict ? '<p style="margin:4px 0 18px;padding:12px 14px;border:2px solid #14120e;border-radius:10px;background:#fff4cc;font-weight:700;font-size:16px">' + esc(verdict) + '</p>' : '') +
    '<a href="' + esc(share) + '" style="' + BTN + ';margin:8px 0 8px">Share it, get more guesses</a>' +
    '<p style="margin:0 0 18px;color:#6f695d;font-size:12px;text-align:center">Makes a picture for your Instagram story. It shows how many have guessed, never the price, so your mates still have a go.</p>' +
    '<a href="' + esc(see) + '" style="display:block;text-align:center;border:2px solid #14120e;border-radius:10px;color:#14120e;text-decoration:none;font-weight:800;font-size:15px;padding:13px;margin:0 0 20px">See your car</a>' +
    P(offer, 'color:#4f4a40;font-size:14px') + P('Dan', 'font-weight:800;font-size:16px') +
    '<p style="color:#6f695d;font-size:11px;margin:18px 0 0;line-height:1.5">' + esc(foot) + '</p>' +
    '</div></div></div>';
  return { subject: (n ? 'The crowd has priced your ' : 'Your results: ') + title, text, html };
}

async function main() {
  const admin = require('firebase-admin');
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)), databaseURL: 'https://forecourt-1b6bc-default-rtdb.europe-west1.firebasedatabase.app' });
  const db = admin.database();
  /* Live party rooms (pi/live, Dan 22 Dec): clear any older than a day. Names only, nothing kept. */
  try {
    const rooms = (await db.ref('pi/live').once('value')).val() || {}, cut = Date.now() - 864e5, gone = {};
    Object.entries(rooms).forEach(([code, r]) => { if (!r || !r.ts || r.ts < cut) gone[code] = null; });
    if (Object.keys(gone).length && !DRY) await db.ref('pi/live').update(gone);
    if (Object.keys(gone).length) console.log('Live rooms cleared:', Object.keys(gone).length);
  } catch (e) { console.log('Live room clean-up skipped:', e.message); }
  /* The game has its own mailbox (Dan, 21 Dec 2026): players' emails go out from WTP_GMAIL_USER
     when it's set, otherwise from Dan's GMAIL_USER as before. Dan's own approval alerts still go
     TO his GMAIL_USER inbox either way. */
  const SEND_USER = process.env.WTP_GMAIL_USER || process.env.GMAIL_USER;
  const SEND_PASS = process.env.WTP_GMAIL_USER ? process.env.WTP_GMAIL_APP_PASSWORD : process.env.GMAIL_APP_PASSWORD;
  const tx = DRY ? null : require('nodemailer').createTransport({ service: 'gmail', auth: { user: SEND_USER, pass: SEND_PASS } });
  const from = { name: 'What\u2019s The Price? by Dan Sells', address: SEND_USER || 'dry@run' };
  const send = async (to, m) => {
    if (DRY) { console.log('[dry] to', to.replace(/^(.).*@/, '$1***@'), '|', m.subject); return; }
    await tx.sendMail({ from, to, subject: m.subject, text: m.text, html: m.html, headers: m.headers });
  };

  const subs = (await db.ref('pi/subs').once('value')).val() || {};
  const ids = Object.keys(subs);
  let confirms = 0, purged = 0, updates = 0;

  /* 1 and 2 */
  const recentlyAsked = new Set(ids.filter((i) => subs[i].asked && NOW - subs[i].asked < 7 * DAY).map((i) => subs[i].email));
  for (const id of ids) {
    const s = subs[id];
    if (!s || s.ok) continue;
    if (NOW - (s.ts || 0) > 7 * DAY) { if (!DRY) await db.ref('pi/subs/' + id).remove(); purged++; continue; }
    if (s.asked || confirms >= CONFIRM_CAP) continue;
    if (recentlyAsked.has(s.email)) { if (!DRY) await db.ref('pi/subs/' + id).remove(); purged++; continue; }
    await send(s.email, mail(id, 'Confirm your What\u2019s The Price? updates', [
      'Hi,', 'Tap below to confirm and I\u2019ll email you when new cars are added to What\u2019s The Price? There\u2019s a new car every day and one catch up email a week, on Monday.',
      'If this wasn\u2019t you, ignore this email: nothing happens and your address is deleted within a week.'
    ], 'Yes, keep me posted', SITE + '?confirm=' + id));
    recentlyAsked.add(s.email);
    if (!DRY) await db.ref('pi/subs/' + id + '/asked').set(NOW);
    confirms++;
  }

  /* 3 */
  const t = london(NOW), week = isoWeek(t.date);
  const dueToday = !(t.wd === 'Mon' && t.hour < 10);
  const sent = (await db.ref('pi/mail/' + week).once('value')).val() || {};
  const confirmed = ids.filter((i) => subs[i] && subs[i].ok && !sent[i]);
  if (dueToday && confirmed.length) {
    let ready = false, crowd = 0;
    try {
      const arch = await (await fetch(CARS, { cache: 'no-store' })).json();
      ready = !!(arch.weeks && arch.weeks[week] && arch.weeks[week].length);
    } catch (e) { console.log('cars file unavailable:', e.message); }
    try {
      const since = NOW - 7 * DAY;
      const cards = (await db.ref('pi/cards').orderByChild('ts').startAt(since).once('value')).val() || {};
      crowd = Object.keys(cards).length;
    } catch (e) {}
    if (ready) {
      const lines = ['Hi,', 'New cars to price this week: four from the forecourt today, then a new one every day. My pick of the week is in there too. Catch up on any you missed last week while you\u2019re at it.'];
      if (crowd) lines.push(crowd === 1 ? 'Plus one new car put up by its owner. See if you can guess what it\u2019s worth.' : 'Plus ' + crowd + ' new cars put up by their owners. See if you can guess what they\u2019re worth.');
      lines.push('Thirty seconds each. No peeking.');
      for (const id of confirmed) {
        try {
          await send(subs[id].email, mail(id, 'New cars to price this week', lines, 'Let\u2019s get started', SITE));
          if (!DRY) await db.ref('pi/mail/' + week + '/' + id).set(true);
          updates++;
        } catch (e) { console.log('send failed for one address:', e.message); }
      }
    } else console.log('this week\u2019s cars are not in yet; weekly update waits');
  }
  /* 4: tell Dan when a car is waiting for approval (Dan, 20 December: "how will I see cars for
     approval?"). One email per car, to Dan's own inbox, pointing at the admin page. */
  let told = 0;
  try {
    const pend = (await db.ref('pi/pending').once('value')).val() || {};
    const done = (await db.ref('pi/mail/told').once('value')).val() || {};
    /* auto approve (scripts/price-it-approve.mjs, 21 Dec) leaves a note on each car it checked */
    const auto = (await db.ref('pi/auto').once('value')).val() || {};
    const fresh = Object.keys(pend).filter((k) => !done[k]);
    if (fresh.length && process.env.GMAIL_USER) {
      const names = fresh.map((k) => { const r = pend[k] || {}; return '- ' + [r.year, r.make, r.model].filter(Boolean).join(' ') + (r.mileage ? ', ' + Number(r.mileage).toLocaleString('en-GB') + ' miles' : '') + (r.mods ? ', modified' : '') + (auto[k] && auto[k].st === 'held' ? '\n  Not approved automatically: ' + auto[k].why : ''); });
      const n = Object.keys(pend).length;
      const subject = fresh.length === 1 ? 'A car is waiting for approval on What\u2019s The Price?' : fresh.length + ' cars are waiting for approval on What\u2019s The Price?';
      const text = ['New on What\u2019s The Price?, waiting for you to check:', '', ...names, '', n + ' waiting in total.', '', 'Approve or turn down: https://dan-sells.co.uk/price-it-admin.html (sign in with your staff login, then Waiting).'].join('\n');
      if (DRY) console.log('[dry] to Dan |', subject);
      else await tx.sendMail({ from, to: process.env.GMAIL_USER, subject, text });
      if (!DRY) { const upd = {}; fresh.forEach((k) => { upd[k] = NOW; }); await db.ref('pi/mail/told').update(upd); }
      told = fresh.length;
    }
    /* cars that went live automatically: one note to Dan, so he can take any down */
    const went = Object.keys(auto).filter((k) => auto[k] && auto[k].st === 'live' && !auto[k].mailed);
    if (went.length && process.env.GMAIL_USER) {
      const subject = went.length === 1 ? 'A car went live automatically on What\u2019s The Price?' : went.length + ' cars went live automatically on What\u2019s The Price?';
      const text = ['These passed the automatic checks (a car in the main photo, nothing indecent, no people, sensible details) and are live now:', '', ...went.map((k) => '- ' + auto[k].title + ': https://whatstheprice.co.uk/?car=' + auto[k].car), '', 'If one shouldn\u2019t be up: https://dan-sells.co.uk/price-it-admin.html, Live cars, Take down.', 'Switch automatic approval off on the same page.'].join('\n');
      if (DRY) console.log('[dry] to Dan |', subject);
      else { await tx.sendMail({ from, to: process.env.GMAIL_USER, subject, text }); const upd = {}; went.forEach((k) => { upd[k + '/mailed'] = NOW; }); await db.ref('pi/auto').update(upd); }
    }
    /* forget cars that have been dealt with */
    if (!DRY) { const upd = {}; Object.keys(done).filter((k) => !pend[k]).forEach((k) => { upd[k] = null; }); if (Object.keys(upd).length) await db.ref('pi/mail/told').update(upd); }
  } catch (e) { console.log('approval alert skipped:', e.message); }

  /* 4b: "Report this car" (24 Dec 2026, for Google Play's user-content policy). Players report an
     owner's car from the game (pi/reports/<car>/<uid>); Dan gets one email per car whenever new
     reports come in, with the reasons, so he can take it down. Reports on cars already taken down
     are cleared. */
  try {
    const reps = (await db.ref('pi/reports').once('value')).val() || {};
    const told = (await db.ref('pi/mail/reported').once('value')).val() || {};
    const WHY = { photo: 'rude or offensive photo', person: 'shows a person or private details', wrong: 'not a real car or fake details', spam: 'spam or advertising', other: 'something else' };
    const lines = [], upd = {}, gone = {};
    for (const car of Object.keys(reps)) {
      const card = (await db.ref('pi/cards/' + car).once('value')).val();
      if (!card) { gone[car] = null; upd[car] = null; continue; }
      const list = Object.values(reps[car] || {});
      if (list.length <= (told[car] || 0)) continue;
      const title = [card.year, card.make, card.model].filter(Boolean).join(' ');
      lines.push('- ' + title + ': ' + list.length + (list.length === 1 ? ' report' : ' reports') + ' (' + list.map((r) => (WHY[r.why] || r.why) + (r.note ? ': "' + String(r.note).slice(0, 200) + '"' : '')).join('; ') + ')\n  https://whatstheprice.co.uk/?car=' + car);
      upd[car] = list.length;
    }
    if (lines.length && process.env.GMAIL_USER) {
      const subject = lines.length === 1 ? 'A car was reported on What\u2019s The Price?' : lines.length + ' cars were reported on What\u2019s The Price?';
      const text = ['Players reported these cars:', '', ...lines, '', 'To take one down: https://dan-sells.co.uk/price-it-admin.html, Live cars, Take down. If it\u2019s fine, leave it up: you\u2019ll only hear again if more reports come in.'].join('\n');
      if (DRY) console.log('[dry] to Dan |', subject);
      else await tx.sendMail({ from, to: process.env.GMAIL_USER, subject, text });
    }
    if (!DRY && Object.keys(upd).length) { await db.ref('pi/mail/reported').update(upd); if (Object.keys(gone).length) await db.ref('pi/reports').update(gone); }
    console.log('reports:', lines.length, 'cars to tell Dan about,', Object.keys(gone).length, 'cleared');
  } catch (e) { console.log('report alert skipped:', e.message); }

  /* 5: "your car is live" (Dan, 20 December), then the results the day after ("an email a day
     after they upload telling them the results, in a similar style to how it looks on the game,
     with an anonymous style share for Instagram"). Two emails per car at most, then the address
     is deleted. Turned down or taken down: deleted, nothing sent. The results wait for three
     guesses, up to three days after going live. */
  let live = 0, results = 0;
  try {
    const nots = (await db.ref('pi/notify').once('value')).val() || {};
    for (const id of Object.keys(nots)) {
      const n = nots[id] || {};
      const m = n.uid ? (await db.ref('pi/mine/' + n.uid + '/' + id).once('value')).val() : null;
      const st = m && m.st;
      if (st === 'live' && m.car && n.email && !n.live) {
        try {
          const link = SITE + '?car=' + m.car + '&utm_source=email&utm_medium=live';
          const what = m.title ? 'Your ' + m.title : 'Your car';
          const lines = ['Hi,', what + ' is live on What\u2019s The Price? People can now guess what it\u2019s worth.', 'Share it on your socials and see what your mates would pay. Open the link on your phone and tap Share my car under My cars: you\u2019ll get a picture made for your story.', 'Tomorrow I\u2019ll send your results: how many people guessed and what the crowd reckons it\u2019s worth.'];
          const text = [...lines, '', 'See your car: ' + link, '', 'You asked for this when you put your car up. One more email with your results, then your address is deleted.'].join('\n');
          if (DRY) console.log('[dry] live email for', id);
          else { await tx.sendMail({ from, to: n.email, subject: what + ' is live on What\u2019s The Price?', text }); await db.ref('pi/notify/' + id + '/live').set(NOW); }
          live++;
        } catch (e) { console.log('live email failed:', e.message); }
      } else if (st === 'live' && m.car && n.email && n.live && NOW - n.live >= DAY) {
        const g = (await db.ref('pi/g/' + m.car).once('value')).val() || {};
        const guesses = Object.values(g).filter((v) => v && v.p > 0);
        if (guesses.length < 3 && NOW - n.live < 3 * DAY) continue;
        const card = (await db.ref('pi/cards/' + m.car).once('value')).val() || {};
        /* a private mods figure: the card holds it rounded, the exact one is at pi/modsx (Dan only) */
        if (card.modsHide) { const x = (await db.ref('pi/modsx/' + m.car).once('value')).val(); if (x) card.mods = x; }
        try {
          const reacts = (await db.ref('pi/r/' + m.car).once('value')).val() || {};
          const r = resultsMail(m, card, guesses, m.car, reacts);
          if (DRY) console.log('[dry] results email for', id, r.subject);
          else await tx.sendMail({ from, to: n.email, subject: r.subject, text: r.text, html: r.html });
          results++;
        } catch (e) { console.log('results email failed:', e.message); continue; }
        if (!DRY) await db.ref('pi/notify/' + id).remove();
      } else if (!m || st === 'rejected' || st === 'removed' || NOW - (n.ts || 0) > 30 * DAY) {
        if (!DRY) await db.ref('pi/notify/' + id).remove();
      }
    }
  } catch (e) { console.log('live emails skipped:', e.message); }

  /* sent markers older than five weeks are no use */
  const marks = (await db.ref('pi/mail').once('value')).val() || {};
  for (const w of Object.keys(marks)) if (/^\d{4}-W\d\d$/.test(w) && w < isoWeek(london(NOW - 35 * DAY).date) && !DRY) await db.ref('pi/mail/' + w).remove();

  console.log(`Price It mail: ${live} car-is-live emails, ${results} results emails, ${told} approval alerts to Dan, ${confirms} confirm emails, ${updates} weekly updates, ${purged} unconfirmed deleted, ${ids.filter((i) => subs[i] && subs[i].ok).length} confirmed on the list`);
  await admin.app().delete();
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
