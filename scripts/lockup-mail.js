#!/usr/bin/env node
/* Lockup emails, run by the lockup-emails GitHub Action every 15 minutes
 * on weekday and Saturday afternoons. It works out UK time itself, so the
 * cron covers both BST and GMT and this decides what is due:
 *   5pm Mon to Fri  reminder to both people on the rota (4pm Saturday: managers)
 *   6:05pm          nudge to tonight's people if still unsigned (5:05pm Sat)
 *   6:30pm          managers (5:30pm Sat), if nobody has signed, or with any issues noted
 *   Monday 08:00    the next two weeks of rota to the team (scripts/lockup-rota-mail.js, needs ROTA_WEEKLY=1)
 * It also sends any queued manager notifications (lockup/notify, written by
 * the page for absences, cover and holidays) on every run, marking each sent.
 * Each send is marked under lockup/mail/<date>/<kind>, so a repeat or late run
 * never sends twice. If this week's rota is missing it generates it with the
 * same lockup-rota.js the page uses. It also does any Secret Santa draw that
 * an organiser asked for (scripts/santa-draw.js).
 *
 * Before the queue it runs scripts/forecourt-auto.js (the fortnightly forecourt
 * check, off by default), and after everything scripts/forecourt-mail.js (08:30
 * forecourt reminder). A queued entry with csv + csvName goes with the CSV attached.
 *
 * Env: FIREBASE_SA (service account JSON), GMAIL_USER, GMAIL_APP_PASSWORD,
 *      optional MAIL_FROM_NAME, DRY_RUN=1 (print, send nothing), NOW (ISO, for tests),
 *      LAUNCH_EMAIL=1 (one-off showroom cover launch mail to the live team; once only).
 * Needs: npm i firebase-admin nodemailer
 */
'use strict';
const R = require('../lockup-rota.js');
const RR = require('../reception-rota.js');
const SITE = 'https://dan-sells.co.uk/lockup.html';
const DRY = !!process.env.DRY_RUN;
/* Test mode: lockup/config/testMode (missing = on). Everything is read from and
   written to lockupTest/, staff emails go to TEST_EXEC, manager emails only to
   TEST_MGR, and subjects start [TEST]. Real lockup/ is not touched. */
const TEST_EXEC = 'daniel.cane@hedinautomotive.co.uk', TEST_MGR = 'nathan.jobson@hedinautomotive.co.uk';
let ROOT = 'lockup', TEST = false;
/* Lockup completed emails only for records signed after this went live (27 Oct 2026, 09:05 UK). */
const COMPLETED_FROM = Date.parse('2026-10-27T09:05:00Z');
/* Soft-launch: BCC Dan on every showroom-cover (rc_*) system email through 12 Nov 2026 UK. */
const RC_BCC_UNTIL = '2026-11-12';
const RC_BCC_ADDR = 'daniel.cane@hedinautomotive.co.uk';
function rcBccFor(id, nowMs) {
  if (!id || id.indexOf('rc_') !== 0) return [];
  const d = R.london(new Date(nowMs)).date;
  if (d > RC_BCC_UNTIL) return [];
  return [RC_BCC_ADDR];
}

/* Secret Santa emails carry a personal link (and, at launch, a giftee). Once one
   has gone out, nothing of it is kept but the marker that stops a resend: the
   lockup tree is world readable, and the opt in emails of 10 November sat there
   whole with every link in them. The first run after this scrubs those too. */
const SANTA = /^santa/;
async function scrubSanta(db, queue, paths, root, dry, log) {
  let n = 0;
  for (const id of Object.keys(queue)) {
    const q = queue[id];
    if (!SANTA.test(id) || !q || !q.sent || (q.html == null && q.text == null)) continue;
    if (!dry) await db.ref(paths[id] || root + '/notify/' + id).update({ html: null, text: null, scrubbed: Date.now() });
    n++;
  }
  if (n) log((dry ? '[dry] ' : '') + 'Scrubbed ' + n + ' sent Secret Santa email' + (n === 1 ? '' : 's'));
  return n;
}

async function main() {
  const admin = require('firebase-admin');
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)),
    databaseURL: 'https://forecourt-1b6bc-default-rtdb.europe-west1.firebasedatabase.app'
  });
  const db = admin.database();
  const nowMs = process.env.NOW ? Date.parse(process.env.NOW) : Date.now();
  const n = R.london(new Date(nowMs));
  console.log('UK now', n.date, n.dow, Math.floor(n.mins / 60) + ':' + String(n.mins % 60).padStart(2, '0'));
  /* "Reload every screen" from a manual run (Dan, 1 December 2026: "Push refresh"): the
     same timestamp the board's manager panel writes. Screens act on one newer than their
     own load and under two minutes old, so it is the real clock, written first thing. */
  if (process.env.BOARD_RELOAD) {
    if (DRY) console.log('[dry] would reload every board screen');
    else { await db.ref('boardcontrol/reload').set(Date.now()); console.log('Board: reload every screen sent'); }
  }

  TEST = (await db.ref('lockup/config/testMode').get()).val() !== false;
  ROOT = TEST ? 'lockupTest' : 'lockup';
  /* Time off taken back out from here, once (Dan, 9 December 2026: "Tomi is shown as away this week,
     but he is here"). Managers now do this themselves with Not away on the calendar; this list is for
     a record that has to go before anyone can tap it. Real mode only; a record already cancelled is
     left alone, so an entry here does nothing after its first run. */
  const NOT_AWAY = ['sh_-P8KYh9TGQl6PxJq8VHr_a'];   /* Tomi, holiday 8 to 27 December 2026, entered by mistake */
  if (!TEST) for (const key of NOT_AWAY) {
    try {
      const a = (await db.ref('lockup/absences/' + key).get()).val();
      if (!a || a.status === 'cancelled') continue;
      if (DRY) { console.log('[dry] would cancel absence', key, a.personId, a.from, a.to); continue; }
      await db.ref('lockup/absences/' + key + '/status').set('cancelled');
      if (a.req) { const q = (await db.ref('shifts/requests/' + a.req).get()).val(); if (q && q.status === 'approved') await db.ref('shifts/requests/' + a.req + '/status').set('cancelled'); }
      await db.ref('shifts/audit').push({ what: a.personId + ' not away: removed ' + (a.note || a.kind) + ' ' + a.from + ' to ' + a.to + ' (entered by mistake, Dan)', ts: Date.now() });
      console.log('Not away: cancelled', key, a.personId, a.from, 'to', a.to);
    } catch (e) { console.error('not away failed', key, e && e.message); }
  }
  /* Secret Santa: the draw, the launch and its emails, done here server side so no
     browser ever holds the whole list (scripts/santa-draw.js). Anything it queues goes
     out below in this same run. Never stops lockup. */
  if (!DRY) { try { await require('./santa-draw.js').run(db, { nowMs, notifyRoot: ROOT + '/notify' }); } catch (e) { console.error('santa failed', e && e.message); } }
  /* Team login: our own backup verification email, admin approvals and the log
     (scripts/auth-help.js). Logins are real in test mode too. Never stops lockup. */
  try {
    const r = await require('./auth-help.js').run(db, { auth: admin.auth(), nowMs, dry: DRY, from: process.env.GMAIL_USER, sendMail: m => transport().sendMail(m) });
    if (r.mailed.length || r.verified.length || r.failed.length) console.log('auth-help', JSON.stringify(r));
  } catch (e) { console.error('auth-help failed', e && e.message); }
  /* Estimated used car profits (scripts/profit-estimates.js): fill the board for the cars Will
     has not entered yet, before the reminder reads them. Only with PROFIT_EST_KEY. Never stops lockup. */
  {
    /* the outcome is also kept at profitchallenge/estimatesStatus (no figures or regs in it), so
       the PC can see why the board has no estimates without reading the Actions log */
    let status;
    try {
      const r = await require('./profit-estimates.js').sync(db, { dry: DRY, repoDir: require('path').join(__dirname, '..'), keyB64: process.env.PROFIT_EST_KEY });
      if (r.skipped) console.log('profit estimates skipped:', r.skipped);
      status = r.skipped ? 'skipped: ' + r.skipped : 'ok: ' + r.shown + ' on the board';
    } catch (e) { console.error('profit estimates failed', e && e.message); status = 'failed: ' + String(e && e.message).slice(0, 200); }
    if (!DRY) await db.ref('profitchallenge/estimatesStatus').set({ at: Date.now(), status }).catch(() => {});
  }
  /* Monday profits reminder to Will (scripts/profits-reminder.js), Mondays 09:00 to 11:00
     London, once, from Monday 14 December 2026. Only when PROFITS_REMINDER=1. Never stops lockup. */
  try {
    const r = await require('./profits-reminder.js').run(db, { nowMs, dry: DRY, repoDir: require('path').join(__dirname, '..'), from: process.env.GMAIL_USER, sendMail: m => transport().sendMail(m) });
    if (r.sent || r.dry) console.log('profits reminder', JSON.stringify(r));
  } catch (e) { console.error('profits reminder failed', e && e.message); }
  console.log(TEST ? 'TEST MODE: using lockupTest/, emails to ' + TEST_EXEC + ' and ' + TEST_MGR : 'Real mode');
  let cfg = (await db.ref(ROOT + '/config').get()).val();
  if (TEST && (!cfg || !cfg.seeded)) { cfg = Object.assign(R.defaults(), { seeded: Date.now() }); if (!DRY) await db.ref(ROOT + '/config').set(cfg); console.log('Seeded test config'); }
  if (!cfg) { console.log('No lockup config yet (open lockup.html once).'); return done(admin); }

  let bank = {};
  try {
    const j = await (await fetch('https://www.gov.uk/bank-holidays.json')).json();
    j['england-and-wales'].events.forEach(e => { bank[e.date] = { label: e.title }; });
  } catch (e) { console.log('Bank holidays unavailable, carrying on'); }
  const hol = Object.assign({}, bank, cfg.holidays || {});

  const weeks = (await db.ref(ROOT + '/weeks').get()).val() || {};
  for (const w of [n.week, R.shiftWeek(n.week, 1)]) {
    if (R.needsWeek(weeks[w])) { const prior = Object.assign({}, weeks); delete prior[w]; weeks[w] = R.generate(w, cfg.team || {}, prior); if (!DRY) await db.ref(ROOT + '/weeks/' + w).set(weeks[w]); console.log('Generated rota', w, weeks[w].days); }
  }

  /* absences: seed any missing, then re-pair today's and later unsigned nights */
  const team0 = cfg.team || {}, nm = id => (team0[id] || (cfg.managers || {})[id] || {}).name || id;
  const absences = (await db.ref(ROOT + '/absences').get()).val() || {};
  const seededNow = [];
  for (const id of Object.keys(R.SEED_ABSENCES)) {
    if (absences[id]) continue;
    seededNow.push(id);
    absences[id] = Object.assign({ ts: Date.now() }, R.SEED_ABSENCES[id]);
    if (!DRY) await db.ref(ROOT + '/absences/' + id).set(absences[id]);
    console.log('Seeded absence', id);
  }
  const allRecs = (await db.ref(ROOT + '/records').get()).val() || {};
  const signed = {}; Object.keys(allRecs).forEach(d => { signed[d] = 1; });
  const changes = R.applyAbsences(weeks, team0, absences, n.date, signed);
  for (const c of changes) {
    console.log('Re-paired', c.date, nm(c.out), '->', c.in ? nm(c.in) : 'nobody', 'now', c.pair.map(nm).join(' and '));
    if (!DRY) await db.ref(ROOT + '/weeks/' + c.week + '/days/' + c.dow).set(c.pair);
  }

  /* fixed nights (e.g. Chloe and Molly on Mondays), from tomorrow, once per night */
  const fx = R.applyFixed(weeks, team0, absences, n.date, signed);
  for (const c of fx) console.log('Fixed night', c.date, nm(c.out), '->', nm(c.in), 'now', c.pair.map(nm).join(' and '));
  for (const m of (fx.fixedMarks || [])) if (!DRY) await db.ref(ROOT + '/weeks/' + m.week).update({ ['days/' + m.dow]: weeks[m.week].days[m.dow], ['fixedDone/' + m.dow]: m.key });

  /* queued notifications from lockup.html: absences, cover, holidays */
  const mgrList = TEST ? [TEST_MGR] : Object.values(cfg.managers || {}).map(m => m.email).filter(Boolean);
  /* automatic fortnightly forecourt check: queues its emails here, so they go
     out below in this same run (scripts/forecourt-auto.js, off unless
     forecourt/auto/config/enabled is true). A failure never stops lockup. */
  try {
    const FA = require('./forecourt-auto.js'), repoDir = require('path').join(__dirname, '..'), ls = FA.loadStock(repoDir);
    console.log('[forecourt auto] stock from ' + ls.from + ', ' + Object.values(ls.stock).filter(c => c.source === 'forecourt' && c.status === 'in_stock').length + ' Ruxley cars');
    await FA.run({ db, root: ROOT, nowMs, dry: DRY, hol, absences, lockupCfg: cfg, stock: ls.stock, stockGeneratedAt: ls.generatedAt,
      stockFresh: process.env.GITHUB_REPOSITORY ? () => FA.stockFresh({ repo: process.env.GITHUB_REPOSITORY, token: process.env.GITHUB_TOKEN, repoDir }) : null });
  } catch (e) { console.error('forecourt auto failed', e); }
  /* showroom cover (scripts/reception-mail.js): plans each open day, reading the appointment feed
     at 07:30 (today, and re-checks it) and at 17:30 (tomorrow), and queues the emails in this run */
  try {
    const RC = require('./reception-mail.js');
    const RROOT = RR.RECEPTION_ROOT;
    const rc = await RC.load(db, RROOT, TEST ? 'shiftsTest' : 'shifts');
    const tom = R.addDays(n.date, 1);
    /* a one off fresh start for a day (workflow input reception_reset = that date, sent by hand): clears the day's
       plan and its cover emails (sent or not), so the day is planned again from the calendar and the rota. */
    if (process.env.RECEPTION_RESET === n.date && !DRY) {
      await db.ref(RROOT + '/reception/' + n.date).remove();
      const allNotify = (await db.ref(ROOT + '/notify').get()).val() || {};
      for (const id of Object.keys(allNotify)) if (/^rc/.test(id) && id.indexOf(n.date) >= 0) await db.ref(ROOT + '/notify/' + id).remove();
      const allPriv = (await db.ref('lockupPrivate/notify').get()).val() || {};
      for (const id of Object.keys(allPriv)) if (/^rc/.test(id) && id.indexOf(n.date) >= 0) await db.ref('lockupPrivate/notify/' + id).remove();
      if (rc.reception) delete rc.reception[n.date];
      console.log('Cover reset for', n.date, '(plan and cover emails cleared)');
    }
    const markOf = async d => (await db.ref(RROOT + '/reception/' + d + '/_day').get()).val() || {};
    const todayMark = await markOf(n.date), tomMark = await markOf(tom);
    const needToday = n.mins >= 7 * 60 + 30 && (!todayMark.plannedAt || !todayMark.rechecked);
    const needTomorrow = n.mins >= 17 * 60 + 30 && !tomMark.plannedAt;
    const feedToday = needToday ? await RC.readBusy(n.date) : null;
    const feedTomorrow = needTomorrow ? await RC.readBusy(tom) : null;
    /* cover emails with a personal link sit on the private queue (lockupPrivate/notify), so
       both queues count when deciding whether an email has already been queued */
    const notifySnap = Object.assign({}, (await db.ref(ROOT + '/notify').get()).val() || {}, TEST ? {} : ((await db.ref('lockupPrivate/notify').get()).val() || {}));
    const rq = RC.makeQueue(db, ROOT, notifySnap);
    const base = { db, root: RROOT, logRoot: RR.RECEPTION_LOG, n, dry: DRY, team: team0, managers: cfg.managers || {}, cfg,
      testExec: TEST ? TEST_EXEC : null, queueAdd: (id, rec, dry) => rq.add(id, rec, dry), log: console.log,
      /* personal no sign in links (cover.html) only in live mode, where the private queue is sent */
      links: !TEST, nowMs,
      reception: rc.reception, absences, absRoot: ROOT, shiftCfg: rc.shiftCfg, bh: rc.bh, holidays: hol, closed: {},
      notify: notifySnap };
    const rToday = await RC.run(Object.assign({}, base, { date: n.date, planAt: 7 * 60 + 30, recheck: !!feedToday,
      busy: feedToday ? feedToday.busy : null, feedFailed: needToday && !feedToday }));
    console.log('Showroom cover today', JSON.stringify(Object.assign({}, rToday, { saidOut: (rToday.saidOut || []).length })));
    const saidOut = [].concat(rToday.saidOut || []);
    if (needTomorrow) {
      const rTom = await RC.run(Object.assign({}, base, { date: tom, planAt: 0, busy: feedTomorrow ? feedTomorrow.busy : null, feedFailed: !feedTomorrow }));
      console.log('Showroom cover tomorrow', JSON.stringify(Object.assign({}, rTom, { saidOut: (rTom.saidOut || []).length })));
      saidOut.push.apply(saidOut, rTom.saidOut || []);
    }
    /* somebody said "I am not in today" on cover: that is now an absence for the day (reception-mail.js),
       so the lockup night is re-paired in this same run rather than the next, and the managers get the
       usual lockup re-paired email when it moved them (the seededNow queue below). */
    if (saidOut.length) {
      const ch3 = R.applyAbsences(weeks, team0, absences, n.date, signed);
      for (const c of ch3) {
        console.log('Re-paired', c.date, nm(c.out), '->', c.in ? nm(c.in) : 'nobody', 'now', c.pair.map(nm).join(' and '));
        if (!DRY) await db.ref(ROOT + '/weeks/' + c.week + '/days/' + c.dow).set(c.pair);
        changes.push(c);
      }
      for (const so of saidOut) if (ch3.some(c => c.out === so.personId)) seededNow.push(so.id);
    }
    await rq.flush();
  } catch (e) { console.error('showroom cover failed', e); }
  /* the live database rules must be the ones on main (scripts/rules-drift.js): Dan is emailed once per version when not */
  try {
    const RD = require('./rules-drift.js');
    const rd = await RD.check({
      dbUrl: 'https://forecourt-1b6bc-default-rtdb.europe-west1.firebasedatabase.app',
      getToken: async () => (await admin.app().options.credential.getAccessToken()).access_token,
      repoText: require('fs').readFileSync(require('path').join(__dirname, '..', 'database.rules.json'), 'utf8')
    });
    if (rd.error) console.log('Rules check: could not read the live rules (' + rd.error + ')');
    else if (rd.same) console.log('Rules check: live rules match main');
    else {
      console.log('Rules check: live rules differ from main: ' + rd.diffs.join('; '));
      const m = RD.driftMail(rd, 'daniel.cane@hedinautomotive.co.uk');
      const qid = m.id; delete m.id;
      if (!DRY && !((await db.ref(ROOT + '/notify/' + qid).get()).val())) await db.ref(ROOT + '/notify/' + qid).set(Object.assign({ kind: 'rules' }, m));
    }
  } catch (e) { console.error('rules check failed', e); }

  const queue = (await db.ref(ROOT + '/notify').get()).val() || {};
  for (const id of seededNow) {
    if (queue[id]) continue;
    const a = absences[id], ch = changes.filter(c => c.out === a.personId && c.date >= a.from && c.date <= a.to);
    queue[id] = { kind: 'absence', ts: Date.now(), subject: nm(a.personId) + ' off ' + a.from + ', lockup re-paired',
      lines: [a.note || nm(a.personId) + ' is away.'].concat(ch.map(c => c.date + ': ' + nm(c.out) + ' out, ' + (c.in ? nm(c.in) + ' in' : 'nobody free') + '. Now on: ' + c.pair.map(nm).join(' and ') + (c.note ? '. ' + c.note : ''))) };
    if (!DRY) await db.ref(ROOT + '/notify/' + id).set(queue[id]);
  }
  /* A queued entry can also carry: sendAfter (ms, held until then), to
     ('team' | 'managers' | [emails]), html + text (sent as is), fromName. */
  const teamList = TEST ? [TEST_EXEC] : Object.values(cfg.team || {}).filter(t => t.active !== false).map(t => t.email).filter(Boolean);

  /* One-off showroom cover launch email (workflow_dispatch launch_email=true).
     Always uses the LIVE lockup/config team + managers, and a one-shot Firebase flag.
     Never fires from the cron alone. */
  if (process.env.LAUNCH_EMAIL === '1') {
    try {
      const Launch = require('./showroom-cover-launch-mail.js');
      const liveCfg = (await db.ref('lockup/config').get()).val() || cfg;
      await Launch.maybeSend({ db, transport: DRY ? null : transport(), dry: DRY, fromAddress: process.env.GMAIL_USER, cfg: liveCfg, log: console.log });
    } catch (e) { console.error('launch email failed', e); }
  }

  /* lockupPrivate/notify is the same queue but not publicly readable (the
     database rules give it no read), for one off emails that carry the
     manager PIN. Only the Action's service account can read or write it. */
  const paths = {};
  Object.keys(queue).forEach(id => { paths[id] = ROOT + '/notify/' + id; });
  if (!TEST) {
    const priv = (await db.ref('lockupPrivate/notify').get()).val() || {};
    Object.keys(priv).forEach(id => { queue[id] = priv[id]; paths[id] = 'lockupPrivate/notify/' + id; });
  }
  /* Secret Santa emails carry a personal link (and, at launch, a giftee). Once one
     has gone out, nothing of it is kept but the marker that stops a resend: the
     lockup tree is world readable, and the opt in emails of 10 November sat there
     whole with every link in them. This also scrubs those on the first run. */
  await scrubSanta(db, queue, paths, ROOT, DRY, console.log);
  /* one email Gmail refuses (18 November 13:53: 421 Temporary System Problem) used to end the whole
     run, so every email after it waited for the next run, and so did the lockup reminders below.
     Now that one stays unsent and is tried again next run, and the rest still go. */
  const sendFailures = await sendQueue(queue, nowMs, async (id, q) => {
    /* cover emails (rcTest) go only to the two test addresses, whatever the live switch says */
    const to = q.rcTest ? (q.to === 'managers' ? [TEST_MGR] : [TEST_EXEC]) : q.to === 'team' ? teamList : Array.isArray(q.to) ? (TEST ? [TEST_EXEC] : q.to) : mgrList;
    if (!to.length) { console.log('Notification', id, 'waiting, no recipients set'); return; }
    if (q.html) {
      const subject = (TEST || q.rcTest ? '[TEST] ' : '') + q.subject;
      const bcc = rcBccFor(id, nowMs);
      console.log((DRY ? '[dry] ' : '') + 'Send "' + subject + '" to ' + to.join(', ') + (bcc.length ? ' (bcc Dan)' : ''));
      if (DRY) console.log(/^lockupPrivate\//.test(paths[id] || '') ? '(private: text not printed)' : (q.text || ''));
      else await transport().sendMail(Object.assign({ from: { name: q.fromName || process.env.MAIL_FROM_NAME || 'Hedin Used Cars', address: process.env.GMAIL_USER }, to, subject, text: q.text || '', html: q.html }, bcc.length ? { bcc } : {}, q.csv ? { attachments: [{ filename: q.csvName || 'forecourt.csv', content: q.csv, contentType: 'text/csv' }] } : {}));
    } else {
      const lines = Array.isArray(q.lines) ? q.lines : Object.values(q.lines || {});
      await send(transport(), to, q.subject, 'Hi all,', lines.slice(0, 1), lines.slice(1), 'See the rota');
    }
    if (!DRY) {
      if (SANTA.test(id)) await db.ref(paths[id] || ROOT + '/notify/' + id).update({ sent: Date.now(), html: null, text: null });
      else await db.ref((paths[id] || ROOT + '/notify/' + id) + '/sent').set(Date.now());
    }
  }, msg => console.error(msg));
  /* the run still shows as failed in Actions, after everything else has gone */
  if (sendFailures.length) process.exitCode = 1;

  /* Lockup completed: one email to the managers for each signed record, with
     the checklist (done and not done) and the signature images attached inline.
     Checks today and yesterday (late sign offs), marked under
     mail/<date>/signed/<recordId> so each record is only sent once. */
  {
    const mgrTo = TEST ? [TEST_MGR] : Object.values(cfg.managers || {}).map(m => m.email).filter(Boolean);
    for (const d of [R.addDays(n.date, -1), n.date]) {
      const rs = (await db.ref(ROOT + '/records/' + d).get()).val() || {};
      const sentMarks = ((await db.ref(ROOT + '/mail/' + d + '/signed').get()).val()) || {};
      for (const rid of Object.keys(rs)) {
        if (sentMarks[rid]) continue;
        if (!(rs[rid].ts >= COMPLETED_FROM)) continue; /* signed before this email existed */
        if (!mgrTo.length) { console.log('Lockup completed email waiting, no manager emails set'); break; }
        const m = completedMail(rs[rid], rid, d);
        console.log((DRY ? '[dry] ' : '') + 'Send "' + m.subject + '" to ' + mgrTo.join(', '));
        if (DRY) { console.log(m.text); continue; }
        await transport().sendMail({ from: { name: process.env.MAIL_FROM_NAME || 'Hedin Used Cars', address: process.env.GMAIL_USER }, to: mgrTo, subject: m.subject, text: m.text, html: m.html, attachments: m.attachments });
        await db.ref(ROOT + '/mail/' + d + '/signed/' + rid).set({ ts: Date.now(), to: mgrTo.join(', ') });
      }
    }
  }

  /* Monday 08:00 UK rota email for the next two weeks (scripts/lockup-rota-mail.js).
     On while ROTA_WEEKLY=1 in the workflow; ROTA_NOW=1 sends one now. */
  try {
    const RM = require('./lockup-rota-mail.js');
    const mailToday = (await db.ref(ROOT + '/mail/' + n.date).get()).val() || {};
    const force = process.env.ROTA_NOW === '1';
    if (force || RM.due(n, cfg, mailToday)) {
      const from = RM.fromDateFor(n, process.env.ROTA_FROM);
      for (const w of [R.isoWeek(from), R.shiftWeek(R.isoWeek(from), 1)]) {
        if (R.needsWeek(weeks[w])) { const prior = Object.assign({}, weeks); delete prior[w]; weeks[w] = R.generate(w, cfg.team || {}, prior); if (!DRY) await db.ref(ROOT + '/weeks/' + w).set(weeks[w]); console.log('Generated rota', w, weeks[w].days); }
      }
      const ch2 = R.applyAbsences(weeks, cfg.team || {}, absences, n.date, signed);
      for (const c of ch2) if (!DRY) await db.ref(ROOT + '/weeks/' + c.week + '/days/' + c.dow).set(c.pair);
      const fx2 = R.applyFixed(weeks, cfg.team || {}, absences, n.date, signed);
      for (const m2 of (fx2.fixedMarks || [])) if (!DRY) await db.ref(ROOT + '/weeks/' + m2.week).update({ ['days/' + m2.dow]: weeks[m2.week].days[m2.dow], ['fixedDone/' + m2.dow]: m2.key });
      /* the calendar's settings and bank holiday rota, so the who's-in section and the calendar agree */
      const SR = TEST ? 'shiftsTest' : 'shifts';
      const shiftsCfg = (await db.ref(SR + '/config').get()).val() || {};
      const shiftsBh = (await db.ref(SR + '/bh').get()).val() || {};
      /* the who's in section is held until launch: set ROTA_WHOS_IN=1 in the workflow to switch it on */
      const WHOS_IN = process.env.ROTA_WHOS_IN === '1';
      const m = RM.build({ fromDate: from, weeks, team: cfg.team || {}, absences, hol, test: TEST, cfg,
        shifts: !WHOS_IN ? undefined : { config: shiftsCfg, bh: shiftsBh, holidays: hol, closed: cfg.holidays || {}, absences, team: cfg.team || {}, managers: cfg.managers || {}, today: n.date } });
      const cc = TEST ? [] : mgrList;
      if (!teamList.length) console.log('Rota email due but no team emails set');
      else {
        console.log((DRY ? '[dry] ' : '') + 'Send "' + m.subject + '" to ' + teamList.join(', ') + (cc.length ? ' cc ' + cc.join(', ') : ''));
        if (DRY) console.log(m.text);
        else {
          await transport().sendMail({ from: { name: process.env.MAIL_FROM_NAME || 'Hedin Used Cars', address: process.env.GMAIL_USER }, to: teamList, cc, subject: m.subject, text: m.text, html: m.html });
          await db.ref(ROOT + '/mail/' + n.date + '/rota').set({ ts: Date.now(), from, to: teamList.join(', '), cc: cc.join(', ') });
        }
      }
    }
  } catch (e) { console.error('rota email failed', e); }

  const on = R.onFor(n.date, weeks[n.week], hol, cfg, absences);
  if (on.kind === 'closed') { console.log('Closed today'); return done(admin); }

  const recsObj = (await db.ref(ROOT + '/records/' + n.date).get()).val() || {};
  const recs = Object.values(recsObj).sort((a, b) => a.ts - b.ts);
  const mail = (await db.ref(ROOT + '/mail/' + n.date).get()).val() || {};
  const team = cfg.team || {}, mgrs = cfg.managers || {};
  const mgrEmails = TEST ? [TEST_MGR] : Object.values(mgrs).map(m => m.email).filter(Boolean);
  const people = (on.ids || []).map(id => team[id] || mgrs[id]).filter(Boolean);
  const satNamed = on.kind === 'managers' && people.length > 0;
  const names = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : (l[0] || '');
  const dayName = R.DAY_NAMES[n.dow];
  const remindAt = on.kind === 'managers' ? R.REMIND_SAT_MINS : R.REMIND_MINS;
  const list = Object.keys(cfg.checklist || {}).filter(k => cfg.checklist[k].active !== false)
    .sort((a, b) => (cfg.checklist[a].order || 0) - (cfg.checklist[b].order || 0)).map(k => cfg.checklist[k].label);
  const tx = transport();
  void tx;

  /* reminder: due from 5pm (4pm Sat) until 9pm, skipped once signed */
  let remindedNow = false;
  if (n.mins >= remindAt && n.mins < 21 * 60 && !mail.remind && !recs.length) {
    let to, hi;
    if (on.kind === 'managers' && !satNamed) { to = mgrEmails; hi = 'Hi all'; }
    else if (people.length) { to = TEST ? [TEST_EXEC] : people.map(p => p.email).filter(Boolean); hi = 'Hi ' + names(people.map(p => p.name)); }
    else { to = mgrEmails; hi = 'Hi all, nobody is on the lockup rota tonight'; }
    if (to.length) {
      await send(tx, to, (on.kind === 'managers' && !satNamed ? 'Managers lockup tonight' : people.length > 1 ? 'Lockup tonight: ' + names(people.map(p => p.name)) : "It's your lockup tonight") + ', ' + dayName,
        hi + ',', [
          on.kind === 'managers' && !satNamed ? "It's Saturday, so it's managers' lockup tonight." : people.length > 1 ? "You're on lockup together tonight. Either of you can start the checklist." : people.length ? "You're on lockup tonight." : 'Please pick someone to lock up.',
          'Tick each one off on your phone as you go, then sign:'
        ], list, 'Start lockup');
      await mark(db, n.date, 'remind', to); remindedNow = true;
    } else console.log('Reminder due but no email address set');
  }

  /* 6:05pm (5:05pm Sat) nudge to tonight's people if still unsigned. Only in the window
     before 6:30pm, so a late run that is already due the manager email skips
     it, and never in the same run as the first reminder. */
  if (n.mins >= R.nudgeAt(n.dow) && n.mins < R.escalateAt(n.dow) && !mail.nudge && !recs.length && !remindedNow) {
    const to = on.kind === 'managers' && !satNamed ? mgrEmails : people.length ? (TEST ? [TEST_EXEC] : people.map(p => p.email).filter(Boolean)) : [];
    if (to.length) {
      const hi = on.kind === 'managers' && !satNamed ? 'Hi all' : 'Hi ' + names(people.map(p => p.name));
      await send(tx, to, 'Lockup not signed yet, ' + dayName, hi + ',',
        ['Just a nudge: tonight\u2019s lockup hasn\u2019t been signed off yet.', 'If it\u2019s done, tick it off and sign on your phone in a minute. The managers get an email at ' + (n.dow === 'sat' ? '5:30pm' : '6:30pm') + ' if it\u2019s still open.'], [], 'Sign off lockup');
      await mark(db, n.date, 'nudge', to);
    } else console.log('Nudge due but no email address set');
  }

  /* 6:30pm: not signed, or signed with issues */
  if (n.mins >= R.escalateAt(n.dow) && !mail.escalate && mgrEmails.length) {
    const who = on.kind === 'managers' && !satNamed ? 'managers' : people.length ? names(people.map(p => p.fullName || p.name)) : 'nobody on the rota';
    if (!recs.length) {
      await send(tx, mgrEmails, 'Lockup not signed, ' + dayName, 'Hi all,',
        ['Tonight\u2019s lockup hasn\u2019t been signed off yet.', 'On the rota: ' + who + '.', 'Please check the building is secure.'], list, 'Open lockup');
      await mark(db, n.date, 'escalate', mgrEmails);
    } else {
      const issues = [];
      recs.forEach(r => Object.values(r.items || {}).forEach(i => { if (!i.done || i.note) issues.push(i.label + (i.done ? '' : ' (not done)') + (i.note ? ': ' + i.note : '') + (i.photo ? ' [photo on record]' : '')); }));
      const r = recs[0];
      if (issues.length) {
        await send(tx, mgrEmails, 'Lockup signed with notes, ' + dayName, 'Hi all,',
          ['Lockup was signed by ' + r.signedByName + (r.presentNames && r.presentNames !== r.signedByName ? ' (there: ' + r.presentNames + ')' : '') + ' at ' + new Date(r.ts).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' }) + (r.coveringFor ? ', covering for ' + names(r.coveringFor.split(',').map(id => (team[id] || {}).name || id)) : '') + '.', 'Notes from tonight:'], issues, 'See the record');
      } else console.log('Signed, nothing to report');
      await mark(db, n.date, 'escalate', issues.length ? mgrEmails : []);
    }
  }
  return done(admin);
}

function transport() {
  if (DRY) return null;
  const nodemailer = require('nodemailer');
  return nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function send(tx, to, subject, hi, lines, bullets, cta) {
  if (TEST) subject = '[TEST] ' + subject;
  const text = [hi, '', ...lines, '', ...bullets.map(b => '  * ' + b), '', cta + ': ' + SITE, '', 'Hedin BMW Ruxley lockup'].join('\n');
  const html = '<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;color:#12263a">' +
    '<div style="background:#0b1220;color:#fff;border-radius:14px 14px 0 0;padding:18px 20px;font-size:18px;font-weight:800">&#128273; ' + esc(subject) + '</div>' +
    '<div style="border:1px solid #d9e3ee;border-top:0;border-radius:0 0 14px 14px;padding:20px"><p style="margin:0 0 12px">' + esc(hi) + '</p>' +
    lines.map(l => '<p style="margin:0 0 10px">' + esc(l) + '</p>').join('') +
    (bullets.length ? '<ul style="padding-left:18px;margin:8px 0 18px">' : '<div style="height:8px"></div>') + bullets.map(b => '<li style="margin:4px 0">' + esc(b) + '</li>').join('') + (bullets.length ? '</ul>' : '') +
    '<a href="' + SITE + '" style="display:block;text-align:center;background:#4d94d8;color:#fff;text-decoration:none;font-weight:800;padding:14px;border-radius:12px;font-size:17px">' + esc(cta) + '</a>' +
    '<p style="color:#6b7a8c;font-size:12px;margin:16px 0 0">Hedin BMW Ruxley lockup</p></div></div>';
  console.log((DRY ? '[dry] ' : '') + 'Send "' + subject + '" to ' + to.join(', '));
  if (DRY) { console.log(text); return; }
  await tx.sendMail({ from: { name: process.env.MAIL_FROM_NAME || 'Hedin Used Cars', address: process.env.GMAIL_USER }, to, subject, text, html });
}
async function mark(db, date, kind, to) {
  if (DRY) return;
  await db.ref(ROOT + '/mail/' + date + '/' + kind).set({ ts: Date.now(), to: to.join(', ') });
}
/* Builds the "Lockup completed" email for one record. Exported for the preview test. */
function completedMail(r, rid, date) {
  const tm = ts => new Date(ts).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
  const dt = new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const items = Object.values(r.items || {});
  const done = items.filter(i => i.done), notDone = items.filter(i => !i.done);
  const line = i => i.label + (i.at ? ' (' + tm(i.at) + (i.byName ? ', ' + i.byName : '') + ')' : '') + (i.note ? ': ' + i.note : '') + (i.photo ? ' [photo on record]' : '');
  const by = r.presentNames || r.signedByName || '';
  const subject = (TEST ? '[TEST] ' : '') + 'Lockup completed, ' + dt;
  const att = [], sigs = [];
  const addSig = (data, who, cid) => { const m = /^data:image\/png;base64,(.+)$/.exec(data || ''); if (!m) return; att.push({ filename: 'signature-' + cid + '.png', content: Buffer.from(m[1], 'base64'), contentType: 'image/png', cid: cid + '@lockup' }); sigs.push({ who, cid: cid + '@lockup' }); };
  addSig(r.signature, r.signedByName, 'sig1');
  addSig(r.signature2, r.signature2By, 'sig2');
  const head = 'Lockup was completed by ' + by + ' at ' + (r.ts ? tm(r.ts) : 'unknown time') + ' on ' + dt + '.';
  const extra = [];
  if (r.signedByName && r.presentNames && r.presentNames !== r.signedByName) extra.push('Signed by ' + r.signedByName + '.');
  if (r.coveringFor) extra.push('Covering for ' + (r.rosteredNames || r.coveringFor) + '.');
  if (r.late) extra.push('Signed after the usual time.');
  const text = ['Hi all,', '', head, ...extra, '', 'Done (' + done.length + ' of ' + items.length + '):', ...done.map(i => '  * ' + line(i)),
    ...(notDone.length ? ['', 'Not done (' + notDone.length + '):', ...notDone.map(i => '  * ' + line(i))] : []),
    '', 'Signature attached.', 'Record ' + rid + ': ' + SITE, '', 'Hedin BMW Ruxley lockup'].join('\n');
  const li = (i, ok) => '<li style="margin:5px 0;list-style:none"><span style="color:' + (ok ? '#1f8a4c' : '#c0392b') + ';font-weight:800">' + (ok ? '&#10003;' : '&#10007;') + '</span> ' + esc(line(i)) + '</li>';
  const html = '<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;color:#12263a">' +
    '<div style="background:#0b1220;color:#fff;border-radius:14px 14px 0 0;padding:18px 20px;font-size:18px;font-weight:800">&#128273; ' + esc(subject) + '</div>' +
    '<div style="border:1px solid #d9e3ee;border-top:0;border-radius:0 0 14px 14px;padding:20px"><p style="margin:0 0 12px">Hi all,</p>' +
    '<p style="margin:0 0 10px">' + esc(head) + '</p>' + extra.map(e => '<p style="margin:0 0 10px">' + esc(e) + '</p>').join('') +
    '<p style="margin:14px 0 4px;font-weight:800">Done (' + done.length + ' of ' + items.length + ')</p><ul style="padding-left:4px;margin:0 0 10px">' + done.map(i => li(i, true)).join('') + '</ul>' +
    (notDone.length ? '<p style="margin:14px 0 4px;font-weight:800;color:#c0392b">Not done (' + notDone.length + ')</p><ul style="padding-left:4px;margin:0 0 10px">' + notDone.map(i => li(i, false)).join('') + '</ul>' : '') +
    sigs.map(g => '<p style="color:#6b7a8c;font-size:13px;margin:14px 0 6px">Signature, ' + esc(g.who || '') + '</p><img src="cid:' + g.cid + '" alt="Signature" style="max-width:100%;border:1px solid #d9e3ee;border-radius:10px;background:#fff">').join('') +
    '<a href="' + SITE + '" style="display:block;margin-top:18px;text-align:center;background:#4d94d8;color:#fff;text-decoration:none;font-weight:800;padding:14px;border-radius:12px;font-size:17px">See the record</a>' +
    '<p style="color:#6b7a8c;font-size:12px;margin:16px 0 0">Hedin BMW Ruxley lockup</p></div></div>';
  return { subject, text, html, attachments: att };
}
/* send every due queued email; deliver(id, q) sends one and marks it sent. A failure leaves that one
   unsent for the next run and carries on. Returns the ids that failed. */
async function sendQueue(queue, nowMs, deliver, logErr) {
  const failed = [];
  for (const id of Object.keys(queue).sort((a, b) => (queue[a].ts || 0) - (queue[b].ts || 0))) {
    const q = queue[id];
    if (!q || q.sent) continue;
    if (q.sendAfter && nowMs < q.sendAfter) { console.log('Holding', id, 'until', new Date(q.sendAfter).toISOString()); continue; }
    try { await deliver(id, q); } catch (e) {
      failed.push(id);
      (logErr || console.error)('Send failed for ' + id + ' (left unsent, tried again next run): ' + String((e && e.message) || e).split('\n')[0]);
    }
  }
  return failed;
}
function done(admin) { return admin.app().delete(); }

/* Forecourt 08:30 reminder rides on the same workflow run (scripts/forecourt-mail.js). */
if (require.main === module) main().then(() => require('./forecourt-mail.js').run()).catch(e => { console.error(e); process.exit(1); });
module.exports = { sendQueue, completedMail, rcBccFor, RC_BCC_UNTIL, RC_BCC_ADDR, scrubSanta };
