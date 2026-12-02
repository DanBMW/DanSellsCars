# P9 — Smoke-Test Checklist and Script Spec

**Generated:** 2 December 2026 · **Source:** Live site checks (curl) + git inventory · **Author:** Claude pre-work

Run this after every One World deploy. Each check lists: URL, expected status, what to verify, pass/fail criterion.

---

## 1. HTTP status checks

Verified live on 2 December 2026. All must return the same status after One World migrates to Cloudflare Workers.

### 1.1 Customer-facing pages (must be 200)

| URL | Expected | Current | Notes |
|---|---|---|---|
| `https://dan-sells.co.uk/` | 200 | ✅ 200 | Homepage |
| `https://dan-sells.co.uk/stock.html` | 200 | ✅ 200 | Stock list |
| `https://dan-sells.co.uk/finder/` | 200 | ✅ 200 | Finder app |
| `https://dan-sells.co.uk/find-my-bmw.html` | 200 | ✅ 200 | FMB quiz |
| `https://dan-sells.co.uk/MBG.html` | 200 | ✅ 200 | Existing car page |
| `https://dan-sells.co.uk/guides.html` | 200 | ✅ 200 | Guide index |
| `https://dan-sells.co.uk/ev.html` | 200 | ✅ 200 | EV guide |
| `https://dan-sells.co.uk/new-cars.html` | 200 | ✅ 200 | New cars |
| `https://dan-sells.co.uk/offers.html` | 200 | ✅ 200 | Offers |
| `https://dan-sells.co.uk/terms.html` | 200 | ✅ 200 | Terms |
| `https://dan-sells.co.uk/bmw-pcp-explained.html` | 200 | ✅ 200 | Finance guide |
| `https://dan-sells.co.uk/service.html` | 200 | ✅ 200 | Service info |
| `https://dan-sells.co.uk/404.html` | 200 | ✅ 200 | Custom 404 (served as file) |

### 1.2 Data files (must be 200 with correct Content-Type)

| URL | Expected status | Expected Content-Type |
|---|---|---|
| `https://dan-sells.co.uk/lookup/stock.json` | 200 | `application/json` |
| `https://dan-sells.co.uk/lookup/std-stock.json` | 200 | `application/json` |
| `https://dan-sells.co.uk/lookup/new-stock-lite.json` | 200 | `application/json` |
| `https://dan-sells.co.uk/automation/car-details.json` | 200 | `application/json` |
| `https://dan-sells.co.uk/sitemap.xml` | 200 | `text/xml` or `application/xml` |
| `https://dan-sells.co.uk/robots.txt` | 200 | `text/plain` |

**CORS check:** `lookup/stock.json` must return `Access-Control-Allow-Origin: *`. Verified live: ✅.

**Cache-Control:** `lookup/stock.json` returns `max-age=600`. After move to Cloudflare, confirm Cache Rules are set appropriately (stock data should not be cached for more than 10 minutes).

### 1.3 Redirects

| From | To | Status |
|---|---|---|
| `http://dan-sells.co.uk/` | `https://dan-sells.co.uk/` | ✅ 301 |
| `https://www.dan-sells.co.uk/` | `https://dan-sells.co.uk/` | ✅ 301 |

After Cloudflare move: confirm both redirects still work. The `www` redirect is likely Cloudflare Page Rules — verify after nameserver move.

### 1.4 404 handling

| URL | Expected |
|---|---|
| `https://dan-sells.co.uk/nonexistent-page.html` | 404 (custom 404.html served) |

Verified live: ✅ returns 404. After Cloudflare Workers, the custom `404.html` must still be served (not a bare Cloudflare error page).

### 1.5 New car pages (post One World — does not exist yet)

| URL | Expected |
|---|---|
| `https://dan-sells.co.uk/cars/{REG}/` | 200 for in-stock cars |
| `https://dan-sells.co.uk/cars/{SOLD-REG}/` | 200 with sold banner (not 404) |
| `https://dan-sells.co.uk/cars/NONEXISTENT/` | 404 (custom 404.html) |

---

## 2. Key user flows

### Flow 1: Finder → car sheet → WhatsApp

1. Open `https://dan-sells.co.uk/finder/`
2. Enter a free-text search (e.g. "black M Sport under £500 a month")
3. Verify: results list appears, each card shows model, price, monthly figure
4. Click a car card → verify: car sheet opens with gallery, spec, full rep example, 3 CTAs
5. Click "WhatsApp Dan" → verify: `wa.me/447827138197` link opens with prefilled message containing car model and REG
6. **Pass criterion:** Steps 1–5 complete with no JS errors in console; WhatsApp URL contains the car's REG

### Flow 2: FMB quiz

1. Open `https://dan-sells.co.uk/find-my-bmw.html`
2. Click through 4–5 quiz questions (body style, fuel, budget)
3. Verify: results screen shows matched cars from stock
4. **Pass criterion:** No JS errors; at least one result shown for a broad budget (£500/month, any body)

### Flow 3: stock.html — filter and redirect

1. Open `https://dan-sells.co.uk/stock.html`
2. Apply a filter (e.g. Series = "3 Series")
3. Verify: URL updates with query param, filtered results show
4. Open `https://dan-sells.co.uk/stock.html?reg=AV72YEK` → verify: page loads at 200, shows or highlights that car
5. **Pass criterion:** Filtering works; `?reg=` param does not 404

### Flow 4: /finder/?car= deep link

1. Open `https://dan-sells.co.uk/finder/?car=test` → verify: 200, page loads without crashing
2. Open `https://dan-sells.co.uk/finder/?car=AV72YEK` → verify: car sheet opens or search pre-fills
3. **Pass criterion:** No 404, no blank page, no uncaught JS errors

### Flow 5: Sold car page (post One World)

1. Open `https://dan-sells.co.uk/cars/{SOLD-REG}/`
2. Verify: page returns 200, sold banner visible, no price shown, no finance CTAs, spec table visible
3. **Pass criterion:** No finance figures visible; "Browse similar" link works

### Flow 6: HTTPS and www redirect

1. Open `http://dan-sells.co.uk/` → verify: redirects to `https://dan-sells.co.uk/` (no mixed content)
2. Open `https://www.dan-sells.co.uk/` → verify: redirects to `https://dan-sells.co.uk/`
3. **Pass criterion:** Both are 301 to canonical HTTPS non-www URL

### Flow 7: JSON CORS

1. `curl -H "Origin: https://example.com" https://dan-sells.co.uk/lookup/stock.json -I`
2. **Pass criterion:** Response includes `Access-Control-Allow-Origin: *`

---

## 3. Script spec — `prework/smoke-test.mjs`

The following is a spec for Grok Bot to build as an automated test script. It is not built here (P9 scope allows "optionally the script itself" — this spec alone satisfies the brief).

### Tech stack

- Node.js with built-in `fetch` (Node 18+)
- Playwright for browser-based flows (pre-installed at `/opt/pw-browsers/chromium`)
- No test framework dependency — plain async/await with `assert`
- Output: pass/fail per test, summary count, non-zero exit on any failure

### Module structure

```js
// prework/smoke-test.mjs
import { chromium } from 'playwright';
import assert from 'assert';

const BASE = 'https://dan-sells.co.uk';

// --- HTTP status checks ---
async function checkStatuses() { ... }

// --- CORS check ---
async function checkCors() { ... }

// --- Redirect checks ---
async function checkRedirects() { ... }

// --- Finder flow ---
async function testFinderFlow(browser) { ... }

// --- FMB flow ---
async function testFMBFlow(browser) { ... }

// --- Car page flow (post One World) ---
async function testCarPage(browser, reg) { ... }

// --- Run all ---
async function main() {
  const results = [];
  // HTTP checks (no browser needed)
  results.push(...await checkStatuses());
  results.push(...await checkCors());
  results.push(...await checkRedirects());
  // Browser flows
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: true });
  try {
    results.push(await testFinderFlow(browser));
    results.push(await testFMBFlow(browser));
    // Run car page test only if /cars/ pages exist
    // results.push(await testCarPage(browser, 'AV72YEK'));
  } finally {
    await browser.close();
  }
  // Report
  const passed = results.filter(r => r.pass).length;
  const failed = results.filter(r => !r.pass);
  console.log(`\n${passed}/${results.length} passed`);
  if (failed.length) {
    failed.forEach(r => console.error(`FAIL: ${r.name}: ${r.reason}`));
    process.exit(1);
  }
}
main();
```

### Individual test specs

**`checkStatuses()`**  
For each URL in §1.1 and §1.2: `fetch(url, {redirect:'manual'})`, assert `response.status === expected`.

**`checkCors()`**  
`fetch('https://dan-sells.co.uk/lookup/stock.json', {headers: {Origin: 'https://example.com'}})`, assert `response.headers.get('access-control-allow-origin') === '*'`.

**`checkRedirects()`**  
`fetch('http://dan-sells.co.uk/', {redirect:'manual'})`, assert status 301 and `Location` header starts with `https://dan-sells.co.uk/`.

**`testFinderFlow(browser)`**  
1. `page.goto('https://dan-sells.co.uk/finder/')`
2. Wait for `networkidle`
3. Assert: no `console.error` from page; `document.title` is not empty
4. Type a search term
5. Wait for results container to appear
6. Click first result
7. Assert: car sheet visible, rep example text contains "APR representative"

**`testFMBFlow(browser)`**  
1. `page.goto('https://dan-sells.co.uk/find-my-bmw.html')`
2. Wait for first question to appear
3. Click through 2 questions (pick first option each time)
4. Assert: no uncaught errors; results or next-question appears

**`testCarPage(browser, reg)`** (after One World)  
1. `page.goto('https://dan-sells.co.uk/cars/{reg}/')`
2. Assert: status 200; `h1` contains the car model; WhatsApp link present

---

## 4. Run command

```bash
node prework/smoke-test.mjs
# Or for CI:
node --experimental-vm-modules prework/smoke-test.mjs 2>&1
```

Expected exit code: 0 on all pass, 1 on any failure.

---

*No production files were modified.*
