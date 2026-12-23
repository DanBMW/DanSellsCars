#!/usr/bin/env node
/* Builds the local area pages (bmw-deals-<slug>.html) and the hub
   (bmw-deals-near-me.html) from scripts/areas-data.js, then run
   `node build.js` to stamp the shared chrome into them.

     node scripts/build-areas.js && node build.js

   Live figures come from area-deals.js in the browser, so the pages never
   carry a stale price. Add or edit an area in areas-data.js, rerun, and add
   any new page to sitemap.xml (this script prints the lines). */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const AREAS = require('./areas-data.js');
const EXISTING = AREAS.existing;
const SITE = 'https://dan-sells.co.uk/';
const WA_NUM = '447827138197';

const bySlug = Object.fromEntries(AREAS.map(a => [a.slug, a]));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const href = slug => bySlug[slug] ? `bmw-deals-${slug}.html` : EXISTING[slug].href;
const nameOf = slug => (bySlug[slug] || EXISTING[slug]).name;
const enc = s => encodeURIComponent(s).replace(/'/g, '%27');

const STYLE = `<style>
  :root{--ink:#0a0c0f;--ink-2:#11151a;--paper:#ece9e1;--body-c:#b9b5ab;
    --dim:#847f75;--hair:rgba(236,233,225,.14);--accent:#5b8ac9;--go:#2fbf71;--gold:#e3b341}
  .ar{background:var(--ink);color:var(--paper)}
  .ar-wrap{max-width:1080px;margin:0 auto;padding:0 20px 80px}
  .ar-hero{padding:120px 0 30px}
  .ar-kick{display:inline-block;font-size:.72rem;letter-spacing:.22em;text-transform:uppercase;color:var(--gold);
    border:1px solid rgba(227,179,65,.4);border-radius:999px;padding:7px 14px;margin-bottom:22px}
  .ar-hero h1{font-size:clamp(2.2rem,5.8vw,4.2rem);line-height:1.04;letter-spacing:-.02em;margin:0 0 20px;max-width:16ch}
  .ar-hero h1 em{font-style:normal;color:var(--gold)}
  .ar p{color:var(--body-c);font-size:1.05rem;line-height:1.65;max-width:66ch}
  .ar-cta{display:flex;gap:12px;flex-wrap:wrap;margin:24px 0 8px}
  .ar-cta a{display:inline-block;padding:14px 22px;border-radius:12px;font-weight:600;text-decoration:none}
  .ar-cta .go{background:var(--gold);color:#120d00}
  .ar-cta .ln{border:1px solid var(--hair);color:var(--paper)}
  .ar-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:30px 0 10px}
  .ar-stat{border:1px solid var(--hair);border-radius:16px;padding:16px 18px;background:var(--ink-2)}
  .ar-stat b{display:block;font-size:1.7rem;color:#fff}
  .ar-stat small{color:var(--dim);font-size:.82rem}
  .ar h2{font-size:clamp(1.5rem,3.4vw,2.2rem);line-height:1.15;margin:56px 0 14px;letter-spacing:-.01em}
  .ar h3{font-size:1.1rem;margin:0 0 6px;color:#fff}
  .ad-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:18px 0}
  .ad-card{position:relative;display:flex;flex-direction:column;gap:6px;border:1px solid var(--hair);border-radius:18px;
    padding:16px;background:var(--ink-2);color:var(--paper);text-decoration:none}
  .ad-card img{width:100%;aspect-ratio:16/10;object-fit:contain;background:radial-gradient(ellipse at 50% 70%,#2a313a,#0e1114 70%);border-radius:12px}
  .ad-off{position:absolute;top:24px;left:24px;background:var(--go);color:#04110a;font-weight:700;border-radius:999px;padding:5px 11px;font-size:.82rem}
  .ad-card b{font-size:1.05rem;color:#fff}
  .ad-m{font-size:1.35rem;font-weight:700;color:var(--gold)}
  .ad-card small{color:var(--dim);font-size:.78rem;line-height:1.5}
  .ad-fallback a,.ar a.tx{color:var(--gold)}
  .ar-three{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-top:14px}
  .ar-three div{border:1px solid var(--hair);border-radius:16px;padding:18px;background:var(--ink-2)}
  .ar-three p{font-size:.95rem;margin:0}
  .ar-links{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:14px}
  .ar-links a{display:block;border:1px solid var(--hair);border-radius:12px;padding:14px 16px;color:var(--paper);text-decoration:none}
  .ar-links a span{display:block;color:var(--dim);font-size:.85rem;margin-top:3px}
  .ar-faq details{border-bottom:1px solid var(--hair);padding:14px 0}
  .ar-faq summary{cursor:pointer;font-weight:600;color:#fff}
  .ar-faq p{margin:10px 0 0}
  .ar-near{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
  .ar-near a{border:1px solid var(--hair);border-radius:999px;padding:8px 14px;color:var(--paper);text-decoration:none;font-size:.92rem}
  .ar-addr{font-style:normal;color:var(--body-c);line-height:1.6}
  .ar-small{font-size:.8rem!important;color:var(--dim)!important}
  .ar-groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:22px;margin-top:10px}
  .ar-groups ul{list-style:none;padding:0;margin:8px 0 0}
  .ar-groups li{padding:7px 0;border-bottom:1px solid var(--hair)}
  .ar-groups li a{color:var(--paper);text-decoration:none}
  .ar-groups li span{color:var(--dim);font-size:.85rem;float:right}
</style>`;

function head({ url, title, desc, ogTitle, jsonld }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <link rel="canonical" href="${SITE}${url}"/>
  <title>${esc(title)}</title>
  <link rel="icon" type="image/svg+xml" href="favicon.svg"/><link rel="apple-touch-icon" href="apple-touch-icon.png"/>
  <meta name="description" content="${esc(desc)}"/>
  <meta property="og:type" content="website"/>
  <meta property="og:url" content="${SITE}${url}"/>
  <meta property="og:title" content="${esc(ogTitle)}"/>
  <meta property="og:description" content="${esc(desc)}"/>
  <meta property="og:image" content="${SITE}dan.jpg"/>
  <meta property="og:site_name" content="Dan Sells"/>
  <meta property="og:locale" content="en_GB"/>
  <meta name="twitter:card" content="summary_large_image"/>
  <meta name="twitter:title" content="${esc(ogTitle)}"/>
  <meta name="twitter:description" content="${esc(desc)}"/>
  <meta name="twitter:image" content="${SITE}dan.jpg"/>
  <link rel="preconnect" href="https://api.fontshare.com" crossorigin/>
  <link rel="stylesheet" href="premium.css"/>
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-XZL1RF6SV6"></script>
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-XZL1RF6SV6');</script>
  <script src="analytics.js" defer></script>
  <script type="application/ld+json">${JSON.stringify(jsonld)}</script>
${STYLE}
</head>`;
}

function chrome(waText, blurb) {
  const wa = enc(waText);
  return {
    top: `<!-- chrome:header2 {"wa":"${wa}"} -->\n<!-- /chrome:header2 -->\n\n<!-- chrome:drawer2 -->\n<!-- /chrome:drawer2 -->`,
    bottom: `<!-- chrome:footer2 {"wa":"${wa}","blurb1":"${blurb}"} -->\n<!-- /chrome:footer2 -->\n\n<!-- chrome:legal2 -->\n<!-- /chrome:legal2 -->`
  };
}

const DEALER = {
  '@type': 'AutoDealer', '@id': SITE + '#hedin-ruxley', name: 'Hedin Ruxley BMW',
  brand: { '@type': 'Brand', name: 'BMW' },
  address: { '@type': 'PostalAddress', streetAddress: 'Maidstone Road, Ruxley', addressLocality: 'Sidcup', addressRegion: 'Kent', postalCode: 'DA14 5BG', addressCountry: 'GB' }
};
const DAN = {
  '@type': 'Person', '@id': SITE + '#dan', name: 'Dan', jobTitle: 'BMW Sales Executive',
  telephone: '+' + WA_NUM, url: SITE, worksFor: { '@id': SITE + '#hedin-ruxley' },
  sameAs: ['https://www.instagram.com/dan_sells_bmw']
};

function areaPage(a) {
  const url = `bmw-deals-${a.slug}.html`;
  const title = `BMW Deals in ${a.name} | Lease, PCP and Used | Your Inside BMW Guy`;
  const desc = `BMW deals for ${a.name} (${a.pc}): brand new lease deals with big savings, PCP and approved used, straight from the retailer. I'm Dan, your inside BMW guy at Hedin Ruxley, ${a.miles} miles away.`;
  const waText = `Hi Dan, I'm in ${a.name} and looking for a BMW deal`;
  const faqs = [
    [`How far is Hedin Ruxley BMW from ${a.name}?`,
     `Hedin Ruxley BMW is on Maidstone Road in Ruxley, Sidcup (DA14 5BG), about ${a.miles} miles from ${a.name}, roughly ${a.mins} minutes by car outside rush hour. ${a.route}`],
    [`Can I get a BMW lease deal in ${a.name} without going through a broker?`,
     `Yes. Lease websites usually find the car at a BMW retailer and pass it on. I am the retailer, so you get BMW Financial Services' own Personal Contract Hire quote on a car that is actually in stock, and you deal with me directly. Today's best ones are on my lease deals page.`],
    [`Can I part exchange my car if I live in ${a.name}?`,
     `Yes. Send me your registration, mileage and a few photos and I will give you a realistic figure before you make the trip, so there are no surprises on the day.`],
    [`Do I have to come to Ruxley to sort it out?`,
     `Most of it can be done before you visit: figures, videos of the exact car, your part exchange and the finance application. You come in for the test drive and to collect, and I make sure everything is ready when you arrive.`],
    [`What is it like visiting Hedin Ruxley BMW?`,
     `It is a brand new showroom with fantastic coffee and plenty of parking. There are designated screens where you can see your new car in 3D, and great test drive routes from the door covering A roads and B roads, so you get a proper feel for the car.`],
    [`What does "your inside BMW guy" actually mean?`,
     `It means one person who sees the stock, the offers and the lender's figures every day, and who will tell you straight which deal is genuinely good. One person from first message to handover: you message me and I sort it.`],
    [`Do people really travel to see you?`,
     `Yes. Customers come from all over the UK to buy their BMW from me, because they know exactly who they are dealing with and they get the real figures up front. From ${a.name} it is only around ${a.mins} minutes.`]
  ];
  const jsonld = { '@context': 'https://schema.org', '@graph': [
    DEALER, Object.assign({}, DAN, { areaServed: { '@type': 'Place', name: `${a.name}, ${a.area}` } }),
    { '@type': 'WebPage', '@id': SITE + url, url: SITE + url, name: title, description: desc,
      about: { '@id': SITE + '#dan' }, inLanguage: 'en-GB' },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE },
      { '@type': 'ListItem', position: 2, name: 'BMW deals near you', item: SITE + 'bmw-deals-near-me.html' },
      { '@type': 'ListItem', position: 3, name: `BMW deals in ${a.name}`, item: SITE + url } ] },
    { '@type': 'FAQPage', mainEntity: faqs.map(([q, ans]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: ans } })) }
  ] };
  const ch = chrome(waText, `New and approved used BMW deals for ${a.name} with Dan at Hedin Ruxley.`);
  const near = a.near.map(s => `<a href="${href(s)}">BMW deals in ${esc(nameOf(s))}</a>`).join('');
  return `${head({ url, title, desc, ogTitle: `BMW deals in ${a.name}, from your inside BMW guy`, jsonld })}
<body class="ar">
${ch.top}
<main class="ar-wrap">
  <section class="ar-hero">
    <span class="ar-kick">BMW deals near ${esc(a.name)} &middot; ${esc(a.pc)}</span>
    <h1>BMW deals in ${esc(a.name)}, from your <em>inside BMW guy.</em></h1>
    <p>I&rsquo;m Dan, a BMW Sales Executive at Hedin Ruxley, about ${a.miles} miles from ${esc(a.name)}. I bring a unique, professional and experienced feel to buying your car, with great hands on family, business and professional experience, and I see the stock, the offers and the lender&rsquo;s figures every single day.</p>
    <p>People travel from all over the UK to buy their BMW from me. ${esc(a.local)}</p>
    <div class="ar-cta">
      <a class="go" href="https://wa.me/${WA_NUM}?text=${enc(waText)}" target="_blank" rel="noopener" data-ar="whatsapp">Message me on WhatsApp</a>
      <a class="ln" href="lease-deals.html">See today&rsquo;s lease deals</a>
    </div>
    <div class="ar-stats">
      <div class="ar-stat"><b>${a.miles} miles</b><small>from ${esc(a.name)} to Hedin Ruxley</small></div>
      <div class="ar-stat"><b>~${a.mins} min</b><small>by car, outside rush hour</small></div>
      <div class="ar-stat"><b id="adNew">&ndash;</b><small>brand new BMWs in stock today</small></div>
      <div class="ar-stat"><b id="adLease">&ndash;</b><small>lease deals with big savings</small></div>
    </div>
  </section>

  <h2>Today&rsquo;s biggest lease savings for ${esc(a.name)} drivers</h2>
  <p>Brand new BMWs in stock at Hedin Ruxley, on BMW Financial Services&rsquo; own Personal Contract Hire rates. These update every morning.</p>
  <div class="ad-grid" id="adDeals" data-town="${esc(a.slug)}"><p class="ad-fallback">Loading today&rsquo;s deals&hellip;</p></div>
  <p class="ar-small">Figures include VAT. Personal Contract Hire through BMW Financial Services; you will not own the car, and excess mileage and condition charges may apply. Subject to status and availability, UK residents 18 or over. Hedin Automotive is a credit broker, not a lender. See the <a class="tx" href="lease-deals.html">lease deals page</a> for full figures and terms.</p>

  <h2>Why ${esc(a.name)} drivers come to me</h2>
  <div class="ar-three">
    <div><h3>A brand new showroom</h3><p>Our showroom is brand new, designed from the ground up, with fantastic coffee waiting for you and plenty of parking right outside.</p></div>
    <div><h3>See your new car in 3D</h3><p>Designated screens let you see your new BMW in 3D, in your colour and your spec, before you commit to anything.</p></div>
    <div><h3>Test drives that tell you something</h3><p>Great test drive routes covering A roads and B roads, so you feel how the car rides, handles and cruises before you decide.</p></div>
    <div><h3>A unique, professional feel</h3><p>I bring a unique, professional and experienced feel to your car buying journey, with great hands on family, business and professional experience behind me.</p></div>
    <div><h3>Straight from the source</h3><p>No middle man adding a margin. The car, the price and the finance all come from the retailer that actually has it.</p></div>
    <div><h3>Worth the trip</h3><p>Customers travel from right across the UK to buy from me. From ${esc(a.name)} it&rsquo;s about ${a.mins} minutes, and I&rsquo;ll have everything ready before you arrive.</p></div>
  </div>

  <h2>Getting to Ruxley from ${esc(a.name)}</h2>
  <p>${esc(a.route)}</p>
  <address class="ar-addr">Hedin Ruxley BMW, Maidstone Road, Ruxley, Sidcup DA14 5BG</address>

  <h2>What ${esc(a.name)} drivers ask me for</h2>
  <p>${esc(a.fit)}</p>

  <h2>Every way in</h2>
  <div class="ar-links">
    <a href="lease-deals.html">Brand new lease deals<span>Biggest savings, real BMW FS quotes</span></a>
    <a href="new-cars.html">Brand new BMW stock<span>Every new car we have, with live figures</span></a>
    <a href="stock.html">Approved used BMW<span>Warrantied, checked and ready to go</span></a>
    <a href="todays-offers.html">Today&rsquo;s offers<span>The best value on the forecourt today</span></a>
    <a href="appraisal.html">Value my car<span>A realistic part exchange figure first</span></a>
    <a href="bmw-pcp-explained.html">PCP explained<span>How BMW finance actually works</span></a>
  </div>

  <h2>Questions from ${esc(a.name)}</h2>
  <div class="ar-faq">
${faqs.map(([q, ans]) => `    <details><summary>${esc(q)}</summary><p>${esc(ans)}</p></details>`).join('\n')}
  </div>

  <h2>BMW deals in nearby areas</h2>
  <div class="ar-near">${near}<a href="bmw-deals-near-me.html">Every area I cover</a></div>
</main>
${ch.bottom}
<script src="area-deals.js" defer></script>
</body>
</html>
`;
}

function hubPage() {
  const url = 'bmw-deals-near-me.html';
  const title = 'BMW Deals Near Me | South East London and Kent | Your Inside BMW Guy';
  const desc = 'BMW deals near you across south east London and Kent: brand new lease deals with big savings, PCP and approved used, straight from Hedin Ruxley. Find your area and message Dan, your inside BMW guy.';
  const groups = {};
  for (const a of AREAS) (groups[a.area] = groups[a.area] || []).push(a);
  const extra = { 'Bexley borough': ['sidcup'], 'Sevenoaks district': ['sevenoaks'] };
  const order = Object.keys(groups);
  const jsonld = { '@context': 'https://schema.org', '@graph': [
    DEALER, Object.assign({}, DAN, { areaServed: AREAS.map(a => a.name).concat(['Sidcup', 'Sevenoaks']) }),
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE },
      { '@type': 'ListItem', position: 2, name: 'BMW deals near you', item: SITE + url } ] }
  ] };
  const waText = "Hi Dan, I'm looking for a BMW deal near me";
  const ch = chrome(waText, 'BMW deals across south east London and Kent with Dan at Hedin Ruxley.');
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  return `${head({ url, title, desc, ogTitle: 'BMW deals near you, from your inside BMW guy', jsonld })}
<body class="ar">
${ch.top}
<main class="ar-wrap">
  <section class="ar-hero">
    <span class="ar-kick">South east London &middot; Kent</span>
    <h1>BMW deals near you, from your <em>inside BMW guy.</em></h1>
    <p>I&rsquo;m Dan, a BMW Sales Executive at Hedin Ruxley on Maidstone Road. People travel from all over the UK to buy their BMW from me, and I look after plenty of drivers right here across south east London and Kent. Every one of them gets a brand new showroom, fantastic coffee, plenty of parking, and a unique, professional and experienced feel from first message to handover.</p>
    <p>Find your area below for directions, what people near you are driving, and today&rsquo;s biggest lease savings.</p>
    <div class="ar-cta">
      <a class="go" href="https://wa.me/${WA_NUM}?text=${enc(waText)}" target="_blank" rel="noopener" data-ar="whatsapp">Message me on WhatsApp</a>
      <a class="ln" href="lease-deals.html">See today&rsquo;s lease deals</a>
    </div>
  </section>
  <h2>Today&rsquo;s biggest lease savings</h2>
  <div class="ad-grid" id="adDeals" data-town="near-me"><p class="ad-fallback">Loading today&rsquo;s deals&hellip;</p></div>
  <p class="ar-small">Figures include VAT. Personal Contract Hire through BMW Financial Services, subject to status. Hedin Automotive is a credit broker, not a lender. Full figures and terms on the <a class="tx" href="lease-deals.html">lease deals page</a>.</p>
  <h2>Why people come to Ruxley</h2>
  <div class="ar-three">
    <div><h3>A brand new showroom</h3><p>Our showroom is brand new, designed from the ground up, with fantastic coffee waiting for you and plenty of parking right outside.</p></div>
    <div><h3>See your new car in 3D</h3><p>Designated screens let you see your new BMW in 3D, in your colour and your spec, before you commit to anything.</p></div>
    <div><h3>Test drives that tell you something</h3><p>Great test drive routes covering A roads and B roads, so you feel how the car rides, handles and cruises before you decide.</p></div>
    <div><h3>A unique, professional feel</h3><p>I bring a unique, professional and experienced feel to your car buying journey, with great hands on family, business and professional experience behind me.</p></div>
    <div><h3>Straight from the source</h3><p>No middle man adding a margin. The car, the price and the finance all come from the retailer that actually has it.</p></div>
    <div><h3>Worth the trip</h3><p>Customers travel from right across the UK to buy from me. Wherever you are, I&rsquo;ll have everything ready before you arrive.</p></div>
  </div>

  <h2>Find your area</h2>
  <div class="ar-groups">
${order.map(g => `    <div><h3>${esc(cap(g))}</h3><ul>
${groups[g].map(a => ({ name: a.name, href: href(a.slug), miles: a.miles })).concat((extra[g] || []).map(s => ({ name: EXISTING[s].name, href: EXISTING[s].href, miles: s === 'sidcup' ? 1 : 12 }))).sort((x, y) => x.miles - y.miles).map(x => `      <li><a href="${x.href}">BMW deals in ${esc(x.name)}</a><span>${x.miles} mi</span></li>`).join('\n')}
    </ul></div>`).join('\n')}
  </div>
  <p class="ar-small">Distances are by road from Hedin Ruxley, roughly. Not on the list? <a class="tx" href="https://wa.me/${WA_NUM}?text=${enc(waText)}" target="_blank" rel="noopener">Message me</a>, I&rsquo;m happy to help wherever you are.</p>
</main>
${ch.bottom}
<script src="area-deals.js" defer></script>
</body>
</html>
`;
}

const written = [];
for (const a of AREAS) {
  const f = `bmw-deals-${a.slug}.html`;
  fs.writeFileSync(path.join(ROOT, f), areaPage(a));
  written.push(f);
}
fs.writeFileSync(path.join(ROOT, 'bmw-deals-near-me.html'), hubPage());
written.push('bmw-deals-near-me.html');
console.log(written.length + ' pages written');
const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
const missing = written.filter(f => !sm.includes(SITE + f));
if (missing.length) console.log('Not in sitemap.xml yet:\n' + missing.map(f => `  <url><loc>${SITE}${f}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>`).join('\n'));
