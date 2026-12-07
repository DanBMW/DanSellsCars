#!/usr/bin/env node
/* One World, Wednesday: builds a page for every car in lookup/std-stock.json at /cars/<REG>/.
 *
 *   node scripts/build-car-pages.mjs [--out site-cars] [--now 2026-12-08T09:00:00Z] [--site https://dan-sells.co.uk]
 *
 * The output is NOT committed (site-cars/ is git-ignored) and GitHub Pages never runs this, so the live site is
 * unaffected until a host that runs a build step is switched on (the Cloudflare preview). It reads only files
 * that are already public: lookup/std-stock.json, automation/car-details.json, automation/car-descriptions.json,
 * automation/sold-archive.json and the shared partials. No network access, no secrets.
 *
 * Output:  <out>/cars/<REG>/index.html   one per car in stock
 *          <out>/cars/<REG>/index.html   a small redirect to the Finder for each recently sold car
 *          <out>/cars-sitemap.xml        the in-stock pages (sold stubs are noindex and left out)
 * Wording and rules for the finance block: scripts/car-pages/finance.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { checkQuote, exampleRows, STATUS_LINE, BROKER_SHORT, FIRM_ADDRESS, FALLBACK_TEXT, gbp, num } from './car-pages/finance.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const OUT = path.resolve(arg('out', path.join(ROOT, 'site-cars')));
const NOW = new Date(arg('now', new Date().toISOString()));
const SITE = arg('site', 'https://dan-sells.co.uk').replace(/\/$/, '');
const WA = '447827138197';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jsonLd = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readJson = (p) => JSON.parse(read(p));

/* ---- shared pieces: the site's own partials, stamped exactly as build.js does, and the one broker statement ---- */
const partials = {};
for (const f of fs.readdirSync(path.join(ROOT, 'partials'))) if (f.endsWith('.html')) partials[f.slice(0, -5)] = read('partials/' + f).trimEnd();
const stamp = (name, vars = {}) => partials[name].replace(/\{\{(\w+)\|([^}]*)\}\}/g, (_, k, d) => (k in vars ? vars[k] : d));
const assetVersion = (() => { const h = crypto.createHash('sha1'); for (const a of ['style.css', 'premium.css', 'content-premium.css', 'funnel.css']) if (fs.existsSync(path.join(ROOT, a))) h.update(fs.readFileSync(path.join(ROOT, a))); return h.digest('hex').slice(0, 8); })();
const BROKER = (() => { const w = {}; vm.runInNewContext(read('dsfinance.js'), { window: w, document: {}, console }); return w.dsFin.BROKER; })();

/* ---- helpers ---- */
const normReg = (r) => { const s = String(r || '').toUpperCase().replace(/\s+/g, ''); return /^[A-Z]{2}\d{2}[A-Z]{3}$/.test(s) ? s.slice(0, 4) + ' ' + s.slice(4) : s; };
const DRIVE = { FourWheel: 'Four-wheel drive', RearWheel: 'Rear-wheel drive', FrontWheel: 'Front-wheel drive' };
const ukDate = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' }); };
const monthYear = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'Europe/London' }); };
const fit = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/[\s,;:.\-]+\S*$/, '') + '\u2026');
const finderUrl = (car) => '/finder/?car=' + encodeURIComponent(car.reg);
const finderSeries = (series) => '/finder/?s=' + Buffer.from(JSON.stringify({ budget_type: 'cash', cash_gbp: 0, monthly_gbp: 0, flexible: true, new_used: 'used', body: [], body_must: false, fuel: [], fuel_must: false, models: [series], models_must: false, max_miles: 0, year_from: 0 }), 'utf8').toString('base64');

const shortModel = (m) => String(m).replace(/\s*\bEuro \d\b(\s*\(s\/s\))?/gi, '').replace(/\s*\b\d dr\b/gi, '').replace(/\s+/g, ' ').trim();
function pageTitle(c) { const m = shortModel(c.model), full = `${c.year} ${m}, ${c.colour}, ${num(c.mileage_miles)} miles | Dan Sells, Sidcup`;
  if (full.length <= 66) return full; const mid = `${c.year} ${m}, ${num(c.mileage_miles)} miles | Dan Sells`; return mid.length <= 66 ? mid : fit(`${c.year} ${m}`, 52) + ' | Dan Sells'; }
function pageDescription(c) { return fit(`${c.year} ${shortModel(c.model)} in ${c.colour} with ${num(c.mileage_miles)} miles. Cash price ${gbp(c.price_gbp, 0)}. At Hedin BMW Ruxley in Sidcup with Dan. WhatsApp Dan to ask about it or arrange a viewing.`, 158); }
const waLink = (text) => `https://wa.me/${WA}?text=${encodeURIComponent(text)}`;

/* ---- one in-stock car ---- */
function carPage(c, det, desc) {
  const url = `${SITE}/cars/${c.reg}/`;
  const imgs = (c.images && c.images.length ? c.images : c.image ? [c.image] : []).slice(0, 12);
  const title = pageTitle(c), description = pageDescription(c);
  const q = checkQuote(c.finance, NOW);
  const name = `${c.year} ${c.model}`;
  const waCar = waLink(`Hi Dan, I like the ${c.model} (${c.year}), reg ${normReg(c.reg)}, on your website. Is it still available?`);
  const waCall = waLink(`Hi Dan, could you give me a call about the ${name}, reg ${normReg(c.reg)}? Best time: `);
  const waFin = waLink(`Hi Dan, can I get a finance quote for the ${name}, reg ${normReg(c.reg)}?`);
  const facts = [
    ['Registration', normReg(c.reg)], ['Year', c.year], ['Mileage', `${num(c.mileage_miles)} miles`], ['Fuel', c.fuel], ['Gearbox', c.gearbox], ['Body', c.body],
    ['Colour', c.colour], ['Power', c.power], ['Trim', c.trim], ['Drive', DRIVE[c.drive] || c.drive], ['Seats', c.seats], ['Doors', det.doors || c.doors],
    ['First registered', det.first_reg ? monthYear(det.first_reg) : ''], ['CO\u2082', det.co2_gkm ? `${det.co2_gkm} g/km` : ''],
    ['Electric range', det.ev_miles ? `${num(det.ev_miles)} miles (manufacturer figure; real-world range varies)` : ''], ['Boot', det.boot_l ? `${num(det.boot_l)} litres` : ''],
    ['Weight', det.weight_kg ? `${num(det.weight_kg)} kg` : ''],
  ].filter(([, v]) => v !== '' && v != null && v !== 0);
  const eq = (det.equipment || []).filter(Boolean);
  const ld = { '@context': 'https://schema.org', '@type': 'Car', name, url, brand: { '@type': 'Brand', name: 'BMW' }, model: c.model.replace(/^BMW\s+/, ''),
    vehicleModelDate: String(c.year), color: c.colour, fuelType: c.fuel, bodyType: c.body, vehicleTransmission: c.gearbox,
    mileageFromOdometer: { '@type': 'QuantitativeValue', value: c.mileage_miles, unitCode: 'SMI' },
    image: imgs.slice(0, 4), offers: { '@type': 'Offer', price: c.price_gbp, priceCurrency: 'GBP', availability: 'https://schema.org/InStock', url,
      seller: { '@type': 'AutoDealer', name: 'Hedin BMW Ruxley', address: { '@type': 'PostalAddress', streetAddress: 'Maidstone Road', addressLocality: 'Sidcup', postalCode: 'DA14 5BG', addressCountry: 'GB' } } } };
  const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Dan Sells', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'Find my BMW', item: SITE + '/finder/' },
    { '@type': 'ListItem', position: 3, name } ] };

  const finBlock = q.ok ? (() => {
    const f = c.finance, rows = exampleRows(f).map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('');
    return `<section class="fin" id="finance" aria-labelledby="repH" data-valid-to="${esc(f.valid_to)}">
    <h2 id="repH">Representative example</h2>
    <p class="fin-lead">Finance on this car, as a BMW Select personal contract purchase (PCP). One worked example from the lender&rsquo;s own quote, shown together so you can judge it as a whole.</p>
    <table class="fin-t"><tbody>${rows}</tbody></table>
    <p class="fin-small">${esc(STATUS_LINE)} Quote valid until ${esc(ukDate(f.valid_to))}. It is an example for this car and not an offer; your own figures depend on your circumstances and the lender&rsquo;s decision.</p>
    <p class="fin-small">${esc(f.legal || '')}</p>
    <p class="fin-small fin-broker"><strong>${esc(BROKER_SHORT)}</strong> ${esc(BROKER)} ${esc(FIRM_ADDRESS)}.</p>
  </section>
  <section class="fin-off" id="financeOff" hidden><h2>Finance</h2><p>This finance quote has ended. <a href="${esc(waFin)}" rel="noopener">${esc(FALLBACK_TEXT)}</a></p><p class="fin-small"><strong>${esc(BROKER_SHORT)}</strong> ${esc(BROKER)}</p></section>`;
  })() : `<section class="fin-off" id="financeOff"><h2>Finance</h2><p><a href="${esc(waFin)}" rel="noopener">${esc(FALLBACK_TEXT)}</a> Finance is available on most cars here, subject to status.</p><p class="fin-small"><strong>${esc(BROKER_SHORT)}</strong> ${esc(BROKER)}</p></section>`;

  const small = (u) => u.replace(/-enlarged\.jpg$/, '-preview.jpg');   // 700px wide; the full-size file stays the fallback and the large-screen choice
  const gallery = imgs.length ? imgs.map((u, i) => `<img src="${esc(small(u))}" srcset="${esc(small(u))} 700w, ${esc(u)} 1920w" sizes="(max-width:760px) 88vw, 640px" onerror="this.onerror=null;this.removeAttribute('srcset');this.src='${esc(u)}'" alt="${esc(`${name}, ${c.colour}, photo ${i + 1} of ${imgs.length}`)}" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} width="700" height="393" decoding="async">`).join('\n      ')
    : `<p class="muted">Photos coming soon. Ask Dan for pictures.</p>`;
  const og = imgs[0] || `${SITE}/dan.jpg`;
  const description2 = desc && desc.text ? `<p>${esc(desc.text)}</p>` : `<p>This ${esc(name)} in ${esc(c.colour)} is at Hedin BMW Ruxley in Sidcup. Ask Dan for a personal quote, a viewing or a part-exchange valuation.</p>`;

  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://api.fontshare.com" crossorigin>
<link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=clash-display@500,600,700&f[]=satoshi@400,500,600,700,800,900&display=swap">
<link rel="stylesheet" href="/style.css?v=${assetVersion}">
<meta property="og:type" content="product"><meta property="og:site_name" content="DanSells"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(og)}"><meta property="og:url" content="${esc(url)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${esc(og)}">
<script type="application/ld+json">${jsonLd(ld)}</script>
<script type="application/ld+json">${jsonLd(crumbs)}</script>
${imgs[0] ? `<link rel="preload" as="image" href="${esc(small(imgs[0]))}" imagesrcset="${esc(small(imgs[0]))} 700w, ${esc(imgs[0])} 1920w" imagesizes="(max-width:760px) 88vw, 640px" fetchpriority="high">` : ''}
<style>
.car-wrap{max-width:980px;margin:0 auto;padding:72px 24px 0}
.crumb{font-size:.82rem;color:var(--muted);padding:22px 0 0}.crumb a{color:var(--muted);text-decoration:none}.crumb a:hover{text-decoration:underline}
.car-h1{font-family:var(--display);font-size:clamp(1.7rem,4.6vw,2.6rem);line-height:1.12;letter-spacing:-.02em;font-weight:700;margin:18px 0 6px;color:var(--text)}
.car-sub{color:var(--body);margin:0 0 18px}
.car-gal{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 0 24px;padding-bottom:6px}
.car-gal img{flex:0 0 88%;max-width:640px;height:auto;aspect-ratio:16/9;object-fit:contain;background:#111418;border-radius:10px;scroll-snap-align:start}
@media(min-width:760px){.car-gal img{flex-basis:640px}}
.car-price{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:baseline;margin:6px 0 16px}
.car-price b{font-size:2rem;color:var(--text)}.car-price span{color:var(--body)}
.car-cta{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 28px}
.car-cta a{display:inline-block;padding:13px 22px;border-radius:999px;font-weight:700;text-decoration:none;border:1px solid var(--line);color:var(--text)}
.car-cta a.pri{background:#1559cf;border-color:#1559cf;color:#fff}
.facts{width:100%;border-collapse:collapse;margin:8px 0 24px}.facts th,.facts td{text-align:left;padding:9px 6px;border-bottom:1px solid var(--line);font-weight:500}.facts th{color:var(--muted);width:38%}
.car-sec h2{font-family:var(--display);font-size:1.4rem;margin:34px 0 12px;color:var(--text)}.car-sec p{color:var(--body);line-height:1.7}
.eq{columns:2 260px;margin:0;padding-left:18px;color:var(--body)}.eq li{margin-bottom:6px}
.fin,.fin-off{border:1px solid var(--line);border-radius:14px;padding:20px;margin:28px 0;background:rgba(236,233,225,.03)}
.fin h2,.fin-off h2{font-family:var(--display);font-size:1.4rem;margin:0 0 8px;color:var(--text)}
.fin-t{width:100%;border-collapse:collapse;margin:10px 0}.fin-t th,.fin-t td{text-align:left;padding:9px 6px;border-bottom:1px solid var(--line);font-size:1rem;font-weight:600;color:var(--text)}.fin-t th{width:42%}
.fin-small{font-size:.8rem;line-height:1.55;color:var(--body);margin:10px 0 0}.fin-lead{color:var(--body);margin:0}
.muted{color:var(--muted)}.more{margin:30px 0 0}.more a{color:var(--blue)}
</style>
<link rel="stylesheet" href="/premium.css?v=${assetVersion}">
<link rel="stylesheet" href="/content-premium.css?v=${assetVersion}">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-XZL1RF6SV6"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-XZL1RF6SV6');</script>
<script src="/analytics.js" defer></script>
</head>
<body>
${stamp('header2', { base: '/' })}
${stamp('drawer2', { base: '/' })}
<main class="car-wrap">
  <nav class="crumb" aria-label="Breadcrumb"><a href="/">Dan Sells</a> &nbsp;&rsaquo;&nbsp; <a href="/finder/">Find my BMW</a> &nbsp;&rsaquo;&nbsp; ${esc(name)}</nav>
  <h1 class="car-h1">${esc(name)}</h1>
  <p class="car-sub">${esc([c.colour, `${num(c.mileage_miles)} miles`, c.gearbox, c.fuel].filter(Boolean).join(' \u00b7 '))}</p>
  <div class="car-gal" role="region" tabindex="0" aria-label="${esc(`Photos of the ${name}`)}">
      ${gallery}
  </div>
  <div class="car-price"><b>${esc(gbp(c.price_gbp, 0))}</b><span>cash price</span></div>
  <div class="car-cta">
    <a class="pri" href="${esc(waCar)}" target="_blank" rel="noopener">WhatsApp Dan about this car</a>
    <a href="${esc(waCall)}" target="_blank" rel="noopener">Book a call</a>
    <a href="tel:+442082958552">Call Dan on 020 8295 8552</a>
    <a href="${esc(finderUrl(c))}">Send an enquiry</a>
  </div>
  <p class="muted car-deal">From purchase to handover, you&rsquo;ll deal with Dan. Dan replies within 3 hours, Tuesday to Saturday, and within 24 hours otherwise.</p>
  <section class="car-sec"><h2>About this car</h2>${description2}</section>
  <section class="car-sec"><h2>Key facts</h2><table class="facts"><tbody>${facts.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></section>
  ${eq.length ? `<section class="car-sec"><h2>Standard equipment and options</h2><ul class="eq">${eq.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></section>` : ''}
  ${finBlock}
  <p class="more"><a href="${esc(finderSeries(c.series))}">More ${esc(c.series)} cars in the Finder &rarr;</a> &nbsp; <a href="/finder/">Search all cars</a></p>
</main>
${stamp('footer2', { base: '/', legalTail: BROKER + ' ' + FIRM_ADDRESS + '. Vehicle details are correct at the time of publication and subject to availability.' })}
<script>(function(){var s=document.getElementById('finance');if(!s)return;var v=new Date(s.getAttribute('data-valid-to'));if(!isNaN(v)&&v<new Date()){s.hidden=true;var o=document.getElementById('financeOff');if(o)o.hidden=false;}})();</script>
<script src="/disclaimer.js"></script>
<script src="/contact.js"></script>
</body>
</html>
`;
}

/* ---- a recently sold car: a small redirect to the Finder, kept out of search results ---- */
function soldPage(reg) {
  return `<!DOCTYPE html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow">
<meta http-equiv="refresh" content="0; url=/finder/"><link rel="canonical" href="${SITE}/finder/">
<title>This car has sold | Dan Sells</title>
<script>location.replace('/finder/');</script></head>
<body><p>This car has sold. <a href="/finder/">See similar cars in Dan Sells Finder</a>.</p></body></html>
`;
}

/* ---- build ---- */
const stock = readJson('lookup/std-stock.json').cars;
const details = readJson('automation/car-details.json');
const descs = readJson('automation/car-descriptions.json');
const sold = readJson('automation/sold-archive.json');
fs.rmSync(OUT, { recursive: true, force: true });
const write = (rel, body) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };

const live = [];
let withFinance = 0, fallback = 0; const reasons = {};
for (const c of Object.values(stock)) {
  if (!c.reg || !/^[A-Z0-9]{2,8}$/.test(c.reg)) { console.error('skipped, odd reg:', c.reg); continue; }
  const q = checkQuote(c.finance, NOW); if (q.ok) withFinance++; else { fallback++; reasons[q.reason] = (reasons[q.reason] || 0) + 1; }
  write(`cars/${c.reg}/index.html`, carPage(c, details[c.listing_id] || {}, descs[c.listing_id]));
  live.push(c.reg);
}
let stubs = 0;
for (const s of Object.values(sold)) { const r = s && s.ladder && s.ladder.reg; if (r && /^[A-Z0-9]{2,8}$/.test(r) && !stock[r]) { write(`cars/${r}/index.html`, soldPage(r)); stubs++; } }
write('cars-sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${live.map((r) => `  <url><loc>${SITE}/cars/${r}/</loc><changefreq>daily</changefreq></url>`).join('\n')}\n</urlset>\n`);
console.log(`car pages: ${live.length} in stock (${withFinance} with a finance example, ${fallback} "ask Dan"), ${stubs} sold redirects -> ${OUT}`);
if (fallback) console.log('  no finance example because:', JSON.stringify(reasons));
