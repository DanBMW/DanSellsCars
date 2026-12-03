// prework/run-lighthouse.mjs
// Run: node prework/run-lighthouse.mjs
// Requires: npm install -g lighthouse
// Runs 3x Lighthouse per page, writes median JSON to prework/lighthouse/

import { execSync, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dir = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dir, 'lighthouse');
mkdirSync(OUT, { recursive: true });

const PAGES = [
  { slug: 'home',     url: 'https://dansellscars.co.uk/' },
  { slug: 'stock',    url: 'https://dansellscars.co.uk/stock.html' },
  { slug: 'car-page', url: 'https://dansellscars.co.uk/cars/AV72YEK/' },
  { slug: 'fmb',      url: 'https://dansellscars.co.uk/find-my-bmw.html' },
];
const RUNS = 3;
const CATS = 'performance,accessibility,best-practices,seo';

function median(arr) {
  const s = [...arr].filter(v => v != null).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
}

for (const { slug, url } of PAGES) {
  const scores = [];
  for (let i = 1; i <= RUNS; i++) {
    const out = join(OUT, `${slug}-${i}.json`);
    console.log(`\n[${slug}] run ${i}/${RUNS}: ${url}`);
    execSync(
      `lighthouse "${url}" --output=json --output-path="${out}" ` +
      `--only-categories=${CATS} --quiet --chrome-flags="--headless --no-sandbox"`,
      { stdio: 'inherit' }
    );
    const r = JSON.parse(readFileSync(out, 'utf8'));
    scores.push({
      performance:   Math.round((r.categories.performance?.score     ?? 0) * 100),
      accessibility: Math.round((r.categories.accessibility?.score   ?? 0) * 100),
      bestPractices: Math.round((r.categories['best-practices']?.score ?? 0) * 100),
      seo:           Math.round((r.categories.seo?.score             ?? 0) * 100),
      lcp:  r.audits['largest-contentful-paint']?.numericValue ?? null,
      tbt:  r.audits['total-blocking-time']?.numericValue      ?? null,
      cls:  r.audits['cumulative-layout-shift']?.numericValue  ?? null,
    });
  }

  const med = {
    slug, url,
    lighthouseVersion: JSON.parse(readFileSync(join(OUT, `${slug}-1.json`), 'utf8')).lighthouseVersion,
    runAt: new Date().toISOString(),
    performance:   median(scores.map(s => s.performance)),
    accessibility: median(scores.map(s => s.accessibility)),
    bestPractices: median(scores.map(s => s.bestPractices)),
    seo:           median(scores.map(s => s.seo)),
    lcp_ms:        median(scores.map(s => s.lcp)),
    tbt_ms:        median(scores.map(s => s.tbt)),
    cls:           median(scores.map(s => s.cls)),
  };

  console.log(`\n[${slug}] median:`, med);
  writeFileSync(join(OUT, `${slug}-median.json`), JSON.stringify(med, null, 2));
}

console.log('\nAll done. Median files in prework/lighthouse/');
console.log('Commit them: git add prework/lighthouse/ && git commit -m "P8: add Lighthouse baseline measurements"');
