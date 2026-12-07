/* profits-reminder.js - Monday reminder to Will to enter used car profits.
 * Approved by Dan, 7 December 2026.
 *
 * Where it would run: inside scripts/lockup-mail.js, which the lockup-emails
 * GitHub Actions workflow already runs every 15 minutes, 06:00 to 19:45 UTC,
 * Monday to Saturday, with the Gmail mailer (GMAIL_USER / GMAIL_APP_PASSWORD)
 * and the Firebase Admin service account (FIREBASE_SA). Same pattern as the
 * Monday 08:00 lockup rota email (scripts/lockup-rota-mail.js): the script
 * works out London time itself, so 09:00 holds across the clock changes.
 *
 * Due: Monday, London time 09:00 to 11:00, once, marked at
 * profitsReminder/sent/<YYYY-MM-DD> (written by the Admin SDK, so no rules change).
 * Skipped: when no used car in this month or last month is missing a profit.
 * Switched on by env PROFITS_REMINDER=1 in the lockup-emails workflow.
 * Never before FIRST_MONDAY (14 December 2026), so the Monday 7 December runs send nothing.
 * Only to WILL_EMAIL. DRY_RUN on the workflow prints what would be sent and marks nothing.
 */
'use strict';
const fs = require('fs'), path = require('path');
const R = require('../lockup-rota.js');            /* R.london(date) -> {date, dow, mins} */
const LINK = 'https://dan-sells.co.uk/profits.html';
const FROM_MINS = 9 * 60, UNTIL_MINS = 11 * 60;
const WILL_EMAIL = 'will.potter@hedinautomotive.co.uk';
const FIRST_MONDAY = '2026-12-14';

const normReg = r => String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const prevMonth = mk => { let y = +mk.slice(0, 4), m = +mk.slice(5, 7) - 1; if (m < 1) { m = 12; y--; } return y + '-' + String(m).padStart(2, '0'); };
const monthName = mk => new Date(mk + '-15T12:00:00Z').toLocaleDateString('en-GB', { month: 'long', timeZone: 'Europe/London' });

/* the board's used rule: dealfile_type Used, or an unlabelled order whose reg is in used stock */
function usedSales(repoDir, mk) {
  const j = f => { try { return JSON.parse(fs.readFileSync(path.join(repoDir, f), 'utf8')); } catch (e) { return null; } };
  const regs = {};
  ['lookup/stock.json', 'lookup/recent.json'].forEach(f => { const d = j(f); if (d && d.cars) Object.keys(d.cars).forEach(k => { regs[normReg(k)] = 1; }); });
  const h = j('sales-orders/handover.json'), seen = {};
  return ((h && h.orders) || []).filter(o => {
    const t = String(o.dealfile_type || '');
    const used = /used/i.test(t) || (!/new/i.test(t) && regs[normReg(o.reg_no)]);
    return used && String(o.delivery_date || o.order_date || '').slice(0, 7) === mk;
  }).map(o => normReg(o.reg_no)).filter(r => r && !seen[r] && (seen[r] = 1));
}

function mail(rows) {
  const total = rows.reduce((a, r) => a + r.missing, 0);
  const subject = 'Monday profits: ' + total + ' used car' + (total === 1 ? '' : 's') + ' still need' + (total === 1 ? 's' : '') + ' a profit';
  const lines = rows.filter(r => r.total).map(r => monthName(r.mk) + ': ' + r.missing + ' of ' + r.total + ' still to enter');
  const text = ['Hi Will,', '', 'Here is your Monday reminder to enter the profits for the used cars sold.', '',
    total + ' used car' + (total === 1 ? '' : 's') + ' still need' + (total === 1 ? 's' : '') + ' a profit', ...lines.map(l => '  * ' + l), '',
    'Enter the profits: ' + LINK, '',
    'The page lists each used car with its registration, exec and date, with a box for the profit. It saves as soon as you tap away or press Enter.', '',
    'Sent every Monday morning from the Ruxley Team app. If every used car already has its profit, no email is sent.', 'Ruxley Team'].join('\n');
  const html = '<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;color:#12263a">' +
    '<div style="background:#0b1220;color:#fff;border-radius:14px 14px 0 0;padding:18px 20px;font-size:18px;font-weight:800">&#128176; Monday profits reminder</div>' +
    '<div style="border:1px solid #d9e3ee;border-top:0;border-radius:0 0 14px 14px;padding:20px"><p style="margin:0 0 12px">Hi Will,</p>' +
    '<p style="margin:0 0 14px">Here is your Monday reminder to enter the profits for the used cars sold.</p>' +
    '<div style="background:#f4f7fb;border-radius:12px;padding:14px 16px;margin:0 0 18px"><p style="margin:0 0 6px;font-size:22px;font-weight:800">' + total + ' used car' + (total === 1 ? '' : 's') + ' still need' + (total === 1 ? 's' : '') + ' a profit</p>' +
    '<ul style="padding-left:18px;margin:6px 0 0">' + lines.map(l => '<li style="margin:4px 0">' + esc(l) + '</li>').join('') + '</ul></div>' +
    '<a href="' + LINK + '" style="display:block;text-align:center;background:#4d94d8;color:#fff;text-decoration:none;font-weight:800;padding:14px;border-radius:12px;font-size:17px">Enter the profits</a>' +
    '<p style="margin:16px 0 0">The page lists each used car with its registration, exec and date, with a box for the profit. It saves as soon as you tap away or press Enter.</p>' +
    '<p style="color:#6b7a8c;font-size:12px;margin:16px 0 0">Sent every Monday morning from the Ruxley Team app. If every used car already has its profit, no email is sent. Ruxley Team</p></div></div>';
  return { subject, text, html };
}

/* db: Admin SDK database. opts: { nowMs, repoDir, dry, sendMail(msg), from, log } */
async function run(db, opts) {
  const say = opts.log || console.log, n = R.london(new Date(opts.nowMs || Date.now()));
  if (process.env.PROFITS_REMINDER !== '1') return { skipped: 'switched off' };
  if (n.date < FIRST_MONDAY) return { skipped: 'before ' + FIRST_MONDAY };
  if (n.dow !== 'mon' || n.mins < FROM_MINS || n.mins >= UNTIL_MINS) return { skipped: 'not Monday morning' };
  if ((await db.ref('profitsReminder/sent/' + n.date).get()).exists()) return { skipped: 'already sent today' };
  const cur = n.date.slice(0, 7), prev = prevMonth(cur), rows = [];
  for (const mk of [cur, prev]) {
    const used = usedSales(opts.repoDir, mk);
    const deals = (await db.ref('profitchallenge/months/' + mk + '/deals').get()).val() || {};
    /* regs are kept apart from profits at profitprivate (Admin SDK reads it); a reg still on a
       public deal from before the move counts too */
    const priv = (await db.ref('profitprivate/months/' + mk).get()).val() || {};
    const have = {};
    Object.values(priv).forEach(d => { if (d && d.reg) have[normReg(d.reg)] = 1; });
    Object.values(deals).forEach(d => { if (d && d.reg) have[normReg(d.reg)] = 1; });
    rows.push({ mk, total: used.length, missing: used.filter(r => !have[r]).length });
  }
  const missing = rows.reduce((a, r) => a + r.missing, 0);
  if (!missing) { say('profits reminder: nothing missing, no email'); return { skipped: 'nothing missing' }; }
  const cfg = WILL_EMAIL;
  const m = mail(rows);
  say((opts.dry ? '[dry] ' : '') + 'Send "' + m.subject + '" to ' + cfg);
  if (opts.dry) return { dry: true, to: cfg, rows };
  await opts.sendMail({ from: { name: 'Ruxley Team', address: opts.from }, to: [cfg], subject: m.subject, text: m.text, html: m.html });
  await db.ref('profitsReminder/sent/' + n.date).set({ ts: Date.now(), missing });
  return { sent: true, to: cfg, rows };
}
module.exports = { run, mail, usedSales };
