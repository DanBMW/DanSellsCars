/* node scripts/test-profit-estimates.js - estimates sync, with made-up cars and a throwaway key */
'use strict';
const assert = require('assert'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const E = require('./profit-estimates.js');
const key = crypto.randomBytes(32), keyB64 = key.toString('base64');
const est = { generated_at: '2026-12-10T21:00:00Z', months: {
  '2026-12': [ { reg: 'AB12 CDE', exec: 'DC', sold_date: '2026-12-03', estimate: 2500.4, vat_qualifying: false },
               { reg: 'XY34ZZZ', exec: 'CA', sold_date: '2026-12-04', estimate: -800 },
               { reg: 'NO55EXC', exec: null, sold_date: '2026-12-05', estimate: 900 },
               { reg: 'WI11ENT', exec: 'KJ', sold_date: '2026-12-06', estimate: 1200 } ],
  '2026-11': [ { reg: 'OL99DER', exec: 'TA', sold_date: '2026-11-20', estimate: 1500 } ] },
  unpriced: { '2026-12': [ { reg: 'UN11PRC', exec: 'MS', sold_date: '2026-12-08', reason: 'waiting for the stock record' },
                           { reg: 'WI11ENT', exec: 'KJ', sold_date: '2026-12-06', reason: 'x' } ],
              '2026-10': [ { reg: 'OC10OLD', exec: 'DW', sold_date: '2026-10-30', reason: 'no stock record found within 7 days' } ] } };
/* the same envelope Python's AESGCM writes: ciphertext then 16-byte tag */
const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
const ct = Buffer.concat([c.update(JSON.stringify(est)), c.final(), c.getAuthTag()]);
const env = { v: 1, alg: 'A256GCM', iv: iv.toString('base64'), ciphertext: ct.toString('base64') };
assert.deepStrictEqual(E.decrypt(env, key), est);
assert.throws(() => E.decrypt(env, crypto.randomBytes(32)));

const p = E.plan(est, { WI11ENT: 1 }, key);
const dec = p['2026-12'];
const idA = E.carId(key, 'AB12CDE');
assert.deepStrictEqual(dec.pub[idA], { exec: 'dc', profit: 2500, ts: 1796299200000 });
assert.strictEqual(Object.keys(dec.pub).length, 2, 'Will-entered and no-exec cars are not on the board');
assert.ok(!JSON.stringify(dec.pub).includes('AB12'), 'no reg on the public node');
assert.strictEqual(dec.priv[idA].reg, 'AB12CDE');
assert.deepStrictEqual(dec.priv._meta.unassigned, [{ reg: 'NO55EXC', estimate: 900, sold: '2026-12-05' }]);
assert.strictEqual(Object.values(dec.pub).find(x => x.exec === 'ca').profit, -800, 'a loss is stored as it is');
assert.deepStrictEqual(dec.priv._meta.unpriced, [{ reg: 'UN11PRC', exec: 'ms', sold: '2026-12-08', reason: 'waiting for the stock record' }], 'unpriced kept, Will-entered dropped');
assert.ok(p['2026-10'] && !Object.keys(p['2026-10'].pub).length && p['2026-10'].priv._meta.unpriced.length === 1, 'a month with only unpriced cars');

/* sync against a fake database */
const store = { 'profitprivate/months/2026-12': { d1: { reg: 'WI11ENT' } } }, wrote = {};
const db = { ref: p => ({ get: async () => ({ val: () => store[p] || null }), update: async u => Object.assign(wrote, u) }) };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'est-'));
fs.mkdirSync(path.join(dir, 'profit-estimates'));
fs.writeFileSync(path.join(dir, 'profit-estimates/estimates.json'), JSON.stringify(env));
(async () => {
  assert.deepStrictEqual(await E.sync(db, { repoDir: dir, keyB64: '', log: () => {} }), { skipped: 'no PROFIT_EST_KEY' });
  const r = await E.sync(db, { repoDir: dir, keyB64, log: () => {} });
  assert.strictEqual(r.shown, 3);
  assert.strictEqual(Object.keys(wrote['profitchallenge/months/2026-12/estimates']).length, 2);
  assert.strictEqual(Object.keys(wrote['profitchallenge/months/2026-11/estimates']).length, 1);
  assert.ok(wrote['profitprivate/estimates/2026-12']._meta);
  console.log('profit-estimates: all checks passed');
})().catch(e => { console.error(e); process.exit(1); });
