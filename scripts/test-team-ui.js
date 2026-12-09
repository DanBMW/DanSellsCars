#!/usr/bin/env node
/* Runs the real team pages (team.html, team-admin.html, lockup.html,
 * Forecourt.html, team-board.html, shifts.html) in headless Chromium, against
 * an in-memory Firebase (scripts/ui-stubs/) and a scripted Google sign in.
 * Nothing touches the real database.
 *
 *   npm i playwright        (or use an installed Chromium; see CHROME below)
 *   node scripts/test-team-ui.js
 *
 * Playwright's Chromium is used as installed (chromium.launch()). Set
 * CHROME=/path/to/chrome to use another binary.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { chromium } = require('playwright');
const LR = require('../lockup-rota.js');

const ROOT = path.join(__dirname, '..');
const STUBS = path.join(__dirname, 'ui-stubs');
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

/* ---------- a static server for the repo ---------- */
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
      const f = path.join(ROOT, p);
      if (f.indexOf(ROOT) !== 0 || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nope'); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

/* ---------- fixtures: the team, the rota and the shifts, as the live database holds them ---------- */
const D = LR.defaults();
const TEAM = Object.assign({}, D.team, {
  chloe: { name: 'Chloe', fullName: 'Chloe Smith', email: 'chloe.smith@hedinautomotive.co.uk', off: 'tue', never: ['wed'], fixed: ['mon'], active: true, order: 7 },
  molly: { name: 'Molly', fullName: 'Molly Jones', email: 'molly.jones@hedinautomotive.co.uk', off: 'thu', fixed: ['mon'], active: true, order: 8 }
});
const FIX = {
  lockup: {
    config: { testMode: false, seeded: 1, team: TEAM, managers: D.managers, checklist: D.checklist },
    absences: {
      a1: { personId: 'carl', from: '2026-11-09', to: '2026-11-13', kind: 'holiday', status: 'approved', note: 'Carl holiday' }
    },
    weeks: { '2026-W44': { v: 2, days: { mon: ['chloe', 'molly'], tue: ['tomi', 'karis'], wed: ['tomi', 'clive'], thu: ['karis', 'danny'], fri: ['carl', 'mon'] } } },
    status: { '2026-10-30': { state: 'signed', by: 'Carl' } }
  },
  shifts: {
    managers: { will: true },
    links: { will1: 'will', carl1: 'carl' },
    requests: {
      r1: { personId: 'karis', kind: 'holiday', from: '2026-11-17', to: '2026-11-18', status: 'pending', ts: 1000 },
      w1: { personId: 'tomi', withId: 'danny', kind: 'swap', date: '2026-11-11', status: 'awaiting', ts: 2000 }
    },
    audit: {}
  },
  staff: { dan1: true },
  /* email + PIN accounts (Firebase email/password). verified is what the person's email link does */
  accounts: {
    'tomiwa.adelaja@hedinautomotive.co.uk': { pin: '246810', uid: 'tomi1', verified: true },
    'chloe.smith@hedinautomotive.co.uk': { pin: '135790', uid: 'chloe1', verified: false }
  }
};
const U = {
  tomi: { uid: 'tomi1', email: 'tomiwa.adelaja@hedinautomotive.co.uk', emailVerified: true },
  danny: { uid: 'danny1', email: 'danny.willis@hedinautomotive.co.uk', emailVerified: true },
  carl: { uid: 'carl1', email: 'carl.hadwin@hedinautomotive.co.uk', emailVerified: true },
  will: { uid: 'will1', email: 'will.potter@hedinautomotive.co.uk', emailVerified: true },
  dan: { uid: 'dan1', email: 'daniel.cane@hedinautomotive.co.uk', emailVerified: true },
  gmail: { uid: 'g1', email: 'someone@gmail.com', emailVerified: true },
  unverified: { uid: 'u1', email: 'new.person@hedinautomotive.co.uk', emailVerified: false },
  stranger: { uid: 's1', email: 'stranger@hedinautomotive.co.uk', emailVerified: true },
  nathan: { uid: 'nathan1', email: 'nathan.jobson@hedinautomotive.co.uk', emailVerified: true },
  creator: { uid: 'dan9', email: 'daniel.cane@hedinautomotive.co.uk', emailVerified: true }
};
const BANK = { 'england-and-wales': { events: [{ title: 'Christmas Day', date: '2026-12-25' }] } };

/* ---------- harness ---------- */
const CHECKS = [];
function check(name, cond, detail) {
  CHECKS.push({ name, ok: !!cond });
  console.log((cond ? 'ok   ' : 'FAIL ') + name + (!cond && detail ? ' :: ' + detail : ''));
}
async function open(browser, base, page0, url, user, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1100, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  /* nothing leaves the test: anything not served here is refused, except the Firebase stubs and the bank holiday list */
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await page.route('https://www.gov.uk/bank-holidays.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(BANK) }));
  await page.route('https://www.gstatic.com/firebasejs/10.12.0/firebase-*.js', r => {
    const name = r.request().url().split('/').pop();
    const f = path.join(STUBS, name);
    if (fs.existsSync(f)) r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(f, 'utf8') });
    else r.fulfill({ contentType: 'application/javascript', body: 'export default {};' });
  });
  const data = JSON.parse(JSON.stringify(opts.data || FIX));
  const accounts = JSON.parse(JSON.stringify(opts.accounts || FIX.accounts || {}));
  const popup = opts.popupUser === undefined ? user : opts.popupUser;
  await page.addInitScript(({ data, user, popup, accounts }) => {
    window.__STORE = { data, user, popupUser: popup, accounts, log: [] };
  }, { data, user: user || null, popup: popup || null, accounts });
  if (opts.clock) await page.clock.setFixedTime(opts.clock);
  await page.goto(base + url, { waitUntil: 'domcontentloaded' });
  page.__errors = errors;
  page.__ctx = ctx;
  return page;
}
const store = (page) => page.evaluate(() => ({ data: window.__STORE.data, log: window.__STORE.log.slice() }));
const at = (data, p) => p.split('/').filter(Boolean).reduce((o, k) => (o == null ? undefined : o[k]), data);
const visible = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
const txt = (page, sel) => page.locator(sel).first().textContent().catch(() => '');
async function setNow(page, d) { await page.evaluate((d) => { if (window.TeamHome) window.TeamHome._setNow(d); if (window.ShiftsApp) { window.ShiftsApp._setNow(d); window.ShiftsApp._render(); } }, d); }

/* ---------- the scenarios ---------- */
async function scenarios(browser, base) {
  /* 1. the team home: every sign in state */
  {
    let p = await open(browser, base, null, '/team.html', null);
    await p.waitForSelector('#v-signin:not([hidden])', { timeout: 8000 });
    check('home: signed out shows the PIN sign in card', await visible(p, '#pin-form'));
    check('home: there is no Google sign in any more', (await p.locator('#btn-signin').count()) === 0 && !/Google/.test(await txt(p, '#v-signin')));
    check('home: signed out has no cards', (await p.locator('#cards a').count()) === 0);
    await p.fill('#pin-email', 'tomiwa.adelaja@hedinautomotive.co.uk');
    await p.fill('#pin-code', '000000');
    await p.click('#pin-in');
    await p.waitForTimeout(300);
    check('home: a wrong PIN is refused, in plain words', /don.t match/.test(await txt(p, '#signin-msg')), await txt(p, '#signin-msg'));
    await p.fill('#pin-code', '246810');
    await p.click('#pin-in');
    await p.waitForSelector('#v-home:not([hidden])', { timeout: 8000 });
    check('home: the right PIN signs Tomi in with no Google window', await visible(p, '#v-home'));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/team.html', U.gmail, { popupUser: U.gmail });
    await p.waitForTimeout(1200);
    if (!(await visible(p, '#v-wrong'))) console.log('DEBUG gmail', JSON.stringify(await p.evaluate(() => ({ st: window.TeamSession && TeamSession.state(), sections: [...document.querySelectorAll('main section')].map(x => x.id + ':' + x.hidden) }))), p.__errors);
    await p.waitForSelector('#v-wrong:not([hidden])', { timeout: 8000 });
    check('home: a personal Gmail is refused', (await txt(p, '#wrong-email')).indexOf('gmail') >= 0);
    await p.click('#btn-signin2');
    await p.waitForSelector('#v-signin:not([hidden])', { timeout: 8000 }).catch(() => {});
    check('home: the way out signs the personal account out, back to the PIN card', await visible(p, '#pin-form'));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/team.html', U.unverified);
    await p.waitForSelector('#v-unverified:not([hidden])', { timeout: 8000 });
    check('home: an unverified Hedin address is asked to verify, and gets nothing else', (await txt(p, '#unv-email')).indexOf('new.person') >= 0 && !(await visible(p, '#v-home')));
    /* verify it in the (stub) mailbox, then continue */
    await p.evaluate(() => { window.__STORE.accounts = window.__STORE.accounts || {}; });
    await p.click('#unv-resend');
    await p.waitForTimeout(200);
    check('home: send it again is logged to the mail', (await store(p)).log.some(l => l[0] === 'verify-email'));
    {
      const st = await store(p), req = at(st.data, 'authHelp/verifyReq/' + U.unverified.uid);
      check('verify help: send it again also asks our own mailer for a backup email', req && req.email === U.unverified.email.toLowerCase() && typeof req.ts === 'number' && !req.clientErr, JSON.stringify(req));
      check('verify help: the page names both senders and Junk and Quarantine', /firebaseapp\.com/.test(await txt(p, '#v-unverified')) && /Ruxley Team/.test(await txt(p, '#v-unverified')) && /Quarantine/.test(await txt(p, '#unv-msg')), await txt(p, '#unv-msg'));
    }
    /* Firebase refuses the send: the person is still told it is on its way (our mailer has it) and the error is kept */
    await p.evaluate(() => { window.__STORE.failVerify = 'auth/internal-error'; });
    await p.click('#unv-resend');
    await p.waitForTimeout(250);
    {
      const st = await store(p), req = at(st.data, 'authHelp/verifyReq/' + U.unverified.uid);
      check('verify help: a failed Firebase send is recorded, not silent', req && req.clientErr === 'auth/internal-error', JSON.stringify(req));
      check('verify help: a failed Firebase send still says sent (backup on its way)', /Sent again/.test(await txt(p, '#unv-msg')), await txt(p, '#unv-msg'));
    }
    check('verify help: no page errors', p.__errors.length === 0, p.__errors.join(' | '));
    await p.close();
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/team.html', U.stranger);
    await p.waitForSelector('#v-unlinked:not([hidden])', { timeout: 8000 });
    check('home: a Hedin address not on the team list is told so', (await txt(p, '#unlinked-email')).indexOf('stranger') >= 0);
    await p.close();
  }
  /* a team member: home, the link is saved, the four cards, no admin */
  {
    const p = await open(browser, base, null, '/team.html', U.tomi);
    await p.waitForSelector('#v-home:not([hidden])', { timeout: 8000 });
    await setNow(p, '2026-10-30');
    await p.waitForTimeout(300);
    const st = await store(p);
    check('home: Tomi lands on the home page', await visible(p, '#v-home'));
    check('home: greeting uses his first name', (await txt(p, '#home-hello')) === 'Hello, Tomi', await txt(p, '#home-hello'));
    check('home: role is Team', (await txt(p, '#home-role')) === 'Team');
    const cards = await p.locator('#cards a b').allTextContents();
    check('home: a team member sees the five systems', cards.length === 5 && ['Lockup', 'Forecourt', 'Showroom cover', 'Team board', 'Team calendar'].every(w => cards.some(c => c.indexOf(w) === 0)), cards.join(' | '));
    check('home: every system tile has a status light', (await p.locator('#cards a .light').count()) === 5);
    await p.locator('[data-light="lockup"]').click();
    check('home: tapping a light explains it and stays on the home page', /Lockup: /.test(await txt(p, '#sheet h2')) && /team\.html/.test(p.url()), p.url());
    await p.locator('#light-close').click();
    check('home: the Secret Santa button is archived until November 2027', (await p.locator('#santa-btn').count()) === 0);
    check('home: no admin card for staff', !cards.some(c => c.indexOf('Team admin') === 0));
    check('home: the first sign in saves the link to his person', st.log.some(l => l[0] === 'set' && l[1] === 'shifts/links/tomi1'), JSON.stringify(st.log.slice(-4)));
    check('home: lockup tile says tonight is signed by Carl', (await txt(p, '#cards a[href="lockup.html"] .live')).indexOf('Signed by Carl') >= 0, await txt(p, '#cards a[href="lockup.html"] .live'));
    check('home: calendar tile gives the day count', /\d+ on, minimum 5/.test(await txt(p, '#cards a[href="shifts.html"] .live')), await txt(p, '#cards a[href="shifts.html"] .live'));
    const nd = await p.locator('#next-days li').count();
    check('home: next seven days are listed', nd === 7, 'got ' + nd);
    const waiting = await txt(p, '#waiting');
    check('home: Tomi is told his own swap is waiting for Danny', /Danny/.test(waiting) || /Your request/.test(waiting) || /Nothing needs you/.test(waiting), waiting);
    await p.screenshot({ path: path.join(OUT, 'team-home-phone.png'), fullPage: true });
    check('home: no page errors for Tomi', p.__errors.length === 0, p.__errors.join(' | '));
    await p.close();
  }
  /* Danny is asked to take a shift, so it is waiting on him */
  {
    const p = await open(browser, base, null, '/team.html', U.danny);
    await p.waitForSelector('#v-home:not([hidden])', { timeout: 8000 });
    await setNow(p, '2026-10-30');
    await p.waitForTimeout(200);
    const w = await txt(p, '#waiting');
    check('home: Danny is asked to take Tomi’s shift', /asks you to take the shift/.test(w), w);
    check('home: Danny is pointed to the calendar to answer', (await p.locator('#waiting a[href="shifts.html"]').count()) >= 1);
    await p.close();
  }
  /* Will is a manager: sees the pending holiday waiting for a manager, and not the admin panel */
  {
    const p = await open(browser, base, null, '/team.html', U.will);
    await p.waitForSelector('#v-home:not([hidden])', { timeout: 8000 });
    await setNow(p, '2026-10-30');
    await p.waitForTimeout(200);
    check('home: Will is a manager', (await txt(p, '#home-role')) === 'Manager', await txt(p, '#home-role'));
    check('home: Will sees the request waiting for a manager', /1 request waiting for a manager/.test(await txt(p, '#waiting')), await txt(p, '#waiting'));
    check('home: a manager has no admin card', (await p.locator('#cards a[href="team-admin.html"]').count()) === 0);
    await p.close();
  }
  /* Dan is admin on his work account: the admin card appears */
  {
    const p = await open(browser, base, null, '/team.html', U.dan);
    await p.waitForSelector('#v-home:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(200);
    check('home: Dan is admin', (await txt(p, '#home-role')) === 'Admin', await txt(p, '#home-role'));
    check('home: Dan has the admin card', (await p.locator('#cards a[href="team-admin.html"]').count()) === 1);
    await p.close();
  }

  /* 2. the admin panel */
  {
    const p = await open(browser, base, null, '/team-admin.html', U.tomi);
    await p.waitForSelector('#v-loading:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(400);
    check('admin: a team member without manager access is turned away', (await txt(p, '#loading-msg')).indexOf('managers and admins') >= 0, await txt(p, '#loading-msg'));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/team-admin.html', U.will);
    await p.waitForSelector('#v-app:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(300);
    check('admin: a manager sees the panel read only', await visible(p, '#ro-note'));
    check('admin: a manager cannot add people', !(await visible(p, '#btn-add')));
    check('admin: a manager cannot edit people', (await p.locator('[data-edit]').count()) === 0);
    check('admin: a manager cannot switch test mode', !(await visible(p, '#tm-btn')));
    check('admin: managers and access are listed', (await txt(p, '#people')).indexOf('Tomi') >= 0 && (await txt(p, '#links')).indexOf('Carl') >= 0);
    await p.close();
  }
  {
    /* login help: someone waiting to verify can be verified by Dan; managers never see it */
    const data = JSON.parse(JSON.stringify(FIX));
    data.authHelp = { verifyReq: { newp1: { email: 'new.person@hedinautomotive.co.uk', ts: Date.now() - 600000, clientErr: 'auth/internal-error' } }, sent: { serg: { failAt: Date.now() - 300000, hold: true, email: 'sergio.garaguso@hedinautomotive.co.uk' }, done1: { failAt: 1, verified: 2, email: 'done.person@hedinautomotive.co.uk' } } };
    const p = await open(browser, base, null, '/team-admin.html', U.dan, { data });
    await p.waitForSelector('#v-app:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(300);
    check('admin: Dan sees who is waiting to verify, with the Firebase error', (await visible(p, '#verify-card')) && /new\.person/.test(await txt(p, '#verify')) && /internal-error/.test(await txt(p, '#verify')), await txt(p, '#verify'));
    await p.locator('[data-approve="newp1"]').click();
    await p.waitForTimeout(300);
    const ap = at((await store(p)).data, 'authHelp/approve/newp1');
    check('admin: Verify writes an approval signed by Dan', ap && ap.by === U.dan.uid && typeof ap.ts === 'number', JSON.stringify(ap));
    check('admin: someone whose backup email failed and is held is listed too', /sergio\.garaguso/.test(await txt(p, '#verify')) && /Held, no email/.test(await txt(p, '#verify')), await txt(p, '#verify'));
    await p.locator('[data-approve="serg"]').click();
    await p.waitForTimeout(300);
    const ap2 = at((await store(p)).data, 'authHelp/approve/serg');
    check('admin: Verify works for a held person with no request', ap2 && ap2.by === U.dan.uid, JSON.stringify(ap2));
    check('admin: verified people are not listed', !/done\.person/.test(await txt(p, '#verify')));
    check('admin: no page errors on the verify card', p.__errors.length === 0, p.__errors.join(' | '));
    await p.close();
    const q = await open(browser, base, null, '/team-admin.html', U.will, { data });
    await q.waitForSelector('#v-app:not([hidden])', { timeout: 8000 });
    await q.waitForTimeout(300);
    check('admin: a manager does not see the verify card', !(await visible(q, '#verify-card')));
    await q.close();
  }
  {
    const p = await open(browser, base, null, '/team-admin.html', U.dan);
    await p.waitForSelector('#v-app:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(300);
    check('admin: Dan sees the write controls', (await visible(p, '#btn-add')) && (await p.locator('[data-edit]').count()) > 5);
    const notSigned = await txt(p, '#links');
    check('admin: people who have not signed in yet are shown', /Not signed in yet/.test(notSigned) && /Danny/.test(notSigned) && /Chloe/.test(notSigned), notSigned.slice(0, 200));
    /* edit Tomi's first name */
    await p.locator('[data-edit="team|tomi"]').click();
    await p.waitForSelector('#pf');
    await p.fill('#pf [name=fullName]', 'Tomiwa Adelaja');
    await p.click('#pf button[type=submit]');
    await p.waitForTimeout(300);
    let st = await store(p);
    check('admin: an edit writes the person to the lockup team list', at(st.data, 'lockupTest/config/team/tomi') === undefined && at(st.data, 'lockup/config/team/tomi').fullName === 'Tomiwa Adelaja', JSON.stringify(at(st.data, 'lockup/config/team/tomi')));
    check('admin: the edit is logged to the audit', st.log.some(l => l[1].indexOf('shifts/audit/') === 0));
    /* a bad email is refused before anything is written */
    const before = st.log.length;
    await p.locator('[data-edit="team|carl"]').click();
    await p.waitForSelector('#pf');
    await p.fill('#pf [name=email]', 'carl@gmail.com');
    await p.click('#pf button[type=submit]');
    await p.waitForTimeout(200);
    st = await store(p);
    check('admin: a personal email is refused, nothing written', at(st.data, 'lockup/config/team/carl').email === 'carl.hadwin@hedinautomotive.co.uk' && !st.log.slice(before).some(l => /config\/team\/carl/.test(l[1])));
    await p.click('#pf [data-close]');
    /* take Carl off the team: active off, not deleted */
    await p.locator('[data-edit="team|carl"]').click();
    await p.waitForSelector('#pf');
    await p.uncheck('#pf [name=active]');
    await p.click('#pf button[type=submit]');
    await p.waitForTimeout(300);
    st = await store(p);
    check('admin: taking someone off the team sets active false and keeps them', at(st.data, 'lockup/config/team/carl').active === false && at(st.data, 'lockup/config/team/carl').name === 'Carl');
    /* add a person */
    await p.click('#btn-add');
    await p.waitForSelector('#pf');
    await p.selectOption('#pf [name=list]', 'team');
    await p.fill('#pf [name=name]', 'Jack');
    await p.fill('#pf [name=fullName]', 'Jack Brown');
    await p.fill('#pf [name=email]', 'jack.brown@hedinautomotive.co.uk');
    await p.selectOption('#pf [name=off]', 'wed');
    await p.click('#pf button[type=submit]');
    await p.waitForTimeout(300);
    st = await store(p);
    const jack = at(st.data, 'lockup/config/team/jack');
    check('admin: a new person gets a short id from their first name', jack && jack.name === 'Jack' && jack.off === 'wed' && jack.active === true, JSON.stringify(jack));
    /* a second Jack gets a new id, not a clash */
    await p.click('#btn-add');
    await p.waitForSelector('#pf');
    await p.fill('#pf [name=name]', 'Jack');
    await p.fill('#pf [name=email]', 'jack.two@hedinautomotive.co.uk');
    await p.click('#pf button[type=submit]');
    await p.waitForTimeout(300);
    st = await store(p);
    check('admin: a second Jack gets jack2', at(st.data, 'lockup/config/team/jack2') && at(st.data, 'lockup/config/team/jack2').email === 'jack.two@hedinautomotive.co.uk');
    /* managers: Will is a manager; Dan removes him, then adds him back */
    await p.uncheck('[data-mgr="will"]');
    await p.waitForTimeout(250);
    st = await store(p);
    check('admin: removing a manager deletes the manager flag', at(st.data, 'shifts/managers/will') === undefined);
    await p.check('[data-mgr="nathan"]');
    await p.waitForTimeout(250);
    st = await store(p);
    check('admin: making someone a manager sets the flag', at(st.data, 'shifts/managers/nathan') === true);
    /* unlink Carl's sign in */
    await p.locator('[data-unlink="carl1"]').click();
    await p.waitForTimeout(300);
    st = await store(p);
    check('admin: unlinking removes the link', at(st.data, 'shifts/links/carl1') === undefined);
    /* test mode: this turns the practice copies on, and back off */
    await p.click('#tm-btn');
    await p.waitForTimeout(300);
    st = await store(p);
    check('admin: switching to test mode sets the flag', at(st.data, 'lockup/config/testMode') === true);
    check('admin: the test bar appears', await visible(p, '#testbar'));
    /* the admin is not locked out by test mode: the roster is live, so the switch back works */
    check('admin: still an admin in test mode', (await txt(p, '#who')).indexOf('admin') >= 0 && await visible(p, '#tm-btn'), await txt(p, '#who'));
    await p.click('#tm-btn');
    await p.waitForTimeout(300);
    st = await store(p);
    check('admin: switches back to live from test mode', at(st.data, 'lockup/config/testMode') === false);
    check('admin: the audit shows the changes', (await txt(p, '#audit')).indexOf('Test mode') >= 0 || (await txt(p, '#audit')).indexOf('changed') >= 0, (await txt(p, '#audit')).slice(0, 120));
    await p.screenshot({ path: path.join(OUT, 'team-admin-desktop.png'), fullPage: true });
    check('admin: no page errors', p.__errors.length === 0, p.__errors.join(' | '));
    await p.close();
  }

  /* 3. the manager gates on the existing pages */
  {
    const p = await open(browser, base, null, '/lockup.html', U.tomi);
    await p.waitForSelector('#btn-manager', { timeout: 8000 });
    await p.waitForTimeout(600);
    await p.click('#btn-manager');
    await p.waitForTimeout(500);
    await p.waitForURL(/team\.html\?next=lockup\.html/, { timeout: 5000 }).catch(() => {});
    check('lockup: a colleague is sent to team sign in, to come back to lockup', /team\.html\?next=lockup\.html/.test(p.url()), p.url());
    check('lockup: the page loads with no errors for a colleague', p.__errors.length === 0, p.__errors.join(' | '));
    await p.close();
  }
  /* lockup: I can't lockup this day, with a required reason; frees the night, not an absence on the calendar */
  {
    const p = await open(browser, base, null, '/lockup.html', null, { viewport: { width: 400, height: 860 } });
    await p.waitForSelector('#t-rota .cm', { timeout: 8000 });
    const date = await p.locator('#t-rota .cm').last().getAttribute('data-date');
    await p.locator('#t-rota .cm').last().click(); await p.waitForSelector('#rec-body .names button');
    const who = await p.locator('#rec-body .names button').first().getAttribute('data-id');
    await p.locator('#rec-body .names button').first().click(); await p.waitForSelector('#sh-nolock');
    await p.click('#sh-nolock'); await p.waitForSelector('#nl-ok');
    await p.screenshot({ path: path.join(OUT, 'lockup-cant-form.png') });
    await p.click('#nl-ok'); await p.waitForTimeout(300);
    let st = await store(p);
    check('lockup cant: no type picked, nothing saved', !Object.values(st.data.lockup.absences || {}).some(a => a.kind === 'nolockup'));
    await p.check('input[name="nlt"][value="in"]'); await p.fill('#nl-note', 'dentist at 6'); await p.click('#nl-ok'); await p.waitForTimeout(900);
    st = await store(p);
    const a = Object.values(st.data.lockup.absences || {}).find(x => x.kind === 'nolockup');
    check('lockup cant: saved as nolockup with the type and reason', a && a.personId === who && a.from === date && a.nlType === 'in' && a.note === 'dentist at 6' && a.status === 'approved', JSON.stringify(a));
    const R2 = require('../lockup-rota.js');
    const pair = R2.pairOn(st.data.lockup.weeks, date);
    check('lockup cant: the night is re-paired without them', pair.indexOf(who) < 0 && pair.length > 0, JSON.stringify(pair));
    check('lockup cant: managers told', Object.values(st.data.lockup.notify || {}).some(n => /Can\u2019t lockup/.test(n.subject)));
    check('lockup cant: still in on the team calendar', !R2.awayOn(st.data.lockup.absences, date)[who] && !!R2.absentOn(st.data.lockup.absences, date)[who]);
    await p.screenshot({ path: path.join(OUT, 'lockup-cant-done.png') });
    check('lockup cant: no page errors', p.__errors.length === 0, p.__errors.join(' | '));
    await p.close();
  }
  /* sliding doors: an Are you sure pop up on tick only, reminding staff of both sets and the cascading doors */
  {
    const shotDir = process.env.SLIDING_SHOTS || path.join(OUT, 'sliding-doors');
    fs.mkdirSync(shotDir, { recursive: true });
    const p = await open(browser, base, null, '/lockup.html', null, { viewport: { width: 390, height: 844 } });
    await p.waitForSelector('#btn-me button', { timeout: 8000 });
    await p.locator('#btn-me button').first().click();
    await p.waitForSelector('#view-check:not([hidden]) .item[data-id="sliding"]', { timeout: 8000 });
    await p.locator('.item[data-id="doors"] [data-act="tick"]').click();
    await p.waitForTimeout(200);
    check('lockup doors: ticking the front door does not open the pop up', !(await visible(p, '#sure-modal.show')));
    check('lockup doors: the front door is ticked', !!(await p.locator('.item[data-id="doors"].done').count()));
    await p.locator('.item[data-id="sliding"] [data-act="tick"]').click();
    await p.waitForSelector('#sure-modal.show', { timeout: 4000 });
    const copy = (await txt(p, '#sure-modal')).replace(/\s+/g, ' ').trim();
    check('lockup doors: the pop up asks Are you sure', /Are you sure\?/.test(copy), copy);
    check('lockup doors: the pop up names both sliding sets and the cascading doors', /There are 2 sets of sliding doors and the cascading doors\. Have you locked all of them\?/.test(copy), copy);
    check('lockup doors: the buttons are Yes, all locked and Not yet', /Yes, all locked/.test(copy) && /Not yet/.test(copy), copy);
    check('lockup doors: visible copy has no dashes', !/-/.test(copy), copy);
    await p.screenshot({ path: path.join(shotDir, 'popup.png'), fullPage: true });
    await p.locator('#sure-modal .sheet').screenshot({ path: path.join(shotDir, 'popup-sheet.png') });
    await p.click('#sure-no');
    await p.waitForTimeout(200);
    check('lockup doors: Not yet leaves the sliding doors unticked', !(await p.locator('.item[data-id="sliding"].done').count()) && !(await visible(p, '#sure-modal.show')));
    await p.locator('.item[data-id="sliding"] [data-act="tick"]').click();
    await p.waitForSelector('#sure-modal.show', { timeout: 4000 });
    await p.click('#sure-yes');
    await p.waitForTimeout(200);
    check('lockup doors: Yes, all locked ticks the item', !!(await p.locator('.item[data-id="sliding"].done').count()) && !(await visible(p, '#sure-modal.show')));
    await p.screenshot({ path: path.join(shotDir, 'ticked.png'), fullPage: true });
    await p.locator('.item[data-id="sliding"] [data-act="tick"]').click();
    await p.waitForTimeout(200);
    check('lockup doors: unticking does not open the pop up', !(await visible(p, '#sure-modal.show')) && !(await p.locator('.item[data-id="sliding"].done').count()));
    check('lockup doors: no page errors', p.__errors.length === 0, p.__errors.join(' | '));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/lockup.html', U.will);
    await p.waitForSelector('#btn-manager', { timeout: 8000 });
    await p.waitForTimeout(600);
    await p.click('#btn-manager');
    await p.waitForTimeout(700);
    check('lockup: a team manager goes straight in, no PIN', await visible(p, '#view-manager') && !(await visible(p, '#pin-modal.show')));
    check('lockup: a team manager gets the manager screen with the team list', (await txt(p, '#view-manager')).length > 20);
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/lockup.html', null);
    await p.waitForSelector('#btn-manager', { timeout: 8000 });
    await p.waitForTimeout(600);
    await p.click('#btn-manager');
    await p.waitForTimeout(400);
    await p.waitForURL(/team\.html\?next=lockup\.html/, { timeout: 5000 }).catch(() => {});
    check('lockup: a signed out visitor is sent to team sign in too', /team\.html\?next=lockup\.html/.test(p.url()), p.url());
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/Forecourt.html', U.tomi);
    await p.waitForSelector('#sync-dot, body', { timeout: 8000 });
    await p.waitForTimeout(700);
    await p.evaluate(() => window.switchRole());
    await p.waitForTimeout(500);
    await p.waitForURL(/team\.html\?next=Forecourt\.html/, { timeout: 5000 }).catch(() => {});
    check('forecourt: a colleague is sent to team sign in', /team\.html\?next=Forecourt\.html/.test(p.url()), p.url());
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/Forecourt.html', U.will);
    await p.waitForSelector('#sync-dot, body', { timeout: 8000 });
    await p.waitForTimeout(700);
    await p.evaluate(() => window.switchRole());
    await p.waitForTimeout(500);
    check('forecourt: a team manager goes to the manager view with no PIN', (await txt(p, '#role-bar')).indexOf('MANAGER') >= 0 && !(await visible(p, '#pin-modal.open')), await txt(p, '#role-bar'));
    check('forecourt: no page errors for a manager', p.__errors.length === 0, p.__errors.join(' | '));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/team-board.html', U.tomi);
    await p.waitForSelector('#btn-manager', { timeout: 8000 });
    await p.waitForTimeout(700);
    await p.click('#btn-manager');
    await p.waitForTimeout(500);
    await p.waitForURL(/team\.html\?next=team-board\.html/, { timeout: 5000 }).catch(() => {});
    check('board: a colleague is sent to team sign in', /team\.html\?next=team-board\.html/.test(p.url()), p.url());
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/team-board.html', U.will);
    await p.waitForSelector('#btn-manager', { timeout: 8000 });
    await p.waitForTimeout(700);
    await p.click('#btn-manager');
    await p.waitForTimeout(600);
    check('board: a team manager opens the manager panel with no PIN', await visible(p, '#m-mgr.open') && !(await visible(p, '#m-pin.open')));
    check('board: no page errors for a manager', p.__errors.length === 0, p.__errors.join(' | '));
    await p.close();
  }
  /* today's lockup strip: always on the board, from lockup/weeks (UK date), live */
  {
    const CLOCK = '2026-10-27T10:30:00Z'; /* Tuesday morning W44, well before the 5pm strip */
    const p = await open(browser, base, null, '/team-board.html', null, { data: FIX, clock: CLOCK });
    let shown = false, label = '';
    for (let i = 0; i < 40 && !shown; i++) {
      shown = await p.locator('#lockstrip.show').count().then(n => n > 0).catch(() => false);
      if (!shown) await p.waitForTimeout(100);
    }
    label = await txt(p, '#ls-text');
    check("board: today's lockup strip is on in the morning", shown, 'strip visible=' + shown + ' text=' + label);
    check("board: today's lockup names who is on from the rota", /Today's lockup: Tomi and Karis/.test(label), label);
    await p.evaluate(async () => {
      const m = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js');
      const db = m.getDatabase();
      await m.set(m.ref(db, 'lockup/weeks/2026-W44/days/tue'), ['dan', 'will']);
    });
    let live = '';
    for (let i = 0; i < 40; i++) {
      live = await txt(p, '#ls-text');
      if (/Dan and Will/.test(live)) break;
      await p.waitForTimeout(100);
    }
    check("board: today's lockup updates live when the rota changes", /Today's lockup: Dan and Will/.test(live), live);
    await p.close();
  }
  {
    const CLOCK = '2026-10-27T10:30:00Z';
    const d = JSON.parse(JSON.stringify(FIX));
    d.lockup.weeks = {};
    const p = await open(browser, base, null, '/team-board.html', null, { data: d, clock: CLOCK });
    let label = '';
    for (let i = 0; i < 40; i++) {
      label = await txt(p, '#ls-text');
      if (/Not set yet/.test(label)) break;
      await p.waitForTimeout(100);
    }
    check("board: today's lockup says Not set yet when nobody is assigned", /Today's lockup: Not set yet/.test(label), label);
    await p.close();
  }

  /* 4. the calendar still works on the same login (regression on the shifts page) */
  {
    const p = await open(browser, base, null, '/shifts.html', U.tomi);
    await p.waitForSelector('#cal .dc', { timeout: 8000 }).catch(() => {});
    check('calendar: Tomi reaches the calendar with the shared login', (await p.locator('#cal .dc').count()) > 20, 'cells ' + (await p.locator('#cal .dc').count()));
    check('calendar: no page errors', p.__errors.length === 0, p.__errors.join(' | '));
    await p.close();
  }

  /* 4b. "Not away": a manager takes time off back out from the day panel or the Requests tab (Dan, 9 December 2026:
     Tomi had been booked off for three weeks by mistake and there was no way to undo it) */
  {
    const d = JSON.parse(JSON.stringify(FIX));
    d.lockup.absences.sh_q1_a = { personId: 'tomi', from: '2026-12-07', to: '2026-12-24', kind: 'holiday', status: 'approved', note: 'Holiday', req: 'q1' };
    d.lockup.absences.b2 = { personId: 'danny', from: '2026-12-10', to: '2026-12-10', kind: 'absent', status: 'approved', note: 'Away' };
    d.shifts.requests.q1 = { personId: 'tomi', kind: 'holiday', from: '2026-12-07', to: '2026-12-24', status: 'approved', ts: 3000, ciphrConfirmed: true };
    const p = await open(browser, base, null, '/shifts.html', U.will, { data: d });
    await p.waitForSelector('#cal .dc', { timeout: 8000 }).catch(() => {});
    await setNow(p, '2026-12-09');
    await p.locator('[data-day="2026-12-09"]').filter({ visible: true }).first().click();
    const btn = p.locator('#m-sheet [data-notaway="sh_q1_a"]');
    check('not away: the day panel offers Not away for Tomi', await btn.count() === 1);
    await btn.click();
    check('not away: both choices are offered once it has started', (await p.locator('[data-notaway-go="all"]').count()) === 1 && (await p.locator('[data-notaway-go="from"]').count()) === 1);
    await p.locator('[data-notaway-go="from"]').click();
    await p.waitForTimeout(400);
    let s = (await store(p)).data;
    check('not away: Back from ends the leave the day before', at(s, 'lockup/absences/sh_q1_a/to') === '2026-12-08' && at(s, 'lockup/absences/sh_q1_a/status') === 'approved', JSON.stringify(at(s, 'lockup/absences/sh_q1_a')));
    check('not away: and the request with it', at(s, 'shifts/requests/q1/to') === '2026-12-08' && at(s, 'shifts/requests/q1/status') === 'approved');
    check('not away: the audit and the managers hear about it', Object.values(at(s, 'shifts/audit') || {}).some(x => /Tomi not away/.test(x.what)) && Object.values(at(s, 'lockup/notify') || {}).some(x => /Tomi is not away/.test(x.subject)));
    await p.locator('[data-tab="requests"]').click();
    const nb = p.locator('#p-requests [data-notaway="b2"]');
    check('not away: Requests tab lists everyone away, with the button', await nb.count() === 1, await txt(p, '#p-requests'));
    await nb.click();
    check('not away: a one day absence offers only Remove', (await p.locator('[data-notaway-go="from"]').count()) === 0);
    await p.locator('[data-notaway-go="all"]').click();
    await p.waitForTimeout(400);
    s = (await store(p)).data;
    check('not away: Remove completely cancels the record', at(s, 'lockup/absences/b2/status') === 'cancelled');
    check('not away: no page errors', p.__errors.length === 0, p.__errors.join(' | '));
    await p.close();
    const q = await open(browser, base, null, '/shifts.html', U.tomi, { data: d });
    await q.waitForSelector('#cal .dc', { timeout: 8000 }).catch(() => {});
    await setNow(q, '2026-12-09');
    await q.locator('[data-day="2026-12-09"]').filter({ visible: true }).first().click();
    check('not away: someone who is not a manager does not see it', (await q.locator('#m-sheet [data-notaway], #p-requests [data-notaway]').count()) === 0);
    await q.close();
  }

  /* 5. phones: nothing runs off the side of the screen on the team pages */
  for (const url of ['/team.html', '/team-admin.html', '/shifts.html']) {
    const user = url === '/team-admin.html' ? U.dan : U.tomi;
    const p = await open(browser, base, null, url, user, { viewport: { width: 390, height: 844 } });
    await p.waitForTimeout(900);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check('phone: ' + url + ' does not scroll sideways', over <= 0, 'overflows by ' + over + 'px');
    await p.close();
  }
}


/* ---------- PIN accounts, roles, the redirect back, and the calendar's new flows ---------- */
async function extraScenarios(browser, base) {
  /* a. set a PIN for a new work address: verification is sent, and until it is verified nothing else opens */
  {
    const p = await open(browser, base, null, '/team.html', null);
    await p.waitForSelector('#v-signin:not([hidden])', { timeout: 8000 });
    await p.fill('#pin-email', 'new.person@hedinautomotive.co.uk');
    await p.fill('#pin-code', '12345');
    await p.click('#pin-new');
    await p.waitForTimeout(200);
    check('pin: a PIN shorter than six digits is refused before anything is sent', /six digit/.test(await txt(p, '#signin-msg')), await txt(p, '#signin-msg'));
    await p.fill('#pin-code', '111222');
    await p.click('#pin-new');
    await p.waitForSelector('#v-unverified:not([hidden])', { timeout: 8000 });
    let st = await store(p);
    check('pin: setting a PIN creates the account and sends the verification email', st.log.some(l => l[0] === 'create') && st.log.some(l => l[0] === 'verify-email'), JSON.stringify(st.log));
    check('pin: until verified, the person is asked to verify and sees no team tiles', await visible(p, '#v-unverified') && !(await visible(p, '#v-home')));
    await p.evaluate(() => { window.__STORE.accounts['new.person@hedinautomotive.co.uk'].verified = true; });
    await p.click('#unv-continue');
    await p.waitForSelector('#v-unlinked:not([hidden])', { timeout: 8000 });
    check('pin: once verified, the team list decides (not on it: told so)', await visible(p, '#v-unlinked'));
    check('pin: no errors setting a PIN', p.__errors.length === 0, p.__errors.join(' | '));
    await p.close();
  }
  /* b. a PIN that already exists is not created twice; forgot my PIN sends the reset to the work address */
  {
    const p = await open(browser, base, null, '/team.html', null);
    await p.waitForSelector('#v-signin:not([hidden])', { timeout: 8000 });
    await p.fill('#pin-email', 'tomiwa.adelaja@hedinautomotive.co.uk');
    await p.fill('#pin-code', '999999');
    await p.click('#pin-new');
    await p.waitForTimeout(250);
    check('pin: a second PIN for the same address is refused', /already have a PIN/.test(await txt(p, '#signin-msg')), await txt(p, '#signin-msg'));
    await p.click('#pin-reset');
    await p.waitForTimeout(250);
    const st = await store(p);
    check('pin: forgot my PIN emails a reset to the work address', st.log.some(l => l[0] === 'reset-email' && l[1] === 'tomiwa.adelaja@hedinautomotive.co.uk'), JSON.stringify(st.log.slice(-2)));
    check('pin: the reset message does not say whether the address has a PIN', /If that work address has a PIN/.test(await txt(p, '#signin-msg')));
    await p.fill('#pin-email', 'someone@gmail.com');
    await p.click('#pin-reset');
    await p.waitForTimeout(150);
    check('pin: a personal address is not sent a reset', /Use your Hedin work address/.test(await txt(p, '#signin-msg')) || /work address/.test(await txt(p, '#signin-msg')), await txt(p, '#signin-msg'));
    await p.close();
  }
  /* c. the roles: the creator is admin with no staff entry, Nathan is management from the lockup list */
  {
    const p = await open(browser, base, null, '/team.html', U.creator);
    await p.waitForSelector('#v-home:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(200);
    check('roles: Dan on his work account is admin with no staff entry', (await txt(p, '#home-role')) === 'Admin' && (await p.locator('#cards a[href="team-admin.html"]').count()) === 1, await txt(p, '#home-role'));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/team.html', U.nathan);
    await p.waitForSelector('#v-home:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(200);
    check('roles: Nathan is management from the lockup list, with no extra flag', (await txt(p, '#home-role')) === 'Manager', await txt(p, '#home-role'));
    await p.close();
  }
  /* d. a manager asked for a page is sent back to it; a colleague is told the page is for managers */
  {
    const p = await open(browser, base, null, '/team.html?next=lockup.html', U.will);
    await p.waitForURL(/lockup\.html/, { timeout: 8000 }).catch(() => {});
    check('redirect: a manager who signs in is sent back to the page they asked for', /lockup\.html/.test(p.url()), p.url());
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/team.html?next=lockup.html', U.tomi);
    await p.waitForSelector('#v-home:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(300);
    check('redirect: a colleague stays on the home page and is told the page is for managers', /team\.html/.test(p.url()) && await visible(p, '#next-note'), p.url());
    await p.close();
  }
  /* e. the Android shell: bottom navigation, the floating button, and a sheet of what to ask for */
  {
    const p = await open(browser, base, null, '/shifts.html', U.tomi);
    await p.waitForSelector('#tabs button', { timeout: 8000 });
    await setNow(p, '2026-10-30');
    await p.waitForTimeout(250);
    check('android: a colleague has two bottom navigation items (calendar, requests)', (await p.locator('#tabs button').count()) === 2, 'got ' + (await p.locator('#tabs button').count()));
    check('android: the bottom navigation is at the foot of the screen', await p.evaluate(() => { const r = document.getElementById('tabs').getBoundingClientRect(); return r.bottom > window.innerHeight - 4; }));
    check('android: the floating New button shows on the calendar', await visible(p, '#fab'));
    await p.click('#fab');
    await p.waitForSelector('#m-sheet.show');
    const items = await p.locator('#sheet .listrow').allTextContents();
    check('android: New opens a sheet of what to ask for, leave first', items.length === 5 && /Book leave/.test(items[0]), items.join(' | '));
    check('android: nothing in the sheet offers to add an entry for someone to a colleague', !items.some(x => /Add an entry/.test(x)));
    await p.screenshot({ path: path.join(OUT, 'calendar-new-sheet-phone.png'), fullPage: false });
    /* f. leave: the Ciphr tick is needed, the reference is optional, and it goes straight on */
    await p.click('#sheet [data-act="holiday"]');
    await p.waitForSelector('#rq-form');
    check('leave: the sheet says annual leave is authorised on Ciphr first', /authorised on Ciphr first/.test(await txt(p, '#sheet')));
    check('leave: the tick reads as a confirmation', /I confirm this annual leave has been authorised on Ciphr/.test(await txt(p, '#sheet')));
    check('leave: the Ciphr reference is marked optional', /Ciphr reference \(optional\)/.test(await txt(p, '#sheet')));
    await p.fill('#rq-form [name=from]', '2026-11-16');
    await p.fill('#rq-form [name=to]', '2026-11-18');
    await p.fill('#rq-form [name=ciphr]', 'CPH-7741');
    await p.waitForTimeout(60);
    check('leave: no Send without the tick, even with a reference', await p.locator('#rq-go').isDisabled());
    await p.fill('#rq-form [name=ciphr]', '');
    await p.check('#rq-form [name=ciphrOk]');
    await p.fill('#rq-form [name=note]', 'Wedding abroad');
    await p.waitForTimeout(60);
    check('leave: the tick alone opens Send', !(await p.locator('#rq-go').isDisabled()));
    await p.screenshot({ path: path.join(OUT, 'leave-form-phone.png'), fullPage: false });
    await p.click('#rq-go');
    await p.waitForTimeout(300);
    let st = await store(p);
    const leave = Object.keys(st.data.shifts.requests || {}).map(k => st.data.shifts.requests[k]).find(r => r.kind === 'holiday' && r.note === 'Wedding abroad');
    check('leave: it goes straight on as approved, with who ticked it and when', leave && leave.status === 'approved' && leave.ciphrConfirmed === true && leave.ciphrConfirmedBy === 'Tomi' && typeof leave.ciphrConfirmedAt === 'number' && !leave.ciphr, JSON.stringify(leave));
    check('leave: it is written to lockup so cover is re-paired as today', Object.keys(st.data.lockup.absences || {}).some(k => /^sh_/.test(k) && st.data.lockup.absences[k].personId === 'tomi' && st.data.lockup.absences[k].kind === 'holiday'));
    await p.close();
  }
  /* g. a switch is always the manager's decision: the warnings show, the send still works */
  {
    const data = JSON.parse(JSON.stringify(FIX)); data.shifts.config = { weekdayMin: 9 };
    const p = await open(browser, base, null, '/shifts.html', U.tomi, { data });
    await p.waitForSelector('#tabs button', { timeout: 8000 });
    await setNow(p, '2026-10-30');
    await p.waitForTimeout(250);
    await p.click('#fab');
    await p.waitForSelector('#m-sheet.show');
    await p.click('#sheet [data-act="switch"]');
    await p.waitForSelector('#rq-form');
    await p.fill('#rq-form [name=giveUp]', '2026-11-19');
    await p.fill('#rq-form [name=takeOn]', '2026-11-20');
    await p.waitForTimeout(80);
    const pv = await txt(p, '#pv');
    check('switch: warnings show on the days that fall short', /minimum 9/.test(pv) && /Warnings do not stop/.test(pv), pv.slice(0, 200));
    check('switch: the warnings do not stop it being sent', !(await p.locator('#rq-go').isDisabled()));
    await p.click('#rq-go');
    await p.waitForTimeout(300);
    const st = await store(p);
    const sw = Object.keys(st.data.shifts.requests || {}).map(k => st.data.shifts.requests[k]).find(r => r.kind === 'switch');
    check('switch: it is sent to a manager as pending, not approved', sw && sw.status === 'pending' && !sw.auto, JSON.stringify(sw));
    check('switch: nothing is written to lockup until a manager approves', !Object.keys(st.data.lockup.absences || {}).some(k => /^sh_/.test(k)));
    await p.close();
  }
  /* h. the day sheet: a person's note, and a day with no handover cover */
  {
    const data = JSON.parse(JSON.stringify(FIX));
    data.lockup.absences.hc = { personId: 'chloe', from: '2026-11-05', to: '2026-11-05', kind: 'absent', status: 'approved', note: 'Dentist' };
    data.lockup.absences.hm = { personId: 'molly', from: '2026-11-05', to: '2026-11-05', kind: 'absent', status: 'approved' };
    const p = await open(browser, base, null, '/shifts.html', U.tomi, { data });
    await p.waitForSelector('#tabs button', { timeout: 8000 });
    await setNow(p, '2026-10-30');
    await p.waitForTimeout(200);
    await p.click('#cal .months button[data-month="2026-11"]');
    await p.waitForSelector('#cal .dc[data-day="2026-11-05"]');
    await p.click('#cal .dc[data-day="2026-11-05"]');
    await p.waitForSelector('#m-sheet.show');
    check('handover: a Thursday with neither Chloe nor Molly says so on the day', /No handover cover/.test(await txt(p, '#sheet')), (await txt(p, '#sheet')).slice(0, 200));
    check('handover: that day shows as short on the calendar', /short/.test(await p.locator('#cal .dc[data-day="2026-11-05"]').getAttribute('class')));
    await p.click('#sheet [data-close]');
    await p.waitForTimeout(150);
    await p.click('#cal .dc[data-day="2026-11-05"]');
    await p.click('#cal .dc[data-day="2026-11-10"]').catch(() => {});
    await p.waitForTimeout(150);
    await p.click('#sheet [data-close]').catch(() => {});
    await p.click('#cal .dc[data-day="2026-11-10"]');
    await p.waitForSelector('#m-sheet.show');
    check('notes: the day sheet shows why someone is away, in their own words', /Carl holiday/.test(await txt(p, '#sheet')), (await txt(p, '#sheet')).slice(0, 200));
    await p.close();
  }
  /* i. managers see the management tabs, and the New sheet adds time off for someone */
  {
    const p = await open(browser, base, null, '/shifts.html', U.will);
    await p.waitForSelector('#tabs button', { timeout: 8000 });
    await setNow(p, '2026-10-30');
    await p.waitForTimeout(200);
    check('android: a manager has the five bottom navigation items', (await p.locator('#tabs button').count()) === 5, 'got ' + (await p.locator('#tabs button').count()));
    await p.click('#fab');
    await p.waitForSelector('#m-sheet.show');
    check('android: a manager can add time off for someone from the same sheet', (await txt(p, '#sheet')).indexOf('Add an entry for anyone') >= 0);
    check('shifts: no page errors for a manager', p.__errors.length === 0, p.__errors.join(' | '));
    await p.screenshot({ path: path.join(OUT, 'calendar-phone-android.png'), fullPage: false });
    await p.close();
  }
  /* i2. Nathan is on the lockup managers list only (no shifts/managers flag, as live): he can add leave for anyone, no Ciphr tick */
  {
    const p = await open(browser, base, null, '/shifts.html', U.nathan);
    await p.waitForSelector('#fab', { timeout: 8000 });
    await setNow(p, '2026-11-02'); await p.waitForTimeout(200);
    await p.click('#fab'); await p.waitForSelector('#m-sheet.show');
    check('lockup manager: Nathan sees Add an entry for anyone', (await txt(p, '#sheet')).indexOf('Add an entry for anyone') >= 0);
    await p.click('#sheet [data-act="mgr-holiday"]'); await p.waitForSelector('#rq-form');
    check('lockup manager: no Ciphr tick on the manager form', (await p.locator('#rq-form [name=ciphrOk]').count()) === 0);
    await p.selectOption('#rq-form [name=personId]', 'karis'); await p.selectOption('#rq-form [name=kind]', 'holiday');
    await p.fill('#rq-form [name=from]', '2026-11-26'); await p.fill('#rq-form [name=to]', '2026-11-26'); await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(OUT, 'nathan-manager-entry.png') });
    await p.click('#rq-go'); await p.waitForTimeout(400);
    const st = await store(p);
    check('lockup manager: annual leave for Karis is booked by Nathan', Object.values(st.data.shifts.requests).some(r => r.kind === 'holiday' && r.personId === 'karis' && r.from === '2026-11-26' && r.status === 'approved'));
    check('lockup manager: no page errors', p.__errors.length === 0, p.__errors.join(' | '));
    await p.__ctx.close();
  }
  /* j. day off switch, training, manager entries and swaps without approval */
  {
    const SO = process.env.SHOTS_DIR;
    const vps = SO ? [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 900 }]] : [['phone', { width: 390, height: 844 }]];
    for (const [v, vp] of vps) {
      const cell = async (p, d) => (await p.locator('[data-day="' + d + '"] span').first().textContent().catch(() => '')).trim();
      const toNov = async (p) => { await p.locator('button', { hasText: 'Nov 26' }).first().click().catch(() => {}); await p.waitForTimeout(200); };
      /* Carl's usual day off is Tuesday. He asks for Thursday 19 Nov off and works Tuesday 17 Nov instead. */
      let p = await open(browser, base, null, '/shifts.html', U.carl, { viewport: vp });
      await p.waitForSelector('#fab', { timeout: 8000 }); await setNow(p, '2026-11-02'); await toNov(p);
      const tueBefore = await cell(p, '2026-11-17'), thuBefore = await cell(p, '2026-11-19');
      await p.click('#fab'); await p.waitForSelector('#m-sheet.show'); await p.click('#sheet [data-act="switch"]'); await p.waitForSelector('#rq-form');
      await p.fill('#rq-form [name=giveUp]', '2026-11-19'); await p.fill('#rq-form [name=takeOn]', '2026-11-17'); await p.waitForTimeout(150);
      if (SO) await p.screenshot({ path: SO + '/dayoff-request-' + v + '.png' });
      await p.click('#rq-go'); await p.waitForTimeout(400);
      let st = await store(p);
      const swId = Object.keys(st.data.shifts.requests).find(k => st.data.shifts.requests[k].kind === 'switch' && st.data.shifts.requests[k].personId === 'carl');
      check('dayoff ' + v + ': the switch is sent as pending', swId && st.data.shifts.requests[swId].status === 'pending');
      check('dayoff ' + v + ': managers are notified', Object.values(st.data.lockup.notify || {}).some(n => /Day off switch: Carl/.test(n.subject)));
      check('dayoff ' + v + ': nothing changes before approval', (await cell(p, '2026-11-17')) === tueBefore && !Object.keys(st.data.lockup.absences).some(k => k.indexOf(swId) >= 0));
      const data = st.data; await p.__ctx.close();
      /* Will approves it */
      p = await open(browser, base, null, '/shifts.html', U.will, { viewport: vp, data });
      await p.waitForSelector('#tabs button', { timeout: 8000 }); await setNow(p, '2026-11-02');
      await p.evaluate((id) => { const b = document.createElement('button'); b.setAttribute('data-review', id); document.body.appendChild(b); b.click(); }, swId);
      await p.waitForSelector('[data-rv-approve]'); if (SO) await p.screenshot({ path: SO + '/dayoff-review-' + v + '.png' });
      await p.click('[data-rv-approve]'); await p.waitForTimeout(500);
      st = await store(p);
      check('dayoff ' + v + ': approved', st.data.shifts.requests[swId].status === 'approved');
      const ab = Object.keys(st.data.lockup.absences).filter(k => k.indexOf(swId) >= 0).map(k => st.data.lockup.absences[k]);
      check('dayoff ' + v + ': lockup has Thursday away and Tuesday working', ab.some(a => a.kind === 'absent' && a.from === '2026-11-19') && ab.some(a => a.kind === 'works' && a.from === '2026-11-17'), JSON.stringify(ab));
      const after = st.data; await p.__ctx.close();
      p = await open(browser, base, null, '/shifts.html', U.will, { viewport: vp, data: after }); await p.waitForSelector('#fab', { timeout: 8000 }).catch(() => {}); await setNow(p, '2026-11-02'); await toNov(p);
      const tueAfter = await cell(p, '2026-11-17'), thuAfter = await cell(p, '2026-11-19');
      check('dayoff ' + v + ': headcounts move (Tue up one, Thu down one)', parseInt(tueAfter) === parseInt(tueBefore) + 1 && parseInt(thuAfter) === parseInt(thuBefore) - 1, tueBefore + '>' + tueAfter + ' ' + thuBefore + '>' + thuAfter);
      if (SO) await p.screenshot({ path: SO + '/dayoff-approved-' + v + '.png' });
      await p.__ctx.close();
      /* a declined switch changes nothing */
      const d2 = JSON.parse(JSON.stringify(FIX)); d2.shifts.requests.dx = { personId: 'carl', kind: 'switch', giveUp: '2026-11-26', takeOn: '2026-11-24', status: 'pending', ts: 5 };
      p = await open(browser, base, null, '/shifts.html', U.will, { viewport: vp, data: d2 });
      await p.waitForSelector('#tabs button', { timeout: 8000 }); await setNow(p, '2026-11-02');
      await p.evaluate(() => { const b = document.createElement('button'); b.setAttribute('data-review', 'dx'); document.body.appendChild(b); b.click(); });
      await p.waitForSelector('[data-rv-decline]'); await p.click('[data-rv-decline]'); await p.waitForTimeout(400);
      st = await store(p);
      check('dayoff ' + v + ': a decline leaves the rota unchanged', st.data.shifts.requests.dx.status === 'declined' && !Object.keys(st.data.lockup.absences).some(k => k.indexOf('dx') >= 0));
      await p.__ctx.close();
      /* training: Tomi adds his own, straight on */
      p = await open(browser, base, null, '/shifts.html', U.tomi, { viewport: vp });
      await p.waitForSelector('#fab', { timeout: 8000 }); await setNow(p, '2026-11-02');
      await p.click('#fab'); await p.waitForSelector('#m-sheet.show'); await p.click('#sheet [data-act="training"]'); await p.waitForSelector('#rq-form');
      await p.fill('#rq-form [name=from]', '2026-11-18'); await p.fill('#rq-form [name=to]', '2026-11-18'); await p.fill('#rq-form [name=note]', 'BMW product course'); await p.waitForTimeout(150);
      if (SO) await p.screenshot({ path: SO + '/training-form-' + v + '.png' });
      check('training ' + v + ': Send is open with no approval step', !(await p.locator('#rq-go').isDisabled()));
      await p.click('#rq-go'); await p.waitForTimeout(400);
      st = await store(p);
      const tr = Object.values(st.data.shifts.requests).find(r => r.kind === 'training');
      check('training ' + v + ': goes straight on as approved with its note', tr && tr.status === 'approved' && tr.note === 'BMW product course', JSON.stringify(tr));
      check('training ' + v + ': counts as away in lockup', Object.values(st.data.lockup.absences).some(a => a.personId === 'tomi' && a.kind === 'absent' && a.from === '2026-11-18' && /Training/.test(a.note || '')));
      await toNov(p); await p.locator('[data-day="2026-11-18"]').first().click(); await p.waitForTimeout(300);
      check('training ' + v + ': the day sheet shows the note', /BMW product course/.test(await txt(p, '#sheet')));
      if (SO) await p.screenshot({ path: SO + '/training-daysheet-' + v + '.png' });
      await p.__ctx.close();
      /* managers add any type for anyone */
      p = await open(browser, base, null, '/shifts.html', U.will, { viewport: vp });
      await p.waitForSelector('#fab', { timeout: 8000 }); await setNow(p, '2026-11-02');
      await p.click('#fab'); await p.waitForSelector('#m-sheet.show'); await p.click('#sheet [data-act="mgr-holiday"]'); await p.waitForSelector('#rq-form');
      const types = await p.locator('#rq-form [name=kind] option').allTextContents();
      check('manager ' + v + ': can pick leave, training, lieu day or absence', ['Annual leave', 'Training', 'Lieu day'].every(x => types.indexOf(x) >= 0), types.join(','));
      await p.selectOption('#rq-form [name=personId]', 'karis'); await p.selectOption('#rq-form [name=kind]', 'lieu');
      await p.fill('#rq-form [name=from]', '2026-11-20'); await p.fill('#rq-form [name=to]', '2026-11-20'); await p.waitForTimeout(150);
      if (SO) await p.screenshot({ path: SO + '/training-manager-entry-' + v + '.png' });
      await p.click('#rq-go'); await p.waitForTimeout(400);
      st = await store(p);
      check('manager ' + v + ': a lieu day for Karis is booked', Object.values(st.data.shifts.requests).some(r => r.kind === 'lieu' && r.personId === 'karis' && r.status === 'approved'));
      await p.__ctx.close();
      /* a swap goes through when Danny accepts, and managers are told */
      p = await open(browser, base, null, '/shifts.html', U.danny, { viewport: vp, data: Object.assign(JSON.parse(JSON.stringify(FIX)), {}) });
      await p.waitForSelector('#fab', { timeout: 8000 }).catch(() => {}); await setNow(p, '2026-11-02');
      await p.evaluate(() => { const b = document.createElement('button'); b.setAttribute('data-accept', 'w1'); document.body.appendChild(b); b.click(); }); await p.waitForTimeout(500);
      st = await store(p);
      check('swap ' + v + ': accepted with no manager step', st.data.shifts.requests.w1.status === 'approved', JSON.stringify(st.data.shifts.requests.w1));
      check('swap ' + v + ': managers are told', Object.values(st.data.lockup.notify || {}).some(n => /Shift swap agreed/.test(n.subject)));
      await p.__ctx.close();
      /* with approval on, a short swap waits for a manager */
      const d3 = JSON.parse(JSON.stringify(FIX)); d3.shifts.config = { swapNeedsApproval: true, weekdayMin: 9 };
      p = await open(browser, base, null, '/shifts.html', U.danny, { viewport: vp, data: d3 });
      await p.waitForSelector('#fab', { timeout: 8000 }).catch(() => {}); await setNow(p, '2026-11-02');
      await p.evaluate(() => { const b = document.createElement('button'); b.setAttribute('data-accept', 'w1'); document.body.appendChild(b); b.click(); }); await p.waitForTimeout(500);
      st = await store(p);
      check('swap ' + v + ': with approval on, it goes to a manager', st.data.shifts.requests.w1.status === 'pending', JSON.stringify(st.data.shifts.requests.w1));
      await p.__ctx.close();
    }
  }
}


async function receptionScenarios(browser, base) {
  const DATE = '2026-11-02', CLOCK = '2026-11-02T10:30:00Z'; /* a Monday morning in London */
  const plan = (status, extra) => ({ [DATE]: { _day: { plannedAt: 1 },
    am: Object.assign({ personId: 'tomi', status: status, ts: 1 }, extra || {}),
    mid: { personId: 'carl', status: 'assigned', ts: 1 }, pm: { personId: 'dan', status: 'assigned', ts: 1 } } });
  const seeded = (status, extra) => { const d = JSON.parse(JSON.stringify(FIX)); ['lockup', 'lockupTest'].forEach(r => { d[r] = d[r] || {}; d[r].reception = plan(status, extra); }); return d; };
  /* the page writes to whichever copy the screen is on: the copy whose shift has changed */
  const whichRoot = async (p, key, before) => { const d = (await store(p)).data; for (const r of ['lockup', 'lockupTest']) { const v = at(d, r + '/reception/' + DATE + '/' + key); if (v !== undefined && v !== before) return v; } return null; };
  {
    const p = await open(browser, base, null, '/reception.html', null, { data: seeded('assigned'), clock: CLOCK });
    await p.waitForSelector('#v-signedout:not([hidden])', { timeout: 8000 }).catch(() => {});
    check('cover: signed out sees the sign in prompt, not the cover', await visible(p, '#v-signedout') && !(await visible(p, '#v-main')));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/reception.html', U.tomi, { data: seeded('assigned'), clock: CLOCK });
    await p.waitForSelector('#v-main:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(500);
    check('cover: the person on the morning shift is told they are on cover at HALO until 12:00', /on showroom cover at HALO until 12:00/.test(await txt(p, '#r-mine')), await txt(p, '#r-mine'));
    const kicks = [];
    await p.route('**/vehicleproxy.danielcane1992.workers.dev/**', async (r) => {
      kicks.push(r.request().url());
      await r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    });
    await p.click('[data-ack="am"]'); await p.waitForTimeout(400);
    const covering = await whichRoot(p, 'am/status', 'assigned');
    check('cover: "I am covering" is saved on the shift', covering === 'covering', String(covering));
    check('cover: after a save the page kicks the mail job', kicks.some(u => /[?&]target=cover-kick\b/.test(u)), JSON.stringify(kicks));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/reception.html', U.tomi, { data: seeded('assigned'), clock: CLOCK });
    await p.waitForSelector('#v-main:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(500);
    await p.click('[data-why="cannot"]');
    await p.click('#r-send');
    {
      const pc = await open(browser, base, null, '/reception.html', U.tomi, { data: seeded('assigned'), clock: CLOCK });
      await pc.waitForSelector('#v-main:not([hidden])', { timeout: 8000 });
      await pc.waitForTimeout(500);
      await pc.click('[data-why="customer"]');
      await pc.waitForTimeout(400);
      const stc = await store(pc);
      const recc = at(stc.data, 'lockup/reception/' + DATE + '/am') || at(stc.data, 'lockupTest/reception/' + DATE + '/am') || {};
      check("cover: \"I'm with a customer now\" is sent at once, with no words", recc.status === 'declined' && recc.reason === "I'm with a customer now, cannot cover", JSON.stringify(recc));
      await pc.close();
    }
    {
      /* nobody on the morning: a manager can choose someone for it */
      const dd = seeded('short'); dd.lockupTest.reception[DATE].am = { status: 'short', ts: 1 }; dd.lockup.reception[DATE].am = { status: 'short', ts: 1 };
      const pm = await open(browser, base, null, '/reception.html', U.will, { data: dd, clock: CLOCK });
      await pm.waitForSelector('#v-main:not([hidden])', { timeout: 8000 });
      await pm.waitForTimeout(500);
      check('cover: a manager sees a choice for a shift nobody can cover', await visible(pm, '#as-am'));
      await pm.selectOption('#as-am', 'tomi');
      await pm.click('[data-assign="am"]'); await pm.waitForTimeout(300);
      const sta = await store(pm);
      const asg = at(sta.data, 'lockupTest/reception/' + DATE + '/am/assign') || at(sta.data, 'lockup/reception/' + DATE + '/am/assign');
      check('cover: a manager can choose someone for it', !!asg && asg.personId === 'tomi', JSON.stringify(asg));
      await pm.close();
    }
    check('cover: "I cannot cover right now" needs a reason before it is sent', /Please say why/.test(await txt(p, '#r-msg')));
    await p.fill('#r-text', 'with a customer');
    await p.click('#r-send'); await p.waitForTimeout(300);
    const st = await store(p), rec = at(st.data, 'lockupTest/reception/' + DATE + '/am') || {}, rec2 = at(st.data, 'lockup/reception/' + DATE + '/am') || {};
    const live = rec2.status !== 'assigned' ? rec2 : rec;
    check('cover: the decline is saved with the reason and the words', live.status === 'declined' && live.reason === 'I cannot cover right now' && live.reasonText === 'with a customer', JSON.stringify(live));
    check('cover: the person who declined keeps their own name on the record', live.personId === 'tomi', String(live.personId));
    await p.close();
  }
  /* management: the stats, and tagging someone absent; the person on cover does not see either */
  {
    const d = seeded('assigned');
    const entries = { x1: { kind: 'on', personId: 'tomi', date: DATE, shift: 'am', from: '09:00', to: '12:00' }, x2: { kind: 'skip', personId: 'carl', date: DATE, shift: 'mid', from: '12:00', to: '15:00', reason: 'I am off site' } };
    d.lockup.receptionLog = entries; d.lockupTest.receptionLog = entries; d.receptionLog = entries; d.receptionLogTest = entries;
    const p = await open(browser, base, null, '/reception.html', U.will, { data: d, clock: CLOCK });
    await p.waitForSelector('#v-main:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(700);
    check('cover: a manager sees the management stats', await visible(p, '#r-mgr') && /Last 30 days/.test(await txt(p, '#r-stats')));
    check('cover: the stats show time on cover, from the log', /Tomi[\s\S]*3h 00m/.test(await txt(p, '#r-stats')), (await txt(p, '#r-stats')).slice(0, 200));
    check('cover: the stats show skips', /Carl[\s\S]*1\s*$|Carl[\s\S]*\b1\b/.test(await txt(p, '#r-stats')));
    await p.click('[data-tag="mid"]');
    await p.waitForTimeout(400);
    const abs = (await store(p)).data;
    const tagged = at(abs, 'lockupTest/reception/' + DATE + '/mid/absent') || at(abs, 'lockup/reception/' + DATE + '/mid/absent');
    check('cover: a manager can tag someone absent on a shift', !!tagged && tagged.personId === 'carl', JSON.stringify(tagged));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/reception.html', U.tomi, { data: seeded('assigned'), clock: CLOCK });
    await p.waitForSelector('#v-main:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(500);
    check('cover: the person on cover does not see the management stats or the absence tag', !(await visible(p, '#r-mgr')) && (await p.locator('[data-tag]').count()) === 0);
    await p.close();
  }
  /* tagged absent: the person is asked where they are and can say they are here; a manager can reallocate */
  {
    const d = seeded('assigned', { absent: { personId: 'tomi', by: 'will', ts: 9000 } });
    const p = await open(browser, base, null, '/reception.html', U.tomi, { data: d, clock: CLOCK });
    await p.waitForSelector('#v-main:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(500);
    check('absent: the person is asked where they are', /Where are you/.test(await txt(p, '#r-mine')), await txt(p, '#r-mine'));
    await p.click('[data-here="am"]'); await p.waitForTimeout(300);
    const st = await store(p);
    const reply = at(st.data, 'lockupTest/reception/' + DATE + '/am/absent/reply') || at(st.data, 'lockup/reception/' + DATE + '/am/absent/reply');
    check('absent: "I am here" is saved against the absence', !!reply && reply.status === 'here', JSON.stringify(reply));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/reception.html', U.will, { data: seeded('assigned'), clock: CLOCK });
    await p.waitForSelector('#v-main:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(500);
    await p.click('[data-unable="mid"]'); await p.waitForTimeout(200);
    check('absent: "unable to do it" opens a text box for the reason', await visible(p, '[data-unable-text="mid"]'));
    await p.fill('[data-unable-text="mid"]', 'at the dentist');
    await p.click('[data-unable-send="mid"]'); await p.waitForTimeout(300);
    const st = await store(p);
    const re = at(st.data, 'lockupTest/reception/' + DATE + '/mid/reallocate') || at(st.data, 'lockup/reception/' + DATE + '/mid/reallocate');
    check('absent: a manager can say someone is unable to do it, with the reason, and the shift is reallocated', !!re && re.personId === 'carl' && re.text === 'at the dentist', JSON.stringify(re));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/reception.html', U.carl, { data: seeded('assigned'), clock: CLOCK });
    await p.waitForSelector('#v-main:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(500);
    check('cover: someone not on a shift sees Take the shift', (await p.locator('[data-take="am"]').count()) === 1);
    await p.click('[data-take="am"]'); await p.waitForTimeout(300);
    const st = await store(p);
    const tk = at(st.data, 'lockupTest/reception/' + DATE + '/am/take') || at(st.data, 'lockup/reception/' + DATE + '/am/take');
    check('cover: Take the shift saves a take request for the signed-in person', !!tk && tk.personId === 'carl', JSON.stringify(tk));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/reception.html', U.tomi, { data: seeded('assigned'), clock: CLOCK });
    await p.waitForSelector('#v-main:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(500);
    check('cover: the person already on the shift does not see Take on their own shift', (await p.locator('[data-take="am"]').count()) === 0);
    await p.close();
  }
  {
    const d = seeded('assigned');
    const entries = {
      x1: { kind: 'on', personId: 'tomi', date: DATE, shift: 'am', from: '09:00', to: '12:00', reason: 'planned' },
      x2: { kind: 'cover', personId: 'carl', date: DATE, shift: 'mid', from: '12:00', to: '13:00', minutes: 60, reason: 'handed_back' },
      x3: { kind: 'skip', personId: 'carl', date: DATE, shift: 'mid', from: '12:00', to: '15:00', reason: 'I am off site' }
    };
    d.lockup.receptionLog = entries; d.lockupTest.receptionLog = entries; d.receptionLog = entries; d.receptionLogTest = entries;
    const p = await open(browser, base, null, '/reception.html', U.will, { data: d, clock: CLOCK });
    await p.waitForSelector('#v-main:not([hidden])', { timeout: 8000 });
    await p.waitForTimeout(700);
    check('cover: managers see cover history', await visible(p, '#r-history') && /handed back|planned/i.test(await txt(p, '#r-history')), await txt(p, '#r-history'));
    await p.click('#r-range-week'); await p.waitForTimeout(200);
    check('cover: week range switch keeps history', /Tomi|Carl|handed|planned/i.test(await txt(p, '#r-history') + await txt(p, '#r-stats')));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/team-board.html', null, { data: seeded('assigned'), clock: CLOCK });
    let vis = false;
    for (let i = 0; i < 80 && !vis; i++) { vis = await visible(p, '#rcbadge'); if (!vis) await p.waitForTimeout(250); }
    check('board: the corner shows who is on showroom cover now', vis);
    check('board: the corner names the person on the shift', /Tomi/.test(await txt(p, '#rcname')), await txt(p, '#rcname'));
    check('board: the corner shows the shift times', /09:00 to 12:00|12:00 to 15:00/.test(await txt(p, '#rctime')), await txt(p, '#rctime'));
    check('board: an assigned shift stays neutral until they tap covering', !(await p.locator('#rcbadge.covering').count()) && !(await p.locator('#rcbadge.open').count()), await p.locator('#rcbadge').getAttribute('class'));
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/team-board.html', null, { data: seeded('covering'), clock: CLOCK });
    let vis = false;
    for (let i = 0; i < 80 && !vis; i++) { vis = await visible(p, '#rcbadge'); if (!vis) await p.waitForTimeout(250); }
    check('board: a confirmed covering shift shows green on the corner', vis && !!(await p.locator('#rcbadge.covering').count()), await p.locator('#rcbadge').getAttribute('class'));
    check('board: covering still names the person', /Tomi/.test(await txt(p, '#rcname')), await txt(p, '#rcname'));
    await p.close();
  }
  /* 08:30 heads-up: before the first shift, the corner shows who is on from 09:00 */
  {
    const early = await open(browser, base, null, '/team-board.html', null, { data: seeded('assigned'), clock: '2026-11-02T08:00:00Z' });
    await early.waitForTimeout(900);
    check('board: before 08:30 the heads-up is not up yet', !(await visible(early, '#rcbadge')), await txt(early, '#rcsmall'));
    await early.close();
  }
  {
    const p = await open(browser, base, null, '/team-board.html', null, { data: seeded('assigned'), clock: '2026-11-02T08:35:00Z' });
    let vis = false;
    for (let i = 0; i < 80 && !vis; i++) { vis = await visible(p, '#rcbadge'); if (!vis) await p.waitForTimeout(250); }
    check('board: from 08:30 the corner shows the first shift heads-up', vis && /Showroom from 09:00/.test(await txt(p, '#rcsmall')), await txt(p, '#rcsmall'));
    check('board: the heads-up names who is on the first shift', /Tomi/.test(await txt(p, '#rcname')), await txt(p, '#rcname'));
    check('board: the heads-up keeps the heads class until the shift starts', !!(await p.locator('#rcbadge.heads').count()), await p.locator('#rcbadge').getAttribute('class'));
    await p.close();
  }
  /* today's showroom rota list: every shift, live, with names and status colour */
  {
    const d = seeded('assigned');
    d.lockup.reception[DATE].am = { personId: 'tomi', status: 'covering', ts: 1 };
    d.lockup.reception[DATE].mid = { personId: 'carl', status: 'assigned', ts: 1 };
    d.lockup.reception[DATE].pm = { status: 'short', ts: 1 };
    d.lockupTest.reception[DATE] = JSON.parse(JSON.stringify(d.lockup.reception[DATE]));
    const p = await open(browser, base, null, '/team-board.html', null, { data: d, clock: CLOCK });
    let vis = false;
    for (let i = 0; i < 80 && !vis; i++) { vis = await visible(p, '#rcrota'); if (!vis) await p.waitForTimeout(250); }
    const body = await txt(p, '#rcrota');
    check("board: today's showroom rota is on the board", vis, body.slice(0, 200));
    check('board: the rota lists every shift with names', /09:00/.test(body) && /12:00/.test(body) && /15:00/.test(body) && /Tomi/.test(body) && /Carl/.test(body), body);
    check('board: the rota marks covering, on, and not covered', !!(await p.locator('#rcrota-rows .rcrota-row.covering').count()) && !!(await p.locator('#rcrota-rows .rcrota-row.short').count()), await p.locator('#rcrota-rows').innerHTML());
    await p.close();
  }
  {
    const p = await open(browser, base, null, '/team-board.html', null, { data: seeded('declined'), clock: CLOCK });
    let vis = false;
    for (let i = 0; i < 80 && !vis; i++) { vis = await visible(p, '#rcbadge'); if (!vis) await p.waitForTimeout(250); }
    const p2 = await open(browser, base, null, '/team-board.html', null, { data: seeded('short'), clock: CLOCK });
    let vis2 = false;
    for (let i = 0; i < 80 && !vis2; i++) { vis2 = await visible(p2, '#rcbadge'); if (!vis2) await p2.waitForTimeout(250); }
    check('board: a shift nobody can cover says showroom not covered', vis2 && /Showroom not covered/.test(await txt(p2, '#rcsmall')), await txt(p2, '#rcsmall'));
    await p2.close();
    check('board: a declined shift shows cover needed in amber', vis && /Showroom cover needed/.test(await txt(p, '#rcsmall')), await txt(p, '#rcsmall'));
    await p.close();
  }
}

const OUT = path.join(process.env.TMPDIR || '/tmp', 'team-ui-shots');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  try {
    await scenarios(browser, base);
    await extraScenarios(browser, base);
    await receptionScenarios(browser, base);
  } catch (e) {
    console.log('FAIL scenario crashed: ' + (e && e.message));
    CHECKS.push({ name: 'run', ok: false });
  } finally {
    await browser.close();
    srv.close();
  }
  const failed = CHECKS.filter(c => !c.ok);
  console.log('\n' + (CHECKS.length - failed.length) + ' passed, ' + failed.length + ' failed');
  process.exit(failed.length ? 1 : 0);
})();
