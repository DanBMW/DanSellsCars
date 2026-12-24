#!/usr/bin/env node
/* Builds one lease deals page per BMW model (bmw-<model>-lease-deals.html)
   with today's qualifying deals written into the page, so search engines see
   real content, plus the "Lease deals by model" links on lease-deals.html.
   Run after the morning quotes, then stamp the chrome:

     node scripts/build-lease-models.js && node build.js

   Same checks as lease-deals.html: fresh quote file, not on hold, price
   matches the quote, at least 10% off the recommended OTR, BMW FS quotes at
   all three initial rentals. Savings are shown in pounds only, never as a
   percentage. A model with nothing qualifying keeps its page, with links on
   to the stock, so the URL never disappears. */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const { head, chrome, esc, enc, DEALER, DAN, SITE, WA_NUM } = require('./build-areas.js');

const UPS = [3000, 1500, 500];
const MIN_OFF = 0.10;
const MAX_CARDS = 12;

const MODELS = [
  { slug: '1-series', name: 'BMW 1 Series', match: c => c.series === '1 Series',
    about: 'The BMW 1 Series is the most compact car in the range, combining a premium interior and the latest BMW technology with low running costs. It is a popular first BMW and an excellent everyday car for town and motorway driving alike.' },
  { slug: '2-series', name: 'BMW 2 Series', match: c => c.series === '2 Series',
    about: 'The BMW 2 Series covers the sporting Coup\u00e9 and the elegant Gran Coup\u00e9, both offering engaging handling in a compact, stylish package. It suits drivers who want a car that feels special every day.' },
  { slug: '3-series', name: 'BMW 3 Series', match: c => c.series === '3 Series',
    about: 'The BMW 3 Series is the benchmark executive car, available as a Saloon or a practical Touring, with petrol, diesel and plug in hybrid options. It balances comfort, efficiency and a genuinely rewarding drive.' },
  { slug: 'i3', name: 'BMW i3', match: c => /^BMW i3\b/.test(c.range || ''),
    about: 'The new BMW i3 is a fully electric saloon from BMW\u2019s latest generation of electric cars, bringing a long range, rapid charging and the newest BMW technology to an executive saloon.' },
  { slug: '4-series', name: 'BMW 4 Series', match: c => c.series === '4 Series',
    about: 'The BMW 4 Series offers striking design across the Gran Coup\u00e9, Coup\u00e9 and Convertible, with the Gran Coup\u00e9 adding the everyday practicality of five doors and a large tailgate.' },
  { slug: '5-series', name: 'BMW 5 Series', match: c => c.series === '5 Series',
    about: 'The BMW 5 Series is a refined business saloon and Touring, offering outstanding comfort for long journeys, advanced driver assistance and efficient plug in hybrid options alongside the M5.' },
  { slug: 'x1', name: 'BMW X1', match: c => c.series === 'X1',
    about: 'The BMW X1 is a compact SUV with a raised driving position, a versatile interior and a large boot. With petrol, diesel and plug in hybrid options, it is one of the most popular family cars in the range.' },
  { slug: 'x2', name: 'BMW X2', match: c => c.series === 'X2',
    about: 'The BMW X2 brings coup\u00e9 styling to a compact SUV, pairing a distinctive look with the practicality and raised driving position many drivers want.' },
  { slug: 'x3', name: 'BMW X3', match: c => c.series === 'X3',
    about: 'The BMW X3 is a premium mid size SUV with xDrive all wheel drive, a spacious cabin and a strong choice of diesel, petrol and plug in hybrid engines, through to the X3 M50.' },
  { slug: 'ix3', name: 'BMW iX3', match: c => c.series === 'iX3',
    about: 'The new BMW iX3 is a fully electric SUV from BMW\u2019s latest generation, offering a long range, fast charging and a spacious, modern interior.' },
  { slug: 'x6', name: 'BMW X6', match: c => c.series === 'X6',
    about: 'The BMW X6 combines the presence of a large SUV with a sweeping coup\u00e9 roofline, powerful six cylinder engines and a luxurious, high specification interior.' },
  { slug: 'x7', name: 'BMW X7', match: c => c.series === 'X7',
    about: 'The BMW X7 is BMW\u2019s flagship SUV, with seven seats, exceptional comfort and refinement, and the space and towing ability large families need.' },
  { slug: 'i7', name: 'BMW i7', match: c => c.series === 'i7',
    about: 'The BMW i7 is the fully electric version of the 7 Series, BMW\u2019s flagship luxury saloon, offering a near silent ride, a long range and a rear cabin designed for comfort.' },
  { slug: 'm', name: 'BMW M', title: 'BMW M and M Performance', match: c => /\bM\d/.test(c.range || ''),
    about: 'BMW M and M Performance cars bring motorsport engineering to the road, from the M135 and M240i through to the M3, M4, M5 and the M Performance SUVs. Our test drive routes cover both A roads and B roads, so you can experience exactly what they offer.' }
];

const gbp = (n, dp) => '\u00a3' + Number(n).toLocaleString('en-GB', { minimumFractionDigits: dp ? 2 : 0, maximumFractionDigits: dp ? 2 : 0 });
const ent = s => esc(s).replace(/\u00a3/g, '&pound;');

function load() {
  const lite = JSON.parse(fs.readFileSync(path.join(ROOT, 'lookup/new-stock-lite.json'), 'utf8'));
  const pch = JSON.parse(fs.readFileSync(path.join(ROOT, 'lookup/new-stock-pch.json'), 'utf8'));
  const cars = Array.isArray(lite) ? lite : (lite.cars || lite.items || []);
  const now = Date.parse(pch.generated_at) || Date.now();
  const fresh = Date.now() - Date.parse(pch.generated_at) < 3 * 864e5;
  const deals = [];
  for (const c of cars) {
    const q = fresh && pch.deals && pch.deals[c.order_number];
    if (!q || String(c.on_hold) === 'True' || c.on_hold === true) continue;
    if (!(Date.parse(q.valid_to) > now) || !(q.recommended_otr > 0) || !q.options) continue;
    if (!UPS.every(u => q.options[u] && q.options[u].monthly > 0)) continue;
    const price = q.otr - (q.retailer_contribution || 0) - (q.manufacturer_contribution || 0);
    if (Math.abs(price - Number(c.price_gbp)) > 1.5) continue;
    const saving = q.recommended_otr - price;
    if (saving / q.recommended_otr < MIN_OFF) continue;
    deals.push({ c, q, saving });
  }
  deals.sort((a, b) => b.saving - a.saving);
  return { cars, deals, when: pch.generated_at };
}

function card(d) {
  const { c, q } = d;
  return `    <a class="ad-card" href="lease-deals.html">
      ${c.image ? `<img loading="lazy" alt="${esc((c.colour || '') + ' ' + c.range)}" src="${esc(c.image)}"/>` : ''}
      <span class="ad-off">${ent(gbp(Math.round(d.saving)))} off</span>
      <b>${esc(c.range)}</b>
      <span class="ad-m">${ent(gbp(q.options[3000].monthly, 1))} a month inc. VAT</span>
      <small>${esc(c.colour || '')}${c.fuel ? ', ' + esc(c.fuel) : ''}. &pound;3,000 initial rental, then ${q.term_months - 1} monthly rentals, ${Number(q.annual_mileage).toLocaleString('en-GB')} miles a year.</small>
      <small>With &pound;1,500 initial rental: ${ent(gbp(q.options[1500].monthly, 1))} a month. With &pound;500: ${ent(gbp(q.options[500].monthly, 1))} a month.</small>
    </a>`;
}

const ukDate = iso => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });

function page(m, data) {
  const title = m.title || m.name;
  const url = `bmw-${m.slug}-lease-deals.html`;
  const mine = data.deals.filter(d => m.match(d.c));
  const inStock = data.cars.filter(c => m.match(c)).length;
  const low = mine.length ? Math.min(...mine.map(d => d.q.options[3000].monthly)) : 0;
  const big = mine.length ? mine[0].saving : 0;
  const pageTitle = `${title} Lease Deals | Direct from the BMW Retailer | Dan Sells`;
  const desc = mine.length
    ? `${mine.length} ${title} lease deal${mine.length === 1 ? '' : 's'} today, from ${gbp(low, 1)} a month inc. VAT. Brand new, in stock at Hedin Ruxley, on BMW Financial Services Personal Contract Hire. Updated every morning.`
    : `${title} lease deals direct from Hedin Ruxley BMW, on BMW Financial Services Personal Contract Hire. Brand new cars in stock, updated every morning.`;
  const waText = `Hi Dan, I'm interested in a ${title} lease deal`;
  const faqs = [
    [`Can I lease a ${title} directly from a BMW retailer?`,
     `Yes. I am a BMW Sales Executive at Hedin Ruxley, so you lease a brand new ${title} that is in stock with us, on BMW Financial Services' own Personal Contract Hire, and you deal with me directly throughout.`],
    [`What initial rental options are there?`,
     `Each deal shows the monthly rental with a \u00a33,000, \u00a31,500 or \u00a3500 initial rental, all quoted by BMW Financial Services for that exact car. Other terms and mileages are available on request.`],
    [`How often are these ${title} lease deals updated?`,
     `Every morning. Only brand new cars that are in stock and carry a substantial saving make this page, and a car drops off as soon as it is sold.`],
    [`Can I see the ${title} before I lease it?`,
     `Yes. There are plenty of new and used cars in stock and on site to view at our brand new showroom in Ruxley, with designated screens to see your car in 3D and test drive routes covering A roads and B roads.`],
    [`Where is Hedin Ruxley BMW?`,
     `Maidstone Road, Ruxley, Sidcup, Kent DA14 5BG, just off the A20 near junction 3 of the M25. Customers travel from all over the UK to buy their BMW from me.`]
  ];
  const jsonld = { '@context': 'https://schema.org', '@graph': [
    DEALER, DAN,
    { '@type': 'WebPage', '@id': SITE + url, url: SITE + url, name: pageTitle, description: desc,
      dateModified: data.when, about: { '@id': SITE + '#dan' }, inLanguage: 'en-GB' },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE },
      { '@type': 'ListItem', position: 2, name: 'Lease deals', item: SITE + 'lease-deals.html' },
      { '@type': 'ListItem', position: 3, name: `${title} lease deals`, item: SITE + url } ] },
    { '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }
  ] };
  const ch = chrome(waText, `Brand new ${title} lease deals with Dan at Hedin Ruxley.`);
  const others = MODELS.filter(o => o !== m).map(o => `<a href="bmw-${o.slug}-lease-deals.html">${esc(o.title || o.name)} lease deals</a>`).join('');
  const cards = mine.slice(0, MAX_CARDS).map(card).join('\n');
  return `${head({ url, title: pageTitle, desc, ogTitle: `${title} lease deals, direct from the BMW retailer`, jsonld })}
<body class="ar">
${ch.top}
<main class="ar-wrap">
  <section class="ar-hero">
    <span class="ar-kick">${esc(title)} &middot; Personal Contract Hire</span>
    <h1>${esc(title)} lease deals, <em>direct from the retailer.</em></h1>
    <p>Brand new ${esc(title)} lease deals on cars that are in stock with us at Hedin Ruxley today, on BMW Financial Services&rsquo; own Personal Contract Hire. Only cars with a substantial saving make this page, and it is updated every morning.</p>
    <p>I&rsquo;m Dan, a BMW Sales Executive at Hedin Ruxley. I bring a unique, professional and experienced approach to buying your car, and people travel from all over the UK to buy their BMW from me.</p>
    <div class="ar-cta">
      <a class="go" href="https://wa.me/${WA_NUM}?text=${enc(waText)}" target="_blank" rel="noopener" data-ar="whatsapp">Message me on WhatsApp</a>
      <a class="ln" href="lease-deals.html">See every lease deal</a>
    </div>
    <div class="ar-stats">
      <div class="ar-stat"><b>${mine.length}</b><small>${esc(title)} lease deal${mine.length === 1 ? '' : 's'} today</small></div>
      <div class="ar-stat"><b>${low ? ent(gbp(low, 1)) : '&ndash;'}</b><small>a month, lowest, with &pound;3,000 initial rental</small></div>
      <div class="ar-stat"><b>${big ? ent(gbp(Math.round(big))) : '&ndash;'}</b><small>biggest saving today</small></div>
      <div class="ar-stat"><b>${inStock}</b><small>brand new ${esc(title)} in stock</small></div>
    </div>
  </section>

  <h2>Today&rsquo;s ${esc(title)} lease deals</h2>
  <p class="ar-small">Updated ${esc(ukDate(data.when))}.</p>
${mine.length ? `  <div class="ad-grid">
${cards}
  </div>
${mine.length > MAX_CARDS ? `  <p><a class="tx" href="lease-deals.html">See all ${mine.length} ${esc(title)} lease deals</a></p>\n` : ''}  <p class="ar-small">Figures include VAT. Personal Contract Hire through BMW Financial Services; you will not own the car, and excess mileage and condition charges may apply. Subject to status and availability, UK residents 18 or over. Hedin Automotive is a credit broker, not a lender. Full figures and terms on the <a class="tx" href="lease-deals.html">lease deals page</a>.</p>`
  : `  <div class="ar-ask">
    <h3>Ask me what&rsquo;s on offer on the ${esc(title)}</h3>
    <p>There are no ${esc(title)} lease deals listed today, but offers change regularly and not every opportunity appears online. Contact me and I will let you know what I have available on the ${esc(title)}.</p>
    <div class="ar-cta">
      <a class="go" href="https://wa.me/${WA_NUM}?text=${enc(`Hi Dan, what do you have on offer on the ${title}?`)}" target="_blank" rel="noopener" data-ar="ask_offer">Ask Dan on WhatsApp</a>
      <a class="ln" href="#contact">Contact Dan</a>
      <a class="ln" href="new-cars.html">See brand new stock</a>
    </div>
  </div>`}

  <h2>About the ${esc(title)}</h2>
  <p>${esc(m.about)}</p>

  <h2>Why lease with me</h2>
  <div class="ar-three">
    <div><h3>A brand new showroom</h3><p>A brand new showroom design, fantastic coffee and plenty of parking, for a comfortable and relaxed visit.</p></div>
    <div><h3>See your new car in 3D</h3><p>Designated screens let you see your new BMW in 3D, in your chosen colour and specification.</p></div>
    <div><h3>Plenty to view on site</h3><p>Plenty of new and used cars in stock and on site to view, so you can see the car in person before you decide.</p></div>
    <div><h3>Proper test drive routes</h3><p>Our test drive routes cover both A roads and B roads, so you can experience how the car rides, handles and cruises.</p></div>
    <div><h3>Experienced and professional</h3><p>A unique, professional and experienced approach, built on hands on family, business and professional experience. I never fall out with a customer over finances.</p></div>
    <div><h3>Worth the trip</h3><p>Customers travel from all over the UK to buy their BMW from me, and your car will be ready when you arrive.</p></div>
  </div>

  <h2>${esc(title)} lease questions</h2>
  <div class="ar-faq">
${faqs.map(([q, a]) => `    <details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
  </div>

  <h2>Lease deals on other models</h2>
  <div class="ar-near">${others}<a href="lease-deals.html">Every lease deal</a><a href="bmw-deals-near-me.html">BMW deals near you</a></div>
</main>
${ch.bottom}
</body>
</html>
`;
}

const data = load();
const written = [];
for (const m of MODELS) {
  const f = `bmw-${m.slug}-lease-deals.html`;
  fs.writeFileSync(path.join(ROOT, f), page(m, data));
  written.push(f);
}

// Model links on the main lease page, between markers.
const lp = path.join(ROOT, 'lease-deals.html');
let ls = fs.readFileSync(lp, 'utf8');
const block = `<!-- models:links -->
  <div class="ld-bymodel" style="margin:48px 0 28px;clear:both"><h2 style="font-size:clamp(1.4rem,3vw,1.9rem);margin:0 0 12px">Lease deals by model</h2><p style="line-height:2">${MODELS.map(m => `<a href="bmw-${m.slug}-lease-deals.html">${esc(m.title || m.name)}</a>`).join(' &middot; ')}</p></div>
  <!-- /models:links -->`;
if (/<!-- models:links -->[\s\S]*?<!-- \/models:links -->/.test(ls)) ls = ls.replace(/<!-- models:links -->[\s\S]*?<!-- \/models:links -->/, block);
else ls = ls.replace('  <p class="ld-note" id="ldNote"></p>', '  ' + block + '\n  <p class="ld-note" id="ldNote"></p>');
fs.writeFileSync(lp, ls);

console.log(written.length + ' model pages written, ' + data.deals.length + ' qualifying deals');
for (const m of MODELS) console.log('  ' + (m.title || m.name) + ': ' + data.deals.filter(d => m.match(d.c)).length);
const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
const missing = written.filter(f => !sm.includes(SITE + f));
if (missing.length) console.log('Not in sitemap.xml yet:\n' + missing.map(f => `  <url><loc>${SITE}${f}</loc><changefreq>daily</changefreq><priority>0.8</priority></url>`).join('\n'));
