/* profits-reminder.js - Monday email to Will: check and correct the estimated used car profits
 * (10 December 2026), and enter any car with no estimate. Was: enter the used car profits.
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
 * Skipped: when there is no estimate to check and no used car in this month or last is missing a profit.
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

const NAMES = { dw: 'Danny Willis', ca: 'Clive Ankomah', ms: 'Mon Singh', kj: 'Karis Johnson', ch: 'Carl Hadwin', ta: 'Tomi Adelaja', dc: 'Dan Cane', ps: 'Patryk Sygiet' };
const gbp = n => (n < 0 ? '\u2212' : '') + '\u00a3' + Math.abs(Math.round(n)).toLocaleString('en-GB');
const short = d => d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' }) : '';

/* Estimated profits (Dan, 10 December 2026): "in wills weekly email invite him the opportunity to
   update/correct the figures". rows: [{ mk, cars: [{reg, exec, estimate, sold}], unassigned: [...], noEst: n }]
   The board calls them estimated, never where they come from; this email is Will's own. */
function mail(rows) {
  const cars = rows.reduce((a, r) => a + r.cars.length, 0), un = rows.reduce((a, r) => a + r.unassigned.length, 0);
  const noEst = rows.reduce((a, r) => a + r.noEst + (r.unpriced || []).length, 0), total = cars + un;
  const losses = rows.reduce((a, r) => a + r.cars.filter(c => c.estimate < 0).length, 0);
  const subject = 'Used Car Profit Challenge: ' + total + ' estimated profit' + (total === 1 ? '' : 's') + ' to check' + (noEst ? ', ' + noEst + ' to enter' : '');
  const text = ['Hi Will,', '', 'The Used Car Profit Challenge board is showing estimated profits for the used cars you have not entered yet, under a red "Profits to be validated" banner.',
    'Please check them and confirm or correct each one. Your figure always replaces the estimate.', ''];
  rows.forEach(r => {
    if (!r.cars.length && !r.unassigned.length && !(r.unpriced || []).length && !r.noEst) return;
    text.push(monthName(r.mk) + ':');
    r.cars.forEach(c => text.push('  * ' + c.reg + '  ' + (NAMES[c.exec] || c.exec) + '  sold ' + short(c.sold) + '  estimated ' + gbp(c.estimate) + (c.estimate < 0 ? '  (A LOSS, counts as \u00a30 on the board)' : '')));
    r.unassigned.forEach(c => text.push('  * ' + c.reg + '  NO EXEC  sold ' + short(c.sold) + '  estimated ' + gbp(c.estimate) + '  (not on the board until it has an exec)'));
    (r.unpriced || []).forEach(c => text.push('  * ' + c.reg + '  ' + (NAMES[c.exec] || 'no exec') + '  sold ' + short(c.sold) + '  NO ESTIMATE: please enter'));
    if (r.noEst) text.push('  * ' + r.noEst + ' more used car' + (r.noEst === 1 ? '' : 's') + ' with no estimate: please enter ' + (r.noEst === 1 ? 'it' : 'them'));
    text.push('');
  });
  text.push('Check and correct them: ' + LINK, '', 'Tap Confirm to accept an estimate, or type the real figure. Losses still count as \u00a30 on the board.', '',
    'Sent every Monday morning from the Ruxley Team app. If there is nothing to check, no email is sent.', 'Ruxley Team');
  const cell = 'padding:7px 8px;border-top:1px solid #e3e9f0;font-size:14px';
  const table = r => '<table style="width:100%;border-collapse:collapse;margin:0 0 6px">' +
    r.cars.map(c => '<tr' + (c.estimate < 0 ? ' style="background:#fdecec"' : '') + '><td style="' + cell + ';font-weight:800;font-family:monospace">' + esc(c.reg) + '</td><td style="' + cell + '">' + esc(NAMES[c.exec] || c.exec) + '<br><span style="color:#6b7a8c;font-size:12px">sold ' + esc(short(c.sold)) + '</span></td>' +
      '<td style="' + cell + ';text-align:right;font-weight:800;' + (c.estimate < 0 ? 'color:#b42318' : '') + '">' + esc(gbp(c.estimate)) + (c.estimate < 0 ? '<br><span style="font-size:11px">loss, \u00a30 on the board</span>' : '') + '</td></tr>').join('') +
    r.unassigned.map(c => '<tr style="background:#fff6db"><td style="' + cell + ';font-weight:800;font-family:monospace">' + esc(c.reg) + '</td><td style="' + cell + ';color:#8a5a00;font-weight:700">No exec<br><span style="font-size:12px;font-weight:400">not on the board until assigned</span></td><td style="' + cell + ';text-align:right;font-weight:800">' + esc(gbp(c.estimate)) + '</td></tr>').join('') +
    (r.unpriced || []).map(c => '<tr style="background:#eef4fb"><td style="' + cell + ';font-weight:800;font-family:monospace">' + esc(c.reg) + '</td><td style="' + cell + '">' + esc(NAMES[c.exec] || 'No exec') + '<br><span style="color:#6b7a8c;font-size:12px">sold ' + esc(short(c.sold)) + '</span></td><td style="' + cell + ';text-align:right;font-weight:800;color:#1c5fa8">No estimate<br><span style="font-size:11px">please enter</span></td></tr>').join('') +
    '</table>' + (r.noEst ? '<p style="margin:0 0 6px;font-size:14px">' + r.noEst + ' more used car' + (r.noEst === 1 ? '' : 's') + ' with no estimate: please enter ' + (r.noEst === 1 ? 'it' : 'them') + '.</p>' : '');
  const html = '<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;color:#12263a">' +
    '<div style="background:#0b1220;color:#fff;border-radius:14px 14px 0 0;padding:18px 20px;font-size:18px;font-weight:800">&#128176; Used Car Profit Challenge &middot; &pound;15k</div>' +
    '<div style="background:#c8102e;color:#fff;padding:8px 20px;font-weight:800;letter-spacing:.08em;font-size:13px">&#9888; PROFITS TO BE VALIDATED</div>' +
    '<div style="border:1px solid #d9e3ee;border-top:0;border-radius:0 0 14px 14px;padding:20px"><p style="margin:0 0 12px">Hi Will,</p>' +
    '<p style="margin:0 0 14px">The board is showing <b>estimated</b> profits for the used cars you have not entered yet. Please check them and confirm or correct each one. Your figure always replaces the estimate.</p>' +
    '<p style="margin:0 0 14px;font-size:20px;font-weight:800">' + total + ' to check' + (losses ? ' &middot; <span style="color:#b42318">' + losses + ' loss' + (losses === 1 ? '' : 'es') + '</span>' : '') + (un ? ' &middot; <span style="color:#8a5a00">' + un + ' with no exec</span>' : '') + '</p>' +
    rows.filter(r => r.cars.length || r.unassigned.length || (r.unpriced || []).length || r.noEst).map(r => '<h3 style="margin:14px 0 6px;font-size:15px">' + esc(monthName(r.mk)) + '</h3>' + table(r)).join('') +
    '<a href="' + LINK + '" style="display:block;text-align:center;background:#4d94d8;color:#fff;text-decoration:none;font-weight:800;padding:14px;border-radius:12px;font-size:17px;margin-top:14px">Check and correct the estimates</a>' +
    '<p style="margin:16px 0 0">Tap Confirm to accept an estimate, or type the real figure. Losses still count as &pound;0 on the board.</p>' +
    '<p style="color:#6b7a8c;font-size:12px;margin:16px 0 0">Sent every Monday morning from the Ruxley Team app. If there is nothing to check, no email is sent. Ruxley Team</p></div></div>';
  return { subject, text: text.join('\n'), html };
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
    /* the estimates scripts/profit-estimates.js keeps for the cars Will has not entered */
    const est = (await db.ref('profitprivate/estimates/' + mk).get()).val() || {}, estRegs = {};
    const cars = Object.keys(est).filter(k => k !== '_meta' && est[k] && est[k].reg && !have[normReg(est[k].reg)])
      .map(k => (estRegs[normReg(est[k].reg)] = 1, est[k])).sort((a, b) => String(a.sold).localeCompare(String(b.sold)));
    const unassigned = (((est._meta || {}).unassigned) || []).filter(c => c && c.reg && !have[normReg(c.reg)]);
    unassigned.forEach(c => { estRegs[normReg(c.reg)] = 1; });
    /* sold used cars with no estimate yet (11 December 2026): listed by name for Will to enter */
    const unpriced = (((est._meta || {}).unpriced) || []).filter(c => c && c.reg && !have[normReg(c.reg)] && !estRegs[normReg(c.reg)]);
    unpriced.forEach(c => { estRegs[normReg(c.reg)] = 1; });
    rows.push({ mk, cars, unassigned, unpriced, noEst: used.filter(r => !have[r] && !estRegs[r]).length });
  }
  const missing = rows.reduce((a, r) => a + r.cars.length + r.unassigned.length + r.unpriced.length + r.noEst, 0);
  if (!missing) { say('profits reminder: nothing to check, no email'); return { skipped: 'nothing missing' }; }
  const cfg = WILL_EMAIL;
  const m = mail(rows);
  say((opts.dry ? '[dry] ' : '') + 'Send "' + m.subject + '" to ' + cfg);
  if (opts.dry) return { dry: true, to: cfg, rows };
  await opts.sendMail({ from: { name: 'Ruxley Team', address: opts.from }, to: [cfg], subject: m.subject, text: m.text, html: m.html });
  await db.ref('profitsReminder/sent/' + n.date).set({ ts: Date.now(), missing });
  return { sent: true, to: cfg, rows };
}
module.exports = { run, mail, usedSales };
