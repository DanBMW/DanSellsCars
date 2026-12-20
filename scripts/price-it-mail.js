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
 * Env: FIREBASE_SA, GMAIL_USER, GMAIL_APP_PASSWORD, optional DRY_RUN=1, NOW (ISO, for tests).
 * Needs: npm i firebase-admin nodemailer
 */
'use strict';
const DRY = !!process.env.DRY_RUN;
const SITE = 'https://dan-sells.co.uk/price-it.html';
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

function mail(id, subject, lines, cta, href) {
  const unsub = SITE + '?unsub=' + id;
  const text = [...lines, '', cta + ': ' + href, '', 'You are getting this because you asked for What\u2019s The Price? updates on dan-sells.co.uk. Your email is used for nothing else.', 'Unsubscribe and delete your address: ' + unsub].join('\n');
  const html = '<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;color:#12263a">' +
    '<div style="background:#0b1220;color:#fff;border-radius:14px 14px 0 0;padding:18px 20px;font-size:18px;font-weight:800">What\u2019s The Price? <span style="color:#d6b46a">by Dan Sells</span></div>' +
    '<div style="border:1px solid #d9e3ee;border-top:0;border-radius:0 0 14px 14px;padding:20px">' +
    lines.map((l) => '<p style="margin:0 0 12px">' + esc(l) + '</p>').join('') +
    '<a href="' + esc(href) + '" style="display:block;text-align:center;background:#1c69d4;color:#fff;text-decoration:none;font-weight:800;padding:14px;border-radius:12px;font-size:17px;margin-top:6px">' + esc(cta) + '</a>' +
    '<p style="color:#6b7a8c;font-size:12px;margin:18px 0 0;line-height:1.5">You are getting this because you asked for What\u2019s The Price? updates on dan-sells.co.uk. Your email is used for nothing else. ' +
    '<a href="' + esc(unsub) + '" style="color:#6b7a8c">Unsubscribe</a> deletes your address straight away.</p></div></div>';
  return { subject, text, html, headers: { 'List-Unsubscribe': '<' + unsub + '>' } };
}

async function main() {
  const admin = require('firebase-admin');
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)), databaseURL: 'https://forecourt-1b6bc-default-rtdb.europe-west1.firebasedatabase.app' });
  const db = admin.database();
  const tx = DRY ? null : require('nodemailer').createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
  const from = { name: 'What\u2019s The Price? by Dan Sells', address: process.env.GMAIL_USER || 'dry@run' };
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
    const fresh = Object.keys(pend).filter((k) => !done[k]);
    if (fresh.length && process.env.GMAIL_USER) {
      const names = fresh.map((k) => { const r = pend[k] || {}; return '- ' + [r.year, r.make, r.model].filter(Boolean).join(' ') + (r.mileage ? ', ' + Number(r.mileage).toLocaleString('en-GB') + ' miles' : '') + (r.mods ? ', modified' : ''); });
      const n = Object.keys(pend).length;
      const subject = fresh.length === 1 ? 'A car is waiting for approval on What\u2019s The Price?' : fresh.length + ' cars are waiting for approval on What\u2019s The Price?';
      const text = ['New on What\u2019s The Price?, waiting for you to check:', '', ...names, '', n + ' waiting in total.', '', 'Approve or turn down: https://dan-sells.co.uk/price-it-admin.html (sign in with your staff login, then Waiting).'].join('\n');
      if (DRY) console.log('[dry] to Dan |', subject);
      else await tx.sendMail({ from, to: process.env.GMAIL_USER, subject, text });
      if (!DRY) { const upd = {}; fresh.forEach((k) => { upd[k] = NOW; }); await db.ref('pi/mail/told').update(upd); }
      told = fresh.length;
    }
    /* forget cars that have been dealt with */
    if (!DRY) { const upd = {}; Object.keys(done).filter((k) => !pend[k]).forEach((k) => { upd[k] = null; }); if (Object.keys(upd).length) await db.ref('pi/mail/told').update(upd); }
  } catch (e) { console.log('approval alert skipped:', e.message); }

  /* 5: "your car is live" (Dan, 20 December). One email per car, then the address is deleted.
     A car turned down or taken down: the address is deleted, nothing is sent. */
  let live = 0;
  try {
    const nots = (await db.ref('pi/notify').once('value')).val() || {};
    for (const id of Object.keys(nots)) {
      const n = nots[id] || {};
      const m = n.uid ? (await db.ref('pi/mine/' + n.uid + '/' + id).once('value')).val() : null;
      const st = m && m.st;
      if (st === 'live' && m.car && n.email) {
        try {
          const link = SITE + '?car=' + m.car + '&utm_source=email&utm_medium=live';
          const what = m.title ? 'Your ' + m.title : 'Your car';
          const lines = ['Hi,', what + ' is live on What\u2019s The Price? People can now guess what it\u2019s worth.', 'Share it on your socials and see what your mates would pay. Open the link on your phone and tap Share my car under My cars: you\u2019ll get a picture made for your story.'];
          const text = [...lines, '', 'See your car: ' + link, '', 'You asked to be told when your car went live. This is the only email you\u2019ll get about it, and your address has now been deleted.'].join('\n');
          if (DRY) console.log('[dry] live email for', id);
          else await tx.sendMail({ from, to: n.email, subject: what + ' is live on What\u2019s The Price?', text });
          live++;
        } catch (e) { console.log('live email failed:', e.message); continue; }
        if (!DRY) await db.ref('pi/notify/' + id).remove();
      } else if (!m || st === 'rejected' || st === 'removed' || NOW - (n.ts || 0) > 30 * DAY) {
        if (!DRY) await db.ref('pi/notify/' + id).remove();
      }
    }
  } catch (e) { console.log('live emails skipped:', e.message); }

  /* sent markers older than five weeks are no use */
  const marks = (await db.ref('pi/mail').once('value')).val() || {};
  for (const w of Object.keys(marks)) if (/^\d{4}-W\d\d$/.test(w) && w < isoWeek(london(NOW - 35 * DAY).date) && !DRY) await db.ref('pi/mail/' + w).remove();

  console.log(`Price It mail: ${live} car-is-live emails, ${told} approval alerts to Dan, ${confirms} confirm emails, ${updates} weekly updates, ${purged} unconfirmed deleted, ${ids.filter((i) => subs[i] && subs[i].ok).length} confirmed on the list`);
  await admin.app().delete();
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
