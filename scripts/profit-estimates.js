/* profit-estimates.js - estimated used car profits on the board until Will enters the real ones.
 * Dan, 10 December 2026: "lets automate the figures and in wills weekly email invite him the
 * opportunity to update/correct the figures"; "yes to only doing those will didnt enter".
 *
 * Input: profit-estimates/estimates.json, an AES-256-GCM envelope ({v:1, alg:'A256GCM', iv,
 * ciphertext}, tag on the end of the ciphertext) written on the PC by
 * staff-stats/publish_estimates.py. Plain form:
 *   { generated_at, months: { "2026-12": [ {reg, exec, sold_date, estimate, vat_qualifying} ] } }
 * exec is the Fullpower initials (CA, CH, DC, DW, KJ, MS, TA, PS) or null.
 *
 * Output, written with the Admin SDK on every lockup-emails run (no rules change: the Admin SDK
 * is not bound by them, the public node is already readable by all, the private one by Will and Dan):
 *   profitchallenge/months/<m>/estimates/<id> = { exec, profit }        public: no reg, no date
 *   profitprivate/estimates/<m>/<id>         = { reg, exec, estimate, sold, vatq }
 *   profitprivate/estimates/<m>/_meta        = { generated, unassigned: [{reg, estimate, sold}],
 *                                                unpriced: [{reg, exec, sold, reason}] }  (sold, no estimate yet)
 * <id> is an HMAC of the reg under the key, so it cannot be turned back into a registration.
 * A car Will has entered (its reg in profitprivate/months/<this or last month>, or on a public deal
 * from before the move) is left out: Will's figure always wins. A car with no exec is private only.
 * Nothing on the page names where the figures come from; they are only called estimated.
 *
 * F&I (Dan, 12 December 2026: "dont break them down on profit board, just show total profit"; "include
 * finance comms estimated"). Each car in the file may carry fi_products, fi_finance (null: financed,
 * no price yet) and financed. Then:
 *   the public estimate's profit is chassis + products + finance (one figure, no breakdown);
 *   profitprivate/fi/<m>/<id>       = { reg, products, finance, financed }   every car, entered or not
 *   profitchallenge/fi/<m>/<dealId> = £                                       public, a number only
 * for each of Will's deals: products + his finance commission (profitprivate/months/<m>/<dealId>/fin,
 * typed on profits.html) or, until he types one, the estimated finance. The board adds it to the
 * deal's profit. Admin SDK writes, so neither node needs a rules change to be written.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const FILE = 'profit-estimates/estimates.json';
const EXEC = { CA: 'ca', CH: 'ch', DC: 'dc', DW: 'dw', KJ: 'kj', MS: 'ms', TA: 'ta', PS: 'ps' };
const normReg = r => String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const prevMonth = mk => { let y = +mk.slice(0, 4), m = +mk.slice(5, 7) - 1; if (m < 1) { m = 12; y--; } return y + '-' + String(m).padStart(2, '0'); };
const nextMonth = mk => { let y = +mk.slice(0, 4), m = +mk.slice(5, 7) + 1; if (m > 12) { m = 1; y++; } return y + '-' + String(m).padStart(2, '0'); };

function keyFrom(b64) {
  const key = Buffer.from(String(b64 || '').trim(), 'base64');
  if (key.length !== 32) throw new Error('PROFIT_EST_KEY must be a base64 32-byte key');
  return key;
}
function decrypt(envelope, key) {
  if (!envelope || envelope.v !== 1 || envelope.alg !== 'A256GCM') throw new Error('not an A256GCM v1 envelope');
  const iv = Buffer.from(envelope.iv, 'base64'), all = Buffer.from(envelope.ciphertext, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(all.subarray(all.length - 16));
  return JSON.parse(Buffer.concat([d.update(all.subarray(0, all.length - 16)), d.final()]).toString('utf8'));
}
/* the months the file covers: priced cars and, since 11 December 2026, unpriced ones */
const monthsOf = est => Object.keys(Object.assign({}, (est && est.months) || {}, (est && est.unpriced) || {})).filter(mk => /^\d{4}-\d{2}$/.test(mk)).sort();
const fiOf = c => {
  const p = Math.round(Number(c && c.fi_products) || 0), f = c && c.fi_finance;
  return { products: p, finance: f == null ? null : Math.round(Number(f) || 0), financed: !!(c && c.financed) };
};
const carId = (key, reg) => crypto.createHmac('sha256', key).update('est|' + normReg(reg)).digest('hex').slice(0, 16);

/* plan(est, entered, key) -> { <m>: { pub, priv } } ; pure, so the tests need no database */
function plan(est, enteredRegs, key) {
  const out = {};
  monthsOf(est).forEach(mk => {
    if (!/^\d{4}-\d{2}$/.test(mk)) return;
    const pub = {}, priv = {}, unassigned = [];
    ((est.months || {})[mk] || []).forEach(c => {
      const reg = normReg(c && c.reg), v = Math.round(Number(c && c.estimate));
      if (!reg || !isFinite(v) || Math.abs(v) > 100000 || enteredRegs[reg]) return;
      const exec = EXEC[String(c.exec || '').toUpperCase()] || null;
      if (!exec) { unassigned.push({ reg, estimate: v, sold: String(c.sold_date || '') }); return; }
      const id = carId(key, reg);
      /* ts (midday on the sold date) puts the car on the right day of the month-on-month chart */
      const ts = Date.parse(String(c.sold_date || '') + 'T12:00:00Z');
      const fi = fiOf(c), total = v + fi.products + (fi.finance || 0);
      pub[id] = isFinite(ts) ? { exec, profit: total, ts } : { exec, profit: total };
      priv[id] = { reg, exec, estimate: v, sold: String(c.sold_date || ''), vatq: !!c.vat_qualifying,
        fiProducts: fi.products, fiFinance: fi.finance, financed: fi.financed };
    });
    /* sold used cars with no estimate yet (est.unpriced, from 11 December 2026): Will enters these */
    const unpriced = (((est.unpriced || {})[mk]) || []).filter(c => c && !enteredRegs[normReg(c.reg)])
      .map(c => ({ reg: normReg(c.reg), exec: EXEC[String(c.exec || '').toUpperCase()] || null, sold: String(c.sold_date || ''), reason: String(c.reason || '') }));
    priv._meta = { generated: String(est.generated_at || ''), unassigned, unpriced };
    /* F&I for every car, entered by Will or not, keyed by the same id */
    const fi = {};
    ['months', 'unpriced'].forEach(sec => (((est[sec] || {})[mk]) || []).forEach(c => {
      const reg = normReg(c && c.reg);
      if (reg && c && c.fi_products != null) fi[carId(key, reg)] = Object.assign({ reg }, fiOf(c));
    }));
    out[mk] = { pub, priv, fi };
  });
  return out;
}

/* dealFi(fiByReg, deals, priv) -> { dealId: £ } ; pure. Will's own finance commission wins. */
function dealFi(fiByReg, deals, priv) {
  const out = {};
  Object.keys(deals || {}).forEach(id => {
    const reg = normReg(((priv || {})[id] || {}).reg || (deals[id] || {}).reg);
    const f = reg && fiByReg[reg];
    if (!f) return;
    const pv = (priv || {})[id] || {};
    const own = pv.fin != null && isFinite(Number(pv.fin));
    const v = f.products + (own ? Math.round(Number(pv.fin)) : (f.finance || 0));
    if (v) out[id] = v;
  });
  return out;
}

async function enteredRegs(db, months) {
  const have = {};
  for (const mk of months) {
    const priv = (await db.ref('profitprivate/months/' + mk).get()).val() || {};
    Object.values(priv).forEach(d => { if (d && d.reg) have[normReg(d.reg)] = 1; });
    const deals = (await db.ref('profitchallenge/months/' + mk + '/deals').get()).val() || {};
    Object.values(deals).forEach(d => { if (d && d.reg) have[normReg(d.reg)] = 1; });
  }
  return have;
}

/* db: Admin SDK database. opts: { repoDir, keyB64, dry, log } */
async function sync(db, opts) {
  const say = opts.log || console.log;
  if (!opts.keyB64) return { skipped: 'no PROFIT_EST_KEY' };
  let env;
  try { env = JSON.parse(fs.readFileSync(path.join(opts.repoDir, FILE), 'utf8')); } catch (e) { return { skipped: 'no ' + FILE }; }
  const key = keyFrom(opts.keyB64), est = decrypt(env, key);
  const months = monthsOf(est);
  /* Will may file a car under the month before or after the sale date, so look either side */
  const look = {}; months.forEach(mk => { look[mk] = 1; look[prevMonth(mk)] = 1; look[nextMonth(mk)] = 1; });
  const p = plan(est, await enteredRegs(db, Object.keys(look)), key);
  const ups = {}; let shown = 0, withFi = 0;
  const fiByReg = {};
  Object.keys(p).forEach(mk => {
    ups['profitchallenge/months/' + mk + '/estimates'] = Object.keys(p[mk].pub).length ? p[mk].pub : null;
    ups['profitprivate/estimates/' + mk] = p[mk].priv;
    ups['profitprivate/fi/' + mk] = Object.keys(p[mk].fi).length ? p[mk].fi : null;
    Object.values(p[mk].fi).forEach(f => { fiByReg[f.reg] = f; });
    shown += Object.keys(p[mk].pub).length;
  });
  /* F&I on Will's entered deals, in the months the file covers and either side (as enteredRegs) */
  if (Object.keys(fiByReg).length) {
    for (const mk of Object.keys(look)) {
      const deals = (await db.ref('profitchallenge/months/' + mk + '/deals').get()).val() || {};
      const priv = (await db.ref('profitprivate/months/' + mk).get()).val() || {};
      const v = dealFi(fiByReg, deals, priv);
      withFi += Object.keys(v).length;
      ups['profitchallenge/fi/' + mk] = Object.keys(v).length ? v : null;
    }
  }
  say((opts.dry ? '[dry] ' : '') + 'profit estimates: ' + shown + ' estimated car(s) on the board across ' + months.join(', ') + ', F&I on ' + withFi + ' entered deal(s)');
  if (!opts.dry && Object.keys(ups).length) await db.ref().update(ups);
  return { shown, months };
}

module.exports = { sync, plan, dealFi, decrypt, carId, keyFrom, normReg, EXEC };
