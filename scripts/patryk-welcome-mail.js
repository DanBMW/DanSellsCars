#!/usr/bin/env node
/* Welcome email for Patryk Sygiet, through the existing lockup-emails mailer.
 *
 * Queues one mail on lockupPrivate/notify so it goes from GMAIL_USER
 * (ruxleyusedbmw@gmail.com), from name Hedin Used Cars, on the next
 * lockup-emails Action run.
 *
 * Default is dry. This script does not send mail itself, does not push the
 * repo, and does not write Firebase unless you pass both flags.
 *
 * Usage:
 *   node queue-welcome.js                # write preview only
 *   node queue-welcome.js --preview
 *   node queue-welcome.js --queue --i-have-dans-yes
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const PROJECT = 'forecourt-1b6bc';
const OUT_DIR = '/workspace/patryk-onboarding';
const PRIVATE_DIR = '/tmp/patryk-welcome';
const FROM_NAME = 'Hedin Used Cars';
const FROM_HINT = 'ruxleyusedbmw@gmail.com';
const TO = 'patryk.sygiet1@hedinautomotive.co.uk';
const SUBJECT = 'Welcome to the Ruxley team, Patryk';
const TITLE = 'Welcome to the team';
const BUTTON = 'Create your Ruxley Team login';
const SIGNUP = 'https://dan-sells.co.uk/team.html?signup=1';
const APP = 'https://dan-sells.co.uk/team.html';
const FOOT = 'Hedin BMW Ruxley Team app';
const SIGN = 'Dan';
const MAIL_ID = 'patryk_welcome_20261201';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
function visibleHasDash(s) { return /[\u2013\u2014]| - /.test(s) || /--/.test(s); }

function paras() {
  return [
    'Hi Patryk,',
    "Welcome to the sales team! We're glad you're here.",
    'The Ruxley Team app is where lockup, showroom cover, the team calendar, forecourt checks and the team board all live. Pop it on your phone and you will be set.',
    'Get started in under a minute. Open the button below, type your work email, choose a six digit PIN and press Verify email. Wait up to 60 seconds for our email, then click the link in it to finish signing in. On an iPhone use Safari, then Share and Add to Home Screen. On Android use Chrome, then Install the app.',
    'Hedin Outlook sometimes files the first verification email in Junk or Quarantine, so have a look there if it is not in your inbox. A backup copy from Ruxley Team follows within about 15 minutes in working hours. If you are still stuck, tell me and I can verify you from team admin.',
    'Your usual day off is Thursday. You will not be put on lockup or showroom cover on a Thursday, and the team calendar will show you as off that day.',
    'Lockup is two people together each weekday evening. The app has the checklist (showroom doors, sliding car doors, windows, chargers, used cars, front cars and bollards) and you sign it off there. A Monday morning email goes out with the next fortnight. If you cannot do a night, say so in the app or tell a manager, so someone else can be put on. You will not be given two nights running.',
    'Your first lockup nights are Wednesday 2 December, with Carl, and Friday 11 December, with Clive.',
    'Showroom cover starts for you on Monday 7 December. From then you will be in the cover rota on the days you are in (never Thursday). There are three shifts, two people on each: place 1 is HALO and place 2 is Reception. Weekday times are 09:00 to 12:00, 12:00 to 15:00 and 15:00 to 18:00, a little shorter on Saturday. When you are on, you get an email with two buttons, I am covering and I cannot cover. If you cannot cover you will need to say why, and the next fair person is put on. You can also open showroom cover in the app. The exact shifts are planned on the morning, and the email lands about ten minutes before the shift starts.',
    'The team board hangs in the managers\' office and runs the £15,000 Profit Challenge. I have added you, so any used car deal you do can go against your name. You can open the same board from the app.',
    'The team calendar shows who is in, holidays and days off. Forecourt checks live in the app too, and they use whoever is signed in.',
    'Any questions, just ask me or one of the managers.',
    SIGN
  ];
}

function makeMail() {
  const p = paras();
  const text = p.slice(0, -1).join('\n\n') + '\n\n' + BUTTON + ': ' + SIGNUP + '\n\n' + SIGN + '\n\n' + FOOT;
  const visible = SUBJECT + '\n' + TITLE + '\n' + text + '\n' + BUTTON + '\n' + FOOT + '\n' + SIGN;
  if (visibleHasDash(visible)) throw new Error('visible dash in welcome mail');

  const body = p.slice(0, -1).map(line =>
    '<p style="margin:0 0 14px;line-height:1.55;font-size:16px">' + esc(line) + '</p>'
  ).join('');

  const html =
    '<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;color:#12263a">' +
    '<div style="background:#0b1220;color:#fff;border-radius:14px 14px 0 0;padding:18px 20px;font-size:18px;font-weight:800">&#128075; ' + esc(TITLE) + '</div>' +
    '<div style="border:1px solid #d9e3ee;border-top:0;border-radius:0 0 14px 14px;padding:20px">' +
    body +
    '<p style="margin:0 0 14px;line-height:1.55;font-size:16px">' + esc(SIGN) + '</p>' +
    '<a href="' + esc(SIGNUP) + '" style="display:block;margin:18px 0 6px;text-align:center;background:#4d94d8;color:#fff;text-decoration:none;font-weight:800;padding:16px;border-radius:12px;font-size:18px">' + esc(BUTTON) + '</a>' +
    '<p style="color:#6b7a8c;font-size:12px;margin:16px 0 0">' + esc(FOOT) + '</p></div></div>';

  return {
    id: MAIL_ID,
    to: [TO],
    subject: SUBJECT,
    text,
    html,
    fromName: FROM_NAME,
    kind: 'patryk_welcome',
    ts: Date.now()
  };
}

function previewPage(mail) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Patryk welcome email preview</title>' +
    '<style>body{margin:0;background:#f3f3f3;font-family:-apple-system,Segoe UI,Arial,sans-serif;color:#222}' +
    '.chrome{max-width:560px;margin:0 auto;padding:16px 18px 10px;background:#ececec;border-bottom:1px solid #ddd;font-size:14px;line-height:1.45}' +
    '.chrome b{display:inline-block;min-width:64px;color:#444}' +
    '.wrap{max-width:560px;margin:0 auto;padding:18px 12px 28px;background:#f3f3f3}</style></head><body>' +
    '<div class="chrome"><div><b>From:</b> ' + esc(FROM_NAME) + ' &lt;' + esc(FROM_HINT) + '&gt;</div>' +
    '<div><b>To:</b> ' + esc(TO) + '</div>' +
    '<div><b>Subject:</b> ' + esc(SUBJECT) + '</div></div>' +
    '<div class="wrap">' + mail.html + '</div></body></html>';
}

function rtdbGet(p, dest) {
  const r = spawnSync('firebase', [
    'database:get', p, '--project', PROJECT, '--pretty', '-o', dest, '--non-interactive'
  ], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('firebase get ' + p + ' failed: ' + (r.stderr || r.stdout || r.status));
  const raw = fs.readFileSync(dest, 'utf8');
  return raw.trim() === 'null' ? null : JSON.parse(raw);
}

function rtdbSet(p, obj) {
  const tmp = path.join(PRIVATE_DIR, 'set-' + Date.now() + '-' + Math.random().toString(16).slice(2) + '.json');
  fs.writeFileSync(tmp, JSON.stringify(obj), { mode: 0o600 });
  const r = spawnSync('firebase', [
    'database:set', p, tmp, '--project', PROJECT, '--force', '--non-interactive'
  ], { encoding: 'utf8' });
  fs.unlinkSync(tmp);
  if (r.status !== 0) throw new Error('firebase set ' + p + ' failed: ' + (r.stderr || r.stdout || r.status));
}

function main() {
  const args = new Set(process.argv.slice(2));
  const doQueue = args.has('--queue');
  if (doQueue && !args.has('--i-have-dans-yes')) {
    console.error('Refusing to queue: pass --queue --i-have-dans-yes only after Dan has said yes.');
    process.exit(2);
  }
  const mail = makeMail();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'email-preview.html'), previewPage(mail));
  fs.writeFileSync(path.join(OUT_DIR, 'email-plain.txt'),
    'From: ' + FROM_NAME + ' <' + FROM_HINT + '>\nTo: ' + TO + '\nSubject: ' + SUBJECT + '\n\n' + mail.text + '\n');
  console.log('Wrote ' + OUT_DIR + '/email-preview.html and email-plain.txt');
  console.log('To: ' + TO);
  console.log('Subject: ' + SUBJECT);
  if (!doQueue) {
    console.log('Dry run only. Nothing queued, nothing sent.');
    return;
  }
  fs.mkdirSync(PRIVATE_DIR, { recursive: true, mode: 0o700 });
  const dest = 'lockupPrivate/notify/' + mail.id;
  const existing = rtdbGet('/' + dest, path.join(PRIVATE_DIR, 'existing-welcome.json'));
  if (existing && existing.sent) {
    console.log('Skip, already sent.');
    return;
  }
  if (existing && (existing.html || existing.text)) {
    console.log('Skip, already queued.');
    return;
  }
  const rec = { to: mail.to, subject: mail.subject, text: mail.text, html: mail.html, fromName: mail.fromName, kind: mail.kind, ts: mail.ts };
  rtdbSet('/' + dest, rec);
  console.log('Queued as ' + mail.id + '. The lockup-emails Action will send from GMAIL_USER on the next run.');
}

if (require.main === module) main();
module.exports = { SUBJECT, TITLE, BUTTON, FOOT, SIGN, SIGNUP, TO, FROM_NAME, MAIL_ID, makeMail, visibleHasDash, paras };
