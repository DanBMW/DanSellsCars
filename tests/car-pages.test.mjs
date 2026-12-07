/* Tests for the per-car pages and their finance wording.   node --test tests/car-pages.test.mjs
   They build every page into a temp folder from the repo's own data, then check what FCA CONC 3 and the plan need. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkQuote, exampleRows, nominalRate, impliedApr } from '../scripts/car-pages/finance.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOW = new Date('2026-12-08T09:00:00Z');
const stock = JSON.parse(fs.readFileSync(path.join(ROOT, 'lookup/std-stock.json'), 'utf8')).cars;
const good = () => JSON.parse(JSON.stringify(stock.AV72YEK.finance));

test('a good quote passes, and its APR agrees with its own payments', () => {
  const f = good(); assert.deepEqual(checkQuote(f, NOW), { ok: true });
  assert.ok(Math.abs(impliedApr(f) - f.apr) < 0.01);
  assert.equal(nominalRate(11.9).toFixed(2), '11.30');
});
test('a quote fails closed when it is expired, incomplete or inconsistent', () => {
  assert.equal(checkQuote(good(), new Date('2027-01-01T00:00:00Z')).ok, false, 'expired');
  assert.equal(checkQuote(null, NOW).ok, false);
  for (const [k, v] of [['deposit', 2800], ['total_payable', 33000], ['charges', 9000], ['apr', 7.9], ['monthly', 300]]) {
    const f = good(); f[k] = v; assert.equal(checkQuote(f, NOW).ok, false, k + ' changed');
  }
  const f = good(); delete f.lender; assert.equal(checkQuote(f, NOW).ok, false, 'no lender');
});
test('the Representative example carries every CONC 3.5.5R item', () => {
  const labels = exampleRows(good()).map((r) => r[0]).join('|');
  for (const need of ['Cash price', 'Customer deposit', 'Total amount of credit', 'Representative APR', 'Rate of interest (fixed)', 'Duration', 'Monthly payments', 'Total charge for credit', 'Total amount payable', 'Lender'])
    assert.ok(labels.includes(need), need);
});

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'car-pages-'));
execFileSync('node', [path.join(ROOT, 'scripts/build-car-pages.mjs'), '--out', out, '--now', NOW.toISOString()], { stdio: 'pipe' });
const page = (reg) => fs.readFileSync(path.join(out, 'cars', reg, 'index.html'), 'utf8');
const strip = (h, re) => h.replace(re, '');

test('one page per car in stock, with the basics right', () => {
  const regs = Object.keys(stock); assert.ok(regs.length >= 200);
  for (const reg of regs) {
    const h = page(reg);
    assert.equal((h.match(/<h1[ >]/g) || []).length, 1, reg + ' h1');
    assert.ok(h.includes(`<link rel="canonical" href="https://dan-sells.co.uk/cars/${reg}/">`), reg + ' canonical');
    const t = /<title>([^<]*)<\/title>/.exec(h)[1]; assert.ok(t.length <= 70 && t.includes('Dan Sells'), reg + ' title ' + t);
    const d = /<meta name="description" content="([^"]*)"/.exec(h)[1]; assert.ok(d.length <= 160, reg + ' description length ' + d.length);
    for (const m of h.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)) JSON.parse(m[1]);
    for (const m of h.matchAll(/<img [^>]*>/g)) assert.ok(/ alt="[^"]+"/.test(m[0]), reg + ' img alt');
    assert.ok(h.includes('wa.me/447827138197'), reg + ' WhatsApp');
  }
});
test('a monthly figure only ever appears inside the Representative example, never in a headline, meta tag or JSON-LD', () => {
  let withEx = 0, without = 0;
  for (const [reg, c] of Object.entries(stock)) {
    const h = page(reg), f = c.finance;
    const inSection = /<section class="fin" id="finance"[\s\S]*?<\/section>\s*<section class="fin-off"/.exec(h);
    if (inSection) {
      withEx++;
      const body = inSection[0];
      assert.ok(/<h2 id="repH">Representative example<\/h2>/.test(body), reg + ' heading');
      for (const lab of ['Cash price', 'Customer deposit', 'Total amount of credit', 'Representative APR', 'Rate of interest (fixed)', 'Duration of agreement', 'Monthly payments', 'Total charge for credit', 'Total amount payable', 'Lender'])
        assert.ok(body.includes(lab), reg + ' row ' + lab);
      assert.ok(/credit broker, not a lender/.test(body) && body.includes('DA14 5BG') && body.includes('313486'), reg + ' broker statement');
      assert.ok(/Quote valid until/.test(body), reg + ' validity');
      const rest = strip(h, /<section class="fin" id="finance"[\s\S]*?<\/section>/);
      const m = f.monthly.toLocaleString('en-GB', { minimumFractionDigits: 2 });
      assert.ok(!rest.includes('£' + m), reg + ' monthly figure appears outside the example');
    } else {
      without++;
      assert.ok(h.includes('Ask Dan for a current finance quote.'), reg + ' fallback');
      assert.ok(!/monthly payments of/i.test(h), reg + ' shows a monthly with no quote');
    }
  }
  assert.ok(withEx > 200 && without >= 0);
});
test('no monthly wording leaks into titles, descriptions, OG or JSON-LD', () => {
  for (const reg of Object.keys(stock)) {
    const h = page(reg);
    const head = h.slice(0, h.indexOf('<style>'));
    assert.ok(!/month|APR|finance/i.test(head.replace(/<link[^>]*fontshare[^>]*>/g, '')), reg + ' finance wording in head');
  }
});
test('hostile data is escaped', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'car-xss-'));
  for (const d of ['lookup', 'automation', 'partials', 'scripts', 'scripts/car-pages']) fs.mkdirSync(path.join(tmp, d), { recursive: true });
  const evil = JSON.parse(JSON.stringify(stock.AV72YEK)); evil.colour = '"><script>alert(1)</script>'; evil.model = 'BMW <img src=x onerror=alert(1)>'; evil.finance.lender = '<b>x</b>';
  fs.writeFileSync(path.join(tmp, 'lookup/std-stock.json'), JSON.stringify({ cars: { AV72YEK: evil } }));
  for (const f of ['car-details', 'car-descriptions', 'sold-archive']) fs.writeFileSync(path.join(tmp, `automation/${f}.json`), '{}');
  for (const f of fs.readdirSync(path.join(ROOT, 'partials'))) fs.copyFileSync(path.join(ROOT, 'partials', f), path.join(tmp, 'partials', f));
  fs.copyFileSync(path.join(ROOT, 'dsfinance.js'), path.join(tmp, 'dsfinance.js'));
  fs.copyFileSync(path.join(ROOT, 'scripts/build-car-pages.mjs'), path.join(tmp, 'scripts/build-car-pages.mjs'));
  fs.copyFileSync(path.join(ROOT, 'scripts/car-pages/finance.mjs'), path.join(tmp, 'scripts/car-pages/finance.mjs'));
  execFileSync('node', [path.join(tmp, 'scripts/build-car-pages.mjs'), '--out', path.join(tmp, 'o'), '--now', NOW.toISOString()], { stdio: 'pipe' });
  const h = fs.readFileSync(path.join(tmp, 'o/cars/AV72YEK/index.html'), 'utf8');
  assert.ok(!h.includes('<script>alert(1)') && !h.includes('<img src=x') && !h.includes('<b>x</b>'));
});
test('recently sold cars redirect to the Finder and stay out of search results and the sitemap', () => {
  const sm = fs.readFileSync(path.join(out, 'cars-sitemap.xml'), 'utf8');
  const sold = Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'automation/sold-archive.json'), 'utf8'))).map((s) => s?.ladder?.reg).filter((r) => r && !stock[r]);
  assert.ok(sold.length > 50);
  for (const r of sold.slice(0, 20)) { const h = page(r); assert.ok(h.includes('noindex') && h.includes("location.replace('/finder/')")); assert.ok(!sm.includes(`/cars/${r}/`)); }
});
