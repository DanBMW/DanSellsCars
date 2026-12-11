# P9 – Smoke-Test Checklist

**Purpose:** Run these checks after every deploy during One World build week to confirm nothing is broken. Can be run manually or via `prework/smoke-test.mjs`.  
**Branch:** `claude/prework-p7-to-p14`  
**Date:** 2026-12-02

---

## Quick reference — run the script

```bash
node prework/smoke-test.mjs
# Pass to test a staging URL:
node prework/smoke-test.mjs https://staging.dansellscars.co.uk
```

Exit code 0 = all pass. Exit code 1 = one or more failures (details printed).

---

## Manual checklist

Run in this order. Stop on first critical failure and roll back.

### 1. HTTP + redirects

| # | Check | Expected | Critical |
|---|---|---|---|
| 1.1 | `GET https://dansellscars.co.uk/` | 200, `Content-Type: text/html` | Yes |
| 1.2 | `GET http://dansellscars.co.uk/` | 301 → `https://` | Yes |
| 1.3 | `GET https://www.dansellscars.co.uk/` | 301 → no-www | Yes |
| 1.4 | `GET https://dansellscars.co.uk/stock.html` | 200 | Yes |
| 1.5 | `GET https://dansellscars.co.uk/cars/AV72YEK/` | 200 (live car) or 302 → finder (if sold) | Yes |
| 1.6 | `GET https://dansellscars.co.uk/find-my-bmw.html` | 200 | Yes |
| 1.7 | `GET https://dansellscars.co.uk/404-this-does-not-exist` | 404, custom 404 page served | Yes |
| 1.8 | `GET https://dansellscars.co.uk/sitemap.xml` | 200, `Content-Type: text/xml` or `application/xml` | Yes |
| 1.9 | `GET https://dansellscars.co.uk/robots.txt` | 200, contains `Sitemap:` line | Yes |

### 2. Static assets

| # | Check | Expected | Critical |
|---|---|---|---|
| 2.1 | `GET https://dansellscars.co.uk/premium.css` | 200, `Content-Type: text/css` | Yes |
| 2.2 | `GET https://dansellscars.co.uk/stock-core.js` | 200, `Content-Type: text/javascript` | Yes |
| 2.3 | `GET https://dansellscars.co.uk/dan.jpg` | 200, `Content-Type: image/jpeg` | Yes |
| 2.4 | `GET https://dansellscars.co.uk/vid-dan.mp4` | 200 or 206, `Content-Type: video/mp4` | No (see §5.1) |
| 2.5 | `GET https://dansellscars.co.uk/lookup/stock.json` | 200, valid JSON, > 10 KB | Yes |
| 2.6 | Cache-Control header on `premium.css` | `max-age` ≥ 3600 (ideally immutable with hash) | No |

### 3. Data files (JSON API)

| # | Check | Expected | Critical |
|---|---|---|---|
| 3.1 | `GET /lookup/stock.json` | 200, JSON array/object, `reg` keys present | Yes |
| 3.2 | `GET /lookup/std-stock.json` | 200, valid JSON | Yes |
| 3.3 | `GET /automation/car-details.json` | 200, valid JSON | Yes |
| 3.4 | `GET /automation/car-descriptions.json` | 200, valid JSON | No |
| 3.5 | Stock count in `stock.json` | ≥ 1 car (site is not empty) | Yes |

### 4. Page content spot checks (browser or curl + grep)

| # | Check | Expected | Critical |
|---|---|---|---|
| 4.1 | index.html contains `<h1>` | Yes, text includes "BMW" or Dan's name | Yes |
| 4.2 | stock.html contains `<main` | Yes | Yes |
| 4.3 | stock.html contains `stock-core.js` script tag | Yes | Yes |
| 4.4 | A car page `/cars/AV72YEK/` contains reg `AV72YEK` | Yes | Yes |
| 4.5 | index.html `<html lang=` | `en` or `en-GB` | No |
| 4.6 | index.html has `<meta name="description"` | Yes | No |
| 4.7 | A car page has Schema.org Vehicle JSON-LD | Yes (`"@type": "Car"`) | No |
| 4.8 | Finance rep example present on stock.html | Yes (`representative APR` text visible) | Yes (FCA) |

### 5. Supabase / backend

| # | Check | Expected | Critical |
|---|---|---|---|
| 5.1 | Supabase project URL reachable | `GET https://dexqyqrbelmdjdhxaboq.supabase.co/rest/v1/` returns 200 or 401 | Yes |
| 5.2 | PX lookup page loads | `GET https://dansellscars.co.uk/px-lookup.html` returns 200 | No |

### 6. SEO / crawlability

| # | Check | Expected | Critical |
|---|---|---|---|
| 6.1 | `robots.txt` does NOT disallow `/` globally | No `Disallow: /` without an Allow | Yes |
| 6.2 | `sitemap.xml` lists at least 5 URLs | Yes | No |
| 6.3 | `index.html` does NOT have `noindex` meta | Yes | Yes |
| 6.4 | `stock.html` does NOT have `noindex` meta | Yes | Yes |

---

## 5. Known issues / exceptions

### 5.1 vid-dan.mp4 (49 MB)

This file exceeds the Cloudflare Workers 25 MiB per-file limit. It **will fail** (502 or 404) after migration to Workers unless hosted externally. Check 2.4 is non-critical precisely because this failure is expected during the migration window. Mark it as a known failure until the video hosting solution is in place.

---

## 6. Roll-back trigger

Roll back immediately if **any critical check fails**. Roll-back procedure: `git revert HEAD` on the deployment branch and push, or revert Cloudflare Pages deployment from the dashboard.

---

## 7. After every deploy — sign-off template

```
Smoke test run: [DATE] [TIME] [TESTER]
Base URL: https://dansellscars.co.uk
Script version: prework/smoke-test.mjs commit [SHA]

Critical checks: PASS / FAIL
FCA finance check: PASS / FAIL
vid-dan.mp4: KNOWN FAIL (pre-migration) / PASS

Signed off: [NAME]
```
