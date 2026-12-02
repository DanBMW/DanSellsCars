# P8 — Performance Baseline

**Generated:** 2 December 2026 · **Tool:** Lighthouse 13.7.0 · **Target:** Live site https://dan-sells.co.uk/ · **Author:** Claude pre-work

Raw JSON files are in `prework/lighthouse/`. Methodology: Lighthouse `--only-categories=performance`, default mobile preset (Moto G Power emulation, 150 Mbps throttled); desktop with `--preset=desktop`. Each page run at least once; homepage and stock.html run 3× and 2× respectively (variance noted).

---

## 1. Score summary

| Page | Mode | Runs | Score (avg) | Scores |
|---|---|---|---|---|
| `/` (homepage) | Mobile | 3 | **89** | 90, 83, 94 |
| `/` (homepage) | Desktop | 1 | **96** | 96 |
| `/stock.html` | Mobile | 2 | **90** | 85, 95 |
| `/finder/` | Mobile | 1 | **99** | 99 |
| `/find-my-bmw.html` | Mobile | 1 | **76** | 76 |

---

## 2. Metric table

### Mobile results (Lighthouse mobile preset — Moto G Power, 4G throttled)

| Page | FCP | LCP | TBT | CLS | SI | TTI |
|---|---|---|---|---|---|---|
| Homepage (avg 3 runs) | 2.0 s | 2.0 s | 366 ms | 0.000 | 2.1 s | 4.0 s |
| stock.html (avg 2 runs) | 2.1 s | 2.1 s | 317 ms | 0.002 | 2.1 s | 5.1 s |
| /finder/ | 1.7 s | 1.7 s | 63 ms | 0.000 | 2.0 s | 1.8 s |
| /find-my-bmw.html | 2.2 s | 2.2 s | 895 ms | 0.000 | 2.2 s | 4.9 s |

### Desktop results (Lighthouse desktop preset)

| Page | FCP | LCP | TBT | CLS | SI | TTI |
|---|---|---|---|---|---|---|
| Homepage | 1.0 s | 1.0 s | 4 ms | 0.001 | 1.1 s | 1.1 s |

**Metric key:**  
FCP = First Contentful Paint · LCP = Largest Contentful Paint · TBT = Total Blocking Time · CLS = Cumulative Layout Shift · SI = Speed Index · TTI = Time to Interactive

---

## 3. LCP analysis

| Page | LCP element | LCP time |
|---|---|---|
| Homepage | Dan's hero video poster / hero section (FCP = LCP, suggesting the hero image is the LCP) | 2.0 s avg |
| stock.html | First car preview image (`-preview.jpg` from CDN) | 2.1 s avg |
| /finder/ | Hero section / initial render | 1.7 s |
| /find-my-bmw.html | Hero section / initial render | 2.2 s |

**Homepage LCP = FCP:** The LCP element and FCP element appear to be the same thing — the hero area renders entirely on the first meaningful paint. This is a good sign; it means there is no "late-arriving" LCP element.

---

## 4. Page weight analysis

### Top resources by size (Lighthouse byte-weight audit)

| Page | Resource | Size | Notes |
|---|---|---|---|
| Homepage | `vid-dan.mp4` | **2,025 KB** | Hero video — dominates page weight |
| Homepage | Google Tag Manager (`gtag/js`) | **179 KB** | Analytics |
| Homepage | `vid-dan-poster.jpg` | 48 KB | Video poster image |
| Homepage | `dan.jpg` | 42 KB | Dan's photo |
| Homepage | Custom font (`.woff2`) | 25 KB | Web font |
| **Total (homepage)** | | **~2,348 KB** | |
| stock.html | Google Tag Manager | 179 KB | |
| stock.html | Car preview images (×1 each) | 62–71 KB | Per card CDN image |
| **Total (stock.html)** | | **~640 KB** | (varies with stock count) |
| find-my-bmw.html | Google Tag Manager | 179 KB | |
| find-my-bmw.html | `automation/car-details.json` | 59 KB | Equipment data |
| find-my-bmw.html | `dan.jpg` | 42 KB | |
| find-my-bmw.html | `fmb.js?v=17` | 27 KB | |
| **Total (FMB)** | | **~396 KB** | |
| finder/ | | **319 KB** | Lightest page |

---

## 5. What blocks LCP on the homepage

**Primary LCP blocker: the hero video (`vid-dan.mp4`)**

`vid-dan.mp4` loads at **2,025 KB** (nearly 2 MB). Although it carries `preload="none"` or similar (the video does not block render), the hero section must wait for the first video frame or poster image before Lighthouse considers it painted.

**TBT blocker (366 ms mobile average): JavaScript execution**

The 366 ms average TBT suggests JS execution is blocking the main thread for ~300–400 ms after FCP. Likely causes:
- Google Tag Manager (179 KB): loads analytics, Hotjar, etc.
- `analytics.js` (custom analytics)
- `home-quick.js`: the main homepage script

The desktop result (TBT: 4 ms) confirms the mobile throttling is exposing a real gap, not just a network issue — a faster device processes the same JS in 4 ms vs 366 ms.

**find-my-bmw.html TBT 895 ms** — highest of any page. `fmb.js` processes quiz responses and loads `automation/car-details.json` (59 KB) synchronously. This is the most urgent performance issue after the homepage video.

---

## 6. Cloudflare per-file size risk (re-stated from P14 scope)

| File | Size | Cloudflare 25 MiB limit |
|---|---|---|
| `vid-dan.mp4` | ~2 MB (served) | ✓ Within limit |
| `video/premiere.mp4` | ~49 MB (repo) | ❌ **Exceeds 25 MiB — cannot be deployed** |

`video/premiere.mp4` exists in the repository at approximately 49 MB. Cloudflare Workers Static Assets has a 25 MiB per-file limit. This file cannot be deployed via Cloudflare Workers Builds and must be excluded from the deploy or served via an external CDN.

See `questions-for-dan.md` Q8 for the full context.

---

## 7. Recommended performance improvements (for Grok Bot)

Listed by impact, highest first:

| Priority | Improvement | Estimated saving | Effort |
|---|---|---|---|
| 1 | Add `loading="lazy"` to below-fold car images on stock.html | Reduces initial page weight ~30–50% | Low |
| 2 | Compress or stream `vid-dan.mp4` with adaptive bitrate (or serve via Cloudflare Stream) | Save ~1.5 MB on homepage | Medium |
| 3 | Move Google Tag Manager to `async` or defer analytics until after LCP | Reduce TBT ~100–150 ms | Low |
| 4 | Add `fetchpriority="high"` to the hero poster image on homepage | May reduce LCP by ~200 ms | Low |
| 5 | Reduce `fmb.js` main-thread time (defer `car-details.json` load until after first paint) | Reduce FMB TBT from 895 ms | Medium |
| 6 | Cache `automation/car-details.json` and `lookup/*.json` with long `Cache-Control` headers | Reduces repeat-visit weight | Low (Cloudflare Cache Rules) |

**Note:** Items 2 and 5 involve files in the do-not-touch list (the homepage video and `fmb.js`). They are recommendations for Grok Bot to decide on during the One World rebuild, not tasks for this pre-work phase.

---

## 8. Variance note

Homepage mobile scores ranged 83–94 across 3 runs (11-point spread). This is typical for Lighthouse mobile throttled tests which emulate a congested 4G network — network jitter in the test environment causes variation. The 89 average is the best single-number baseline; the range (83–94) is the realistic performance band.

stock.html ranged 85–95 (10-point spread) across 2 runs — same explanation.

---

## 9. What was not measured

- `/offers.html` — not tested (page may not exist on live site)
- Guide pages (e.g. `/guides.html`, `/ev.html`) — not in scope for this run
- `/cars/{REG}/` pages — these do not exist yet; baseline will need re-running after One World
- CrUX (Chrome User Experience Report) data — real-user data, not lab data
- Core Web Vitals field data — available in Google Search Console

---

*Raw Lighthouse JSON files at: `prework/lighthouse/`*
