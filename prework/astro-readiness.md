# P14 – Astro Migration Readiness Assessment

**Purpose:** Assess the current codebase's readiness for migration to Astro static site framework. Document what maps cleanly, what needs work, and what constitutes a dependency or blocker.  
**Branch:** `claude/prework-p7-to-p14`  
**Date:** 2026-12-02  
**Decision scope:** This is a readiness assessment, not a migration brief. Grok decides migration architecture.

---

## 1. What we're assessing

The current site is **161 manually-authored HTML files** served from GitHub Pages. The One World plan involves migrating to **Cloudflare Pages + Workers**. The question is whether to also introduce **Astro** as a build framework in that migration.

---

## 2. Current stack snapshot

| Layer | Current | Notes |
|---|---|---|
| Hosting | GitHub Pages (static) | Serves `main` branch directly |
| HTML | 161 hand-written `.html` files | No templating, no build step |
| CSS | `premium.css`, `home-quick.css`, `motion.css` | Design system v3 "Front of House" |
| JS | Vanilla JS files (`.js`, `.mjs`) | No bundler, no transpilation |
| Build | Node.js scripts (`scripts/*.mjs`) | Build lookup JSON, car page data |
| Car pages | None yet — `scripts/build-car-pages.mjs` will generate them | Planned but not yet built |
| Data | JSON files in `lookup/`, `automation/` committed to repo | Updated by GitHub Actions |
| Backend | Supabase (database + edge functions), Cloudflare Worker | Already on Cloudflare platform |
| Fonts | Fontshare CDN (Sentient + Satoshi) | Loaded via CSS `@import` |

---

## 3. What maps cleanly to Astro

### 3.1 CSS design system

`premium.css` is a mature, well-structured CSS file with custom properties. It is **framework-agnostic** and will work in Astro without modification.

```
CSS custom properties (--ink, --paper, --accent, etc.) → copy to Astro global CSS
Fonts (Sentient, Satoshi via Fontshare) → move from @import to <link> in Astro <head>
```

### 3.2 Shared page chrome (header, footer, nav)

Both `index.html` and `stock.html` share identical header and footer HTML. In Astro these become **layout components** (`src/layouts/Base.astro`). The One World build will naturally extract these.

The shared footer contains the heading order issues documented in P7 — fix them once in the Astro layout component.

### 3.3 Per-car pages

Per-car pages do not yet exist. `scripts/build-car-pages.mjs` (Grok's file) will generate them. In an Astro build this becomes **dynamic routing** (`src/pages/cars/[reg].astro`) with data from `lookup/stock.json`. This is Astro's ideal use case — no migration cost here, it starts life as Astro.

### 3.4 JSON data pipeline

All data flows through JSON files committed to the repo:
- `lookup/stock.json` → stock list, car pages
- `automation/car-details.json` → car page gallery, specs
- `automation/car-descriptions.json` → AI description text

Astro can consume these at build time (`Astro.glob()` or `import`). The existing `scripts/build-lookup.mjs` build step runs before the Astro build — no change needed.

### 3.5 Static assets

Images (`cars/*.jpg`, `dan.jpg`), `vid-dan.mp4`, and all other static files copy to Astro's `public/` directory unchanged.

---

## 4. What needs work before / during migration

### 4.1 161 HTML files — the main effort

The majority of the 161 pages are independent HTML files with no templating. Each needs to be either:
- **Ported to Astro** (`src/pages/page-name.astro`) — appropriate for pages that will be maintained
- **Kept as static HTML** in Astro's `public/` directory — appropriate for legacy pages that will eventually be retired

**Recommended split:**

| Category | Count (approx.) | Approach |
|---|---|---|
| Core live pages (index, stock, FMB, appraisal, service, ev, guides) | ~15 | Port to Astro components |
| Per-car pages | 0 today, ~240 at build time | Generate via Astro dynamic routing |
| Finance/guide pages (pcp-explained, bmw-model-codes, etc.) | ~10 | Port to Astro (they're long-term content) |
| Legacy / low-traffic pages (Forecourt, ap1-ap6, ev-step1-7, etc.) | ~100 | Keep in `public/` or archive |
| Admin / staff tools (desk.html, admin.html, team-board.html) | ~10 | Keep in `public/` — not public-facing |
| Legacy offer/location pages (bmw-sevenoaks, 1series-offer, etc.) | ~20 | Archive or delete |

### 4.2 `disclaimer.js` (included on every page)

`disclaimer.js` is included without `defer` on every page (render-blocking — see P8). In Astro this moves to the layout's `<head>` with `defer`. Understand what it does before migrating — it may inject the legal/financial disclaimer text that's needed on every page.

### 4.3 `home-quick.js` — large client-side app

`home-quick.js` powers the entire stock list (filtering, sorting, card rendering, finance display). It's a substantial vanilla JS application. In Astro it stays as a client-side script loaded via `<script>` — it doesn't need to become a React/Vue/Svelte component unless there's a reason.

**Risk:** If `home-quick.js` relies on the HTML structure of `stock.html` being exactly as-is (e.g. it queries specific element IDs), changes to the Astro template of `stock.astro` could break it. Document any hard DOM dependencies before porting `stock.html`.

### 4.4 Video file (critical — see P8)

`vid-dan.mp4` is 49 MB. Cloudflare Workers/Pages has a 25 MiB per-file limit. This file cannot be served from Cloudflare. It must be moved to an external host before migration:
- YouTube embed (free, but adds YouTube branding)
- Cloudflare Stream (paid, $5/month → breaks £0 budget)
- Compress the video to < 25 MiB using ffmpeg

**This is the single hardest blocker for the full migration.** Everything else is work, not a blocker.

### 4.5 GitHub Actions workflows

The daily data refresh workflows run Node.js scripts (`build-lookup.mjs`, `stock-arrivals.py`) that commit JSON files to the repo. In an Astro setup, these workflows need to trigger an Astro build after the JSON is committed. Add a workflow step or a separate `deploy` trigger that runs `astro build` and pushes to Cloudflare Pages.

### 4.6 `astro.config.*` and Astro folder (protected files)

Per the brief, any existing `astro.config.*` and Astro folder are on the protected files list (Do Not Touch). This suggests Astro may already be partially set up in the repo. Check with Dan/Grok whether these exist in a branch or in the working tree before creating new config.

---

## 5. Dependency map

```
Astro build
  ├── Reads: lookup/stock.json (updated by GitHub Actions)
  ├── Reads: automation/car-details.json
  ├── Reads: automation/car-descriptions.json
  ├── Renders: src/pages/index.astro → index.html
  ├── Renders: src/pages/stock.astro → stock.html
  ├── Renders: src/pages/cars/[reg].astro → cars/<REG>/index.html (×240)
  └── Copies: public/* → (all legacy static assets)

Cloudflare Pages
  ├── Runs Astro build on push to deploy branch
  ├── Serves output directory (dist/)
  └── Worker routes: /lookup/* → vehicleproxy worker (or direct)
```

---

## 6. What Astro buys (vs staying with hand-written HTML)

| Benefit | Relevance |
|---|---|
| Shared layouts — fix once, all pages update | High — footer heading fix (P7) becomes a one-line change |
| Dynamic routes — per-car pages built at compile time | High — 240 car pages generated automatically |
| Component reuse — card, rep-example, breadcrumb | Medium — reduces copy-paste drift |
| TypeScript support | Low — current codebase is all JS |
| Island architecture — partial hydration | Low — the site is mostly static |
| Build-time data fetching | Medium — stock.json → Astro.getStaticPaths() |

---

## 7. What Astro costs

| Cost | Mitigation |
|---|---|
| Learning curve for Grok if unfamiliar | Known — Astro is well-documented |
| Port 161 HTML files | Phase it — start with 15 core pages, leave the rest as static |
| Astro build time for 240 car pages | At 50ms/page ≈ 12 seconds — acceptable |
| `home-quick.js` DOM coupling risk | Audit before porting `stock.html` |
| Video file blocker (see §4.4) | Resolve independently of Astro decision |

---

## 8. Recommended approach (Claude's view — Grok to decide)

**Recommended: Yes to Astro, phased rollout.**

Phase 1 (Build week): Set up Astro, port the ~15 core pages, generate car pages via dynamic routing. Keep all legacy pages in `public/`. Cloudflare Pages deploys the Astro build output.

Phase 2 (Post-launch): Gradually port or archive legacy pages. Add Astro components for recurring patterns.

The per-car page requirement alone (240 pages to generate, with SEO and Schema.org markup) justifies Astro. Hand-generating 240 HTML files would be error-prone and unmaintainable.

**The one pre-condition:** Resolve the `vid-dan.mp4` hosting before migration day.

---

## 9. Open questions for Dan / Grok

| # | Question |
|---|---|
| Q-AST1 | Is Astro already partially set up in a branch? (The brief's protected file list mentions `astro.config.*` and an Astro folder.) |
| Q-AST2 | Will the site stay as pure HTML/JS (no React/Vue/Svelte islands), or will One World add interactive components that need a UI framework? |
| Q-AST3 | What's the plan for `vid-dan.mp4`? (YouTube embed, compressed MP4, Cloudflare Stream?) |
| Q-AST4 | Will legacy pages (ap1-ap6, ev-step1-7, etc.) be migrated, archived, or deleted during One World? |

---

*Assessment based on reading 161 HTML files (counted), `premium.css` (design system), `scripts/build-lookup.mjs` (build pipeline), and the data dictionary (P3). No Astro config exists in the repo root on `main`.*
