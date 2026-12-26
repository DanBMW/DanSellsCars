#!/usr/bin/env node
// prework/smoke-test.mjs
// Usage: node prework/smoke-test.mjs [base-url]
// Default base URL: https://dansellscars.co.uk
// Exit 0 = all critical checks pass. Exit 1 = at least one failure.

const BASE = process.argv[2]?.replace(/\/$/, '') || 'https://dansellscars.co.uk';
const start = Date.now();
let failures = 0;
let warnings = 0;

function ok(label)   { console.log(`  ✓ ${label}`); }
function fail(label) { console.error(`  ✗ ${label}`); failures++; }
function warn(label) { console.warn( `  ~ ${label}`); warnings++; }

async function get(path, opts = {}) {
  const url = path.startsWith('http') ? path : `${BASE}${path}`;
  try {
    const r = await fetch(url, {
      redirect: opts.noFollow ? 'manual' : 'follow',
      signal: AbortSignal.timeout(10_000),
    });
    return r;
  } catch (e) {
    return { error: e.message, status: 0, headers: new Headers() };
  }
}

async function checkStatus(path, expected, label, critical = true) {
  const r = await get(path);
  if (r.error) {
    critical ? fail(`${label} — network error: ${r.error}`) : warn(`${label} — network error: ${r.error}`);
    return null;
  }
  if (r.status === expected) {
    ok(`${label} (${r.status})`);
  } else {
    critical ? fail(`${label} — expected ${expected}, got ${r.status}`) : warn(`${label} — expected ${expected}, got ${r.status}`);
  }
  return r;
}

async function checkBodyContains(path, needle, label, critical = true) {
  const r = await get(path);
  if (!r || r.error) {
    critical ? fail(`${label} — fetch error`) : warn(`${label} — fetch error`);
    return;
  }
  const body = await r.text().catch(() => '');
  if (body.includes(needle)) {
    ok(label);
  } else {
    critical ? fail(`${label} — "${needle}" not found in body`) : warn(`${label} — "${needle}" not found in body`);
  }
}

async function checkJson(path, label, critical = true) {
  const r = await get(path);
  if (!r || r.error || r.status !== 200) {
    critical ? fail(`${label} — HTTP ${r?.status ?? 'error'}`) : warn(`${label} — HTTP ${r?.status ?? 'error'}`);
    return null;
  }
  try {
    const j = await r.json();
    ok(label);
    return j;
  } catch (e) {
    critical ? fail(`${label} — invalid JSON: ${e.message}`) : warn(`${label} — invalid JSON: ${e.message}`);
    return null;
  }
}

console.log(`\n── Smoke test: ${BASE} ──\n`);

// §1 HTTP + redirects
console.log('1. HTTP + redirects');
await checkStatus('/', 200, '1.1 Homepage 200');
await checkStatus('/stock.html', 200, '1.4 stock.html 200');
await checkStatus('/cars/AV72YEK/', 200, '1.5 Car page 200 (may 302 if sold — check manually)');
await checkStatus('/find-my-bmw.html', 200, '1.6 Find My BMW 200');
await checkStatus('/sitemap.xml', 200, '1.8 sitemap.xml 200');
await checkStatus('/robots.txt', 200, '1.9 robots.txt 200');

// §2 Static assets
console.log('\n2. Static assets');
await checkStatus('/premium.css', 200, '2.1 premium.css 200');
await checkStatus('/stock-core.js', 200, '2.2 stock-core.js 200');
await checkStatus('/dan.jpg', 200, '2.3 dan.jpg 200');
await checkStatus('/vid-dan.mp4', 200, '2.4 vid-dan.mp4 200 (known fail pre-migration)', false);
await checkStatus('/lookup/stock.json', 200, '2.5 lookup/stock.json 200');

// §3 JSON data
console.log('\n3. Data files (JSON)');
const stock = await checkJson('/lookup/stock.json', '3.1 stock.json valid JSON');
if (stock) {
  const count = typeof stock === 'object' ? Object.keys(stock).length : 0;
  count >= 1 ? ok(`3.5 Stock has ${count} cars`) : fail(`3.5 Stock is empty (${count} cars)`);
}
await checkJson('/lookup/std-stock.json', '3.2 std-stock.json valid JSON');
await checkJson('/automation/car-details.json', '3.3 car-details.json valid JSON');
await checkJson('/automation/car-descriptions.json', '3.4 car-descriptions.json valid JSON', false);

// §4 Content spot checks
console.log('\n4. Page content');
await checkBodyContains('/', '<h1', '4.1 index.html has <h1>');
await checkBodyContains('/stock.html', '<main', '4.2 stock.html has <main>');
await checkBodyContains('/stock.html', 'stock-core.js', '4.3 stock.html includes stock-core.js');
await checkBodyContains('/cars/AV72YEK/', 'AV72YEK', '4.4 Car page contains reg AV72YEK');
await checkBodyContains('/stock.html', 'representative APR', '4.8 Finance rep example on stock.html (FCA)');
await checkBodyContains('/', '<meta name="description"', '4.6 Homepage meta description', false);
await checkBodyContains('/cars/AV72YEK/', '"@type": "Car"', '4.7 Car page Schema.org Vehicle JSON-LD', false);

// §5 Supabase reachable
console.log('\n5. Backend');
const sb = await get('https://dexqyqrbelmdjdhxaboq.supabase.co/rest/v1/');
if (sb && !sb.error && (sb.status === 200 || sb.status === 401)) {
  ok(`5.1 Supabase project reachable (${sb.status})`);
} else {
  fail(`5.1 Supabase project unreachable — status ${sb?.status ?? sb?.error}`);
}

// §6 SEO
console.log('\n6. SEO / crawlability');
const robots = await get('/robots.txt');
if (robots && !robots.error) {
  const body = await robots.text().catch(() => '');
  if (!body.includes('Disallow: /\n') && !body.includes('Disallow: /\r')) {
    ok('6.1 robots.txt does not globally disallow /');
  } else {
    fail('6.1 robots.txt globally disallows / — check for staging vs. production config');
  }
  body.includes('Sitemap:') ? ok('6.2 robots.txt contains Sitemap: line') : warn('6.2 robots.txt missing Sitemap: line');
}

const homeBody = await (await get('/')).text().catch(() => '');
homeBody.includes('noindex')
  ? fail('6.3 Homepage has noindex meta — REMOVE BEFORE LAUNCH')
  : ok('6.3 Homepage has no noindex');
const stockBody = await (await get('/stock.html')).text().catch(() => '');
stockBody.includes('noindex')
  ? fail('6.4 stock.html has noindex meta — REMOVE BEFORE LAUNCH')
  : ok('6.4 stock.html has no noindex');

// Summary
const elapsed = ((Date.now() - start) / 1000).toFixed(1);
console.log(`\n──────────────────────────────────`);
if (failures === 0) {
  console.log(`✓ All critical checks passed. ${warnings} warning(s). (${elapsed}s)`);
} else {
  console.error(`✗ ${failures} critical failure(s), ${warnings} warning(s). (${elapsed}s)`);
  process.exit(1);
}
