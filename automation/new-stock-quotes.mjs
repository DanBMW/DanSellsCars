// The lender's own BMW Select (PCP) quote for every new car, and its VIN.
//
// Each car's page on stock.bmw.co.uk loads a BMW Financial Services quote
// (served by Codeweavers) when a normal visitor opens it. This opens each page
// once, in headless Chrome, one at a time with a pause, and records what the
// browser was sent: the plain VIN (Vehicle.Physical.Vin) and the PCP quote the
// page itself asked for (£4,500 deposit, 48 months, 10,000 miles a year).
//
// Hard rules (CLAUDE.md, "New car lender quotes"):
//  - the locator's vin/iv are never decrypted, only passed through in the url;
//  - nothing is requested that the page does not request itself, and no key,
//    token or quote id is written anywhere;
//  - every figure is the lender's own; nothing here calculates a payment.
//
//   python3 automation/new-stock-urls.py > /tmp/ns-urls.json
//   node automation/new-stock-quotes.mjs /tmp/ns-urls.json
//
// Writes lookup/new-stock-quotes.json keyed by order number.
//
// PCH (Dan, 23 Dec 2026, for lease-deals.html): the same page, on the same
// visit, also loads BMW Contract Hire on BMW's default terms (initial rental,
// 48 months, 10,000 miles) and the car's recommended OTR (the cash quote in
// its calculate response). Both are recorded as the page received them into
// lookup/new-stock-pch.json. Nothing is clicked and no extra request is made. A car whose page
// gives no PCP quote today keeps yesterday's only while its ValidTo is still
// in the future; new-cars.html applies its own checks on top.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require(process.env.PUPPETEER_PATH || 'puppeteer-core');

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'lookup', 'new-stock-quotes.json');
const urls = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const limit = +(process.env.LIMIT || 0) || urls.length;
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DEPOSITS = [500, 1500, 3000];

let prev = {};
try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')).quotes || {}; } catch (e) {}
const OUT_PCH = path.join(path.dirname(OUT), 'new-stock-pch.json');
let prevPch = {};
try { prevPch = JSON.parse(fs.readFileSync(OUT_PCH, 'utf8')).deals || {}; } catch (e) {}

function pickPch(t) {
  const pr = t && t.Finance && t.Finance.Product, q = t && t.Finance && t.Finance.Quote;
  if (!pr || pr.Key !== 'CONTRACT_HIRE' || !q || !(q.RegularPayment > 0)) return null;
  const d = q.Deposit || {};
  return {
    product: 'BMW Contract Hire (PCH)', lender: pr.Lender || null,
    monthly: q.RegularPayment, payments: q.TotalNumberOfRegularPayments,
    term_months: q.Term, initial_rental: d.Cash, lender_contribution: d.LenderContribution || 0,
    retailer_contribution: d.RetailerContribution || 0, manufacturer_contribution: d.ManufacturerContribution || 0,
    otr: q.OnTheRoadPriceIncludingDiscounts, annual_mileage: q.AnnualMileage,
    contract_mileage: q.ContractMileage, excess_pence: q.ExcessMileageRate,
    vat_inclusive: q.ResultsAreVatExclusive === false,
    valid_to: q.ValidTo, quoted_at: q.QuotedAt
  };
}
function pickRrp(t) {
  const v = t && t.VehicleResults && t.VehicleResults[0];
  const nf = v && (v.FinanceProductResults || []).find(f => f.Key === 'NO_FINANCE');
  const c = nf && nf.Quote && nf.Quote.CashPrice;
  return c > 0 ? c : null;
}
const pch = {};
let pchGot = 0;

function pick(t) {
  const pr = t && t.Finance && t.Finance.Product, q = t && t.Finance && t.Finance.Quote;
  if (!pr || pr.Key !== 'PCP' || !q || !(q.RegularPayment > 0)) return null;
  return {
    product: 'BMW Select (PCP)', lender: pr.Lender || null,
    monthly: q.RegularPayment, payments: q.TotalNumberOfRegularPayments,
    term_months: q.Term, cash_price: q.TotalPrice, deposit: q.TotalDeposit,
    deposit_contribution: q.TotalContribution || 0, amount_of_credit: q.Balance,
    final_payment: q.Residual, total_payable: q.TotalAmountPayable,
    charge_for_credit: q.ChargesForCredit, annual_mileage: q.AnnualMileage,
    excess_pence: q.ExcessMileageRate, apr: q.Apr,
    valid_to: q.ValidTo, quoted_at: q.QuotedAt
  };
}

const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const quotes = {};
let got = 0, vins = 0;
for (const r of urls.slice(0, limit)) {
  const pg = await browser.newPage();
  await pg.setRequestInterception(true);
  pg.on('request', q => ['image', 'media', 'font'].includes(q.resourceType()) ? q.abort() : q.continue());
  const rec = { vin: null, quote: null, pch: null, rrp: null, opts: null };
  // Why a car gave nothing, for the log only: statuses, product keys and
  // errors, never a key, token, quote id or figure.
  const why = { seen: 0, status: [], products: [], errors: [] };
  pg.on('response', async x => {
    if (/jsonfinance\/calculate/i.test(x.url()) && x.request().method() !== 'OPTIONS') {
      try { const c = pickRrp(JSON.parse(await x.text())); if (c) rec.rrp = c; } catch (e) {}
      return;
    }
    if (!/codeweavers\.net\/api\/finance\/quote\//i.test(x.url())) return;
    if (x.request().method() === 'OPTIONS') return;
    why.seen++; why.status.push(x.status());
    let t; try { t = JSON.parse(await x.text()); } catch (e) { why.errors.push(String(e.message).slice(0, 80)); return; }
    const k = t && t.Finance && t.Finance.Product && t.Finance.Product.Key; if (k) why.products.push(k);
    const v = t && t.Vehicle && t.Vehicle.Physical && t.Vehicle.Physical.Vin;
    if (v && /^W[A-Z0-9]{16}$/.test(v)) rec.vin = v;
    const h = pickPch(t);
    // While trying other deposits, keep only those Contract Hire quotes.
    if (rec.opts) { if (h) rec.opts.push(h); return; }
    const p = pick(t); if (p) rec.quote = p;
    if (h) rec.pch = h;
  });
  try {
    await pg.goto(r.url, { waitUntil: 'networkidle2', timeout: 60000 });
    await sleep(4000);
    // Dan, 23 Dec 2026: for cars that make the lease page (10%+ off the
    // recommended OTR), also get BMW's own Contract Hire quote at each lease
    // page deposit, by moving the page's initial rental slider as a customer
    // would. Only these few cars, so the job stays light.
    if (rec.pch && rec.rrp && rec.pch.otr) {
      const price = rec.pch.otr - rec.pch.retailer_contribution - rec.pch.manufacturer_contribution;
      if ((rec.rrp - price) / rec.rrp >= 0.10) {
        rec.opts = [];
        // Open the Contract Hire panel first: until it is open the page has no
        // term or mileage sliders and drifts to 24 months / 6,000 miles.
        await pg.evaluate(async () => {
          const s = document.querySelector('dsd-calculator').shadowRoot;
          const b = [...s.querySelectorAll('button')].find(e => e.textContent.trim() === 'Please select');
          if (!b) return;
          b.click(); await new Promise(r => setTimeout(r, 800));
          const o = [...s.querySelectorAll('li,[role=option]')].find(e => e.textContent.trim() === 'BMW Contract Hire');
          if (o) o.click();
        });
        await sleep(2500);
        const same = o => o.term_months === rec.pch.term_months && o.annual_mileage === rec.pch.annual_mileage;
        for (const amt of DEPOSITS) {
          const ok = await pg.evaluate((v, term, miles) => {
            const s = document.querySelector('dsd-calculator').shadowRoot;
            const rs = [...s.querySelectorAll('input')].filter(e => e.type === 'range');
            const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            const go = (el, val) => { set.call(el, String(val)); el.dispatchEvent(new Event('input', { bubbles: true, composed: true })); el.dispatchEvent(new Event('change', { bubbles: true, composed: true })); };
            const dep = rs.find(e => e.step === '500'), t = rs.find(e => e.step === '3'), mi = rs.find(e => e.step === '1000');
            if (!dep || !t || !mi) return false;
            go(dep, v);
            if (t.value !== String(term)) go(t, term);
            if (mi.value !== String(miles)) go(mi, miles);
            return true;
          }, amt, rec.pch.term_months, rec.pch.annual_mileage);
          if (!ok) break;
          for (let i = 0; i < 20 && !rec.opts.some(o => o.initial_rental === amt && same(o)); i++) await sleep(500);
          await sleep(300);
        }
        rec.opts = rec.opts.filter(same);
      }
    }
  } catch (e) { console.log(r.order, 'page did not settle:', e.message); }
  await pg.close();
  const old = prev[r.order];
  if (rec.quote) { got++; quotes[r.order] = { vin: rec.vin, ...rec.quote, fetched_at: new Date().toISOString() }; }
  else if (old && Date.parse(old.valid_to) > Date.now()) quotes[r.order] = old;
  else if (rec.vin) quotes[r.order] = { vin: rec.vin };
  if (rec.vin) vins++;
  const oldP = prevPch[r.order];
  if (rec.pch && rec.rrp) {
    pchGot++;
    const options = {};
    for (const o of rec.opts || []) if (DEPOSITS.includes(o.initial_rental) && o.payments === rec.pch.payments) options[o.initial_rental] = {
      monthly: o.monthly, otr: o.otr, retailer_contribution: o.retailer_contribution,
      manufacturer_contribution: o.manufacturer_contribution, lender_contribution: o.lender_contribution };
    pch[r.order] = { ...rec.pch, recommended_otr: rec.rrp, ...(Object.keys(options).length ? { options } : {}), fetched_at: new Date().toISOString() };
  }
  else if (oldP && Date.parse(oldP.valid_to) > Date.now()) pch[r.order] = oldP;
  console.log(r.order, rec.vin ? 'vin' : 'no vin', rec.quote ? rec.quote.monthly : 'no quote', rec.pch ? 'pch ' + rec.pch.monthly : 'no pch', rec.opts ? 'deposits ' + rec.opts.length : '', rec.rrp ? 'rrp ' + rec.rrp : 'no rrp');
  if (!rec.quote) console.log('  why:', why.seen ? `${why.seen} quote responses, status ${[...new Set(why.status)].join('/')}, products ${[...new Set(why.products)].join('/') || 'none'}${why.errors.length ? ', errors ' + [...new Set(why.errors)].join(' | ') : ''}` : 'the page made no Codeweavers quote request');
  await sleep(3000);
}
await browser.close();
// The PCH file is written on its own test, so a PCP problem never empties it
// and a PCH problem never stops the PCP quotes.
if (pchGot >= Math.min(10, limit) / 2) {
  fs.writeFileSync(OUT_PCH, JSON.stringify({ generated_at: new Date().toISOString(), source: 'stock.bmw.co.uk vehicle pages, BMW Financial Services Contract Hire quote and recommended OTR as loaded by the page', count: pchGot, deals: pch }, null, 1) + '\n');
  console.log(`${pchGot} PCH quotes, written to ${OUT_PCH}`);
} else console.log('only', pchGot, 'PCH quotes, keeping the old PCH file');
if (got < Math.min(10, limit) / 2) { console.log('only', got, 'quotes, keeping the old file'); process.exit(1); }
fs.writeFileSync(OUT, JSON.stringify({ generated_at: new Date().toISOString(), source: 'stock.bmw.co.uk vehicle pages, BMW Financial Services quote as loaded by the page', count: got, quotes }, null, 1) + '\n');
console.log(`${vins} VINs, ${got} quotes, written to ${OUT}`);
