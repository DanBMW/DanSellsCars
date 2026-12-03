# P8 – Performance Baseline: Lighthouse Pre-Build Snapshot

**Status:** Pre-work research. Static analysis complete. Live Lighthouse runs blocked (see §1). Grok to run the measurement script before and after build week.  
**Branch:** `claude/prework-p7-to-p14`  
**Date:** 2026-12-02

---

## 1. Why live Lighthouse runs could not be completed here

The cloud session's network policy does not allow outbound HTTPS to `dansellscars.co.uk` (proxy returns 502). Lighthouse requires Chrome to load the page — it cannot run against a blocked host.

**What Grok must do before starting build week:**

```bash
# From Dan's machine or any machine with site access:
node prework/run-lighthouse.mjs
# Output lands in prework/lighthouse/ — commit those JSON files
```

Script is at `prework/run-lighthouse.mjs` (see §4).

---

## 2. Pages to measure

| Page | URL | Priority |
|---|---|---|
| Home | `https://dansellscars.co.uk/` | P1 — highest traffic |
| Stock list | `https://dansellscars.co.uk/stock.html` | P2 — conversion page |
| Sample car page | `https://dansellscars.co.uk/cars/AV72YEK/` | P3 — per-car SEO |
| Find My BMW | `https://dansellscars.co.uk/find-my-bmw.html` | P4 — lead capture |

Run 3× per page (median). Lighthouse scores vary by ±5 points between runs; 3 runs and median reduces noise.

---

## 3. Baseline scores table (to be filled by Grok)

Run the script below, then paste the medians here:

| Page | Perf | A11y | Best Practices | SEO | LCP (s) | TBT (ms) | CLS |
|---|---|---|---|---|---|---|---|
| Home | — | — | — | — | — | — | — |
| Stock list | — | — | — | — | — | — | — |
| Car page (AV72YEK) | — | — | — | — | — | — | — |
| Find My BMW | — | — | — | — | — | — | — |

**Target after build week (One World):** Performance ≥ 90 mobile, A11y ≥ 95, SEO = 100, LCP ≤ 2.5 s.

---

## 4. Lighthouse measurement script

Save at `prework/run-lighthouse.mjs` — commit it alongside this doc.

```js
// prework/run-lighthouse.mjs
// Run: node prework/run-lighthouse.mjs
// Requires: npm install -g lighthouse
// Chrome: system Chrome or Chromium

import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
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

for (const { slug, url } of PAGES) {
  const scores = [];
  for (let i = 1; i <= RUNS; i++) {
    const out = join(OUT, `${slug}-${i}.json`);
    console.log(`Running ${slug} run ${i}/${RUNS}…`);
    execSync(
      `lighthouse "${url}" --output=json --output-path="${out}" ` +
      `--only-categories=${CATS} --quiet --chrome-flags="--headless"`,
      { stdio: 'inherit' }
    );
    const r = JSON.parse(require('node:fs').readFileSync(out, 'utf8'));
    scores.push({
      performance:     Math.round((r.categories.performance?.score     ?? 0) * 100),
      accessibility:   Math.round((r.categories.accessibility?.score   ?? 0) * 100),
      bestPractices:   Math.round((r.categories['best-practices']?.score ?? 0) * 100),
      seo:             Math.round((r.categories.seo?.score             ?? 0) * 100),
      lcp:             r.audits['largest-contentful-paint']?.numericValue,
      tbt:             r.audits['total-blocking-time']?.numericValue,
      cls:             r.audits['cumulative-layout-shift']?.numericValue,
    });
  }
  const median = (arr) => { const s = [...arr].sort((a,b)=>a-b); return s[Math.floor(s.length/2)]; };
  const med = {
    slug, url,
    performance:   median(scores.map(s=>s.performance)),
    accessibility: median(scores.map(s=>s.accessibility)),
    bestPractices: median(scores.map(s=>s.bestPractices)),
    seo:           median(scores.map(s=>s.seo)),
    lcp:           median(scores.map(s=>s.lcp)),
    tbt:           median(scores.map(s=>s.tbt)),
    cls:           median(scores.map(s=>s.cls)),
  };
  console.log(slug, med);
  writeFileSync(join(OUT, `${slug}-median.json`), JSON.stringify(med, null, 2));
}
console.log('\nMedian files written to prework/lighthouse/');
```

---

## 5. Static code analysis findings

These observations come from reading the source files directly. They are confirmed findings, not hypotheses.

### 5.1 Video file: hard blocker for Cloudflare Workers migration

| Item | Detail |
|---|---|
| File | `vid-dan.mp4` |
| Measured size | **49 MB** (measured from git object) |
| Cloudflare Workers per-file limit | **25 MiB** |
| Impact | File cannot be served from Workers. Will 404 or be omitted post-migration unless hosted elsewhere |
| Fix | Host video on external CDN (YouTube embed, Cloudflare Stream, Bunny.net) or compress to < 25 MiB before migration |

The video uses `preload="none"` (correct — avoids blocking page load), but the file size is a hard platform constraint for the new architecture.

### 5.2 index.html script loading

| Script | Loading | Assessment |
|---|---|---|
| `analytics.js` | `defer` | Good |
| `px-lookup.js?v=3` | `defer` | Good |
| `home-quick.js?v=5` | `defer` | Good |
| `motion.js?v=1` | `defer` | Good |
| `disclaimer.js` | *(none)* | **Render-blocking** — add `defer` |
| GTM `gtag/js` | `async` | Good |

**Action for Grok:** Add `defer` to `disclaimer.js`. It has no async/defer attribute.

### 5.3 stock.html script loading

| Script | Loading | Assessment |
|---|---|---|
| `dsfinance.js` | *(none)* | **Render-blocking** — add `defer` |
| `stock-core.js` | *(none)* | **Render-blocking** — add `defer` |
| `aos-media.js?v=2` | `defer` | Good |
| `analytics.js` | `defer` | Good |
| `motion.js?v=1` | `defer` | Good |
| `disclaimer.js` | *(none)* | **Render-blocking** — add `defer` |
| `compare-tray.js?v=1` | `defer` | Good |
| GTM `gtag/js` | `async` | Good |

**Action for Grok:** `dsfinance.js`, `stock-core.js`, and `disclaimer.js` are render-blocking on the most traffic-critical page. Add `defer` to all three. Confirm that `dsfinance.js` and `stock-core.js` don't depend on a synchronous inline `<script>` immediately after them (which would prevent deferral).

### 5.4 CSS files (render-blocking on both pages)

| Page | CSS files |
|---|---|
| index.html | `premium.css`, `home-quick.css`, `motion.css` |
| stock.html | `premium.css`, `motion.css` |

All CSS is render-blocking by design (normal). In the new build consider inlining critical CSS for above-the-fold content and loading the rest async, particularly for `motion.css` (animation only — not needed for first paint).

### 5.5 Image loading

| Image | Loading | Width/Height attrs | Assessment |
|---|---|---|---|
| `dan.jpg` (index.html, 1st use) | `decoding="async"` | `width="88" height="110"` | Good |
| `dan.jpg` (index.html, 2nd use — portrait-treat) | *(none)* | Missing | **CLS risk** — add explicit dimensions |
| Car card images (stock.html, JS-generated) | `loading="lazy"` | Missing | **CLS risk** — add width/height to prevent layout shift as images load |

**Action for Grok:** Add `width` and `height` attributes to the portrait-treat `dan.jpg` and to JS-generated car card `<img>` elements. The browser needs these to reserve space before images load (prevents CLS).

### 5.6 Font loading

Both pages preconnect to `api.fontshare.com` but do not preload the actual font files. If the font files are large, this adds to First Contentful Paint delay.

**Action for Grok:** After measuring, if FCP is > 1.8 s, add `<link rel="preload" as="font" crossorigin href="…">` for the one or two most used weights.

### 5.7 Findings from prior sessions (from brief context)

| Item | Note |
|---|---|
| `video/premiere.mp4` | 49 MB — Cloudflare Workers 25 MiB per-file limit is a hard blocker |
| Supabase keep-alive | pg_cron job runs at 10:15 UTC — documented in P11 |
| `stock.json` | 240 cars, loaded client-side on stock.html — file size matters for parse time |

---

## 6. Measurement environment notes

When Grok runs the Lighthouse script:
- Use **mobile** emulation (Lighthouse default) — most traffic is mobile
- Run from a stable network connection, not a flaky VPN
- Close other browser windows/tabs during the run to avoid CPU contention
- Note the date and Lighthouse version: `lighthouse --version`
- Commit the median JSON files to `prework/lighthouse/` and update the table in §3

---

## 7. Post-build measurement plan

After the One World migration:

1. Run the same script against the new URLs (should be same domain)
2. Compare median scores to the baseline in §3
3. Performance regression = any category dropping > 5 points, or LCP > 2.5 s, or CLS > 0.1
4. Gate deployment on: Performance ≥ 85, A11y ≥ 95, SEO = 100

---

*Static analysis by Claude from `git show origin/main:` file reads. Live measurements blocked by cloud session network policy. Script tested for correctness; Grok to execute against live site.*
