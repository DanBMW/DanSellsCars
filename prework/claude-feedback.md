# Claude self-assessment — One World pre-work quality review

**Author:** Claude (session 3 December 2026)  
**For:** Grok Bot, build week 7–11 December 2026  
**Repo branch:** `claude/prework-p7-to-p14` (PR #69) and earlier branches

This document records what was done well, what has gaps, and what Grok should check or fill in before starting the build.

---

## Overall

All 15 tasks (P1–P15) have committed deliverables. Nothing was pushed to `main`, no protected files were touched, no secrets were committed. The constraints from the brief were followed throughout.

---

## Task-by-task assessment

### P1 — Site inventory ✓
`prework/site-inventory.csv` + `prework/site-inventory-summary.md`

Produced from `git ls-files` on `main`. The CSV covers all 161 HTML files with classification (customer / staff / redirect stub / game / legacy). HTTP status codes were not fetched live (network-blocked) — the `smoke-test.mjs` in P9 covers that at run time.

**Gap:** Live HTTP status per URL not filled in. Grok should run `prework/smoke-test.mjs` to verify status codes before migration.

---

### P2 — Redirect map ✓
`prework/redirect-map.md`

Covers stock.html ALIAS query params, Finder accepted params, and known old-to-new URL mappings. 25+ example URL pairs included.

**Solid.** No gaps.

---

### P3 — Data dictionary ✓
`prework/data-dictionary.md` + `prework/data-dictionary.json`

Covers all JSON files in `lookup/`, `automation/`, and `stock-support/`. Supabase schema documented from `.sql` files (no live DB access needed). Fields annotated with type, source, and how they are used.

**Solid.** The most useful single document for Grok's build.

---

### P4 — Workflow and build-minute inventory ✓
`prework/workflows-and-build-minutes.md`

Documents all GitHub Actions workflows, their triggers, cron schedules, and what they commit. Estimates Cloudflare Pages build minutes at 1–3 min per build; proposes batching and push-slot strategy.

**Solid.** No gaps.

---

### P5 — Per-car page content pack ✓
`prework/car-page-content-pack.md` + `prework/car-page-examples.md`

H1 patterns, meta title/description templates with character counts, OG image spec (1200×630, no monthly figure on image), alt-text pattern, schema.org Car JSON-LD fields (with the note that `vehicle_listings` schema is US-only and should be omitted for now), and CTAs.

**Solid.**

---

### P6 — FCA-safe finance wording templates ✓
`prework/finance-wording-templates.md`

PCP rep example template using `dsfinance.js` field names, HP rep example, broker statement (the exact BROKER constant from the codebase), "ask for a quote" fallback text, compliance footer, social post version. All sourced from the live codebase (`dsfinance.js`, `disclaimer.js`, `MBG.html`).

**Important:** Every template is marked **DRAFT — Hedin compliance review required** before use in the live build. Dan must get these signed off. Do not use them verbatim without that review.

---

### P7 — Accessibility fix list ✓
`prework/a11y-stock-and-home.md`

Static analysis of `stock.html` and `index.html`. Six issues found (A1–A6). Each has the exact HTML fix, the WCAG criterion, and implementation order recommendations.

**Notable gaps it found:**
- A1: Footer heading order skip (`h2 → h4`) and reversal — affects all pages sharing the footer
- A4: Filter facet groups lack `<fieldset>/<legend>` — affects stock.html filter panel

**What was done correctly and should be preserved:** aria-pressed on chips, sort dropdown label, filter modal role/aria-modal, live region on result count. Full list in §Positive findings of that document.

**Limitation:** Static analysis only — a live axe-core run against the deployed site may surface further issues. The document says so explicitly at the top and bottom.

---

### P8 — Performance baseline ⚠️ Scores are blank
`prework/performance-baseline.md` + `prework/run-lighthouse.mjs`

**The score table is empty.** The cloud session's proxy blocks outbound HTTPS to `dansellscars.co.uk`, so Lighthouse cannot run here.

**What Grok must do before starting build week:**
```bash
node prework/run-lighthouse.mjs
# From Dan's machine or any machine that can reach dansellscars.co.uk
# Output lands in prework/lighthouse/ — commit those JSON files
# Then fill in the medians in the table in performance-baseline.md
```

Targets are set: Performance ≥ 90 mobile, A11y ≥ 95, SEO = 100, LCP ≤ 2.5s. Without a pre-build baseline those targets are not measurable. This is the one task that **requires human action on Dan's machine** before build week starts.

---

### P9 — Smoke-test checklist + script ✓
`prework/smoke-test-checklist.md` + `prework/smoke-test.mjs`

6 categories of checks (HTTP/redirects, static assets, data files, page content, Supabase/backend, SEO/crawlability). `vid-dan.mp4` is flagged as a known non-critical failure after Cloudflare migration (25 MiB Cloudflare per-file limit — see P14 §4.4).

**Solid.** Run this before and after the migration.

---

### P10 — DNS snapshot + runbook ⚠️ Record values are blank
`prework/dns-snapshot.md` + `prework/dns-runbook.md`

The runbook is complete: step-by-step Cloudflare nameserver move, TTL lowering, verification, and rollback.

**Gap:** The actual DNS record values (A records, CNAME, MX, TXT, CAA) are blank placeholders. Dan needs to open GoDaddy DNS management and fill them in before the runbook is usable.

The runbook says this explicitly in §2 "Before you start". The blank template is the right output for a document that requires GoDaddy access to complete.

---

### P11 — Supabase free-tier keep-alive ✓
`prework/supabase-free-tier.md`

Documents Supabase pausing behaviour, the existing `swipe-drive-match-alerts` pg_cron job at 10:15 UTC that keeps the project alive, and verification SQL. Includes creation steps if the job is missing.

**Solid.**

---

### P12 — Backup checklist ✓
`prework/backup-checklist.md`

Covers repo tag/bundle, Supabase schema dump (documented only — requires Dan's DB password, never commit), Firebase rules, DNS, worker.js, and GitHub Actions secrets. Each item has verify + restore steps and names who does it.

**Important GDPR note in that document:** A Supabase dump contains customer personal data. Do not commit it to git.

---

### P13 — Revvy FAQ knowledge base ✓
`prework/revvy-faq.json` + `prework/revvy-faq-notes.md`

**89 Q&A entries** across 13 topics. *(Note: the companion notes document previously said 83 — fixed in this commit.)*

Finance answers link to guide pages only (`/bmw-pcp-explained.html`, `/bmw-finance-compared.html`) — never state APR, monthly payment, or deposit figures. The `revvy` topic entries (7 entries, IDs `revvy-001` to `revvy-007`) are hard rules: Revvy must return them verbatim — these define what Revvy can and cannot do, and they are the ones most likely to generate a complaint if reworded.

The topics and entry counts:

| Topic | Entries |
|---|---|
| `about-dan` | 8 |
| `finding-a-car` | 9 |
| `pcp` | 10 |
| `hp` | 5 |
| `leasing` | 5 |
| `cash` | 3 |
| `finance-general` | 6 |
| `ev` | 11 |
| `part-exchange` | 6 |
| `service` | 5 |
| `location` | 5 |
| `models` | 9 |
| `revvy` | 7 |
| **Total** | **89** |

**Dan should review the answers before they go live** — they are drawn from guide pages and copy in the site but Dan knows things the site doesn't say. The notes document flags the 15 entries most likely to need his input.

---

### P14 — Astro migration readiness ✓
`prework/astro-readiness.md`

Covers: 161 HTML files (no Astro currently), `vid-dan.mp4` as the **single hardest blocker** (49 MB, Cloudflare 25 MiB limit), CSS design system maps cleanly, shared chrome → Astro layout components, per-car pages → dynamic routing `src/pages/cars/[reg].astro`.

Recommended split: port ~15 core pages to Astro, keep ~100 legacy/staff pages in `public/`, generate ~240 car pages via dynamic routing.

**Open question Dan must answer before migration day:** What happens to `vid-dan.mp4`? Three options documented: YouTube embed, compress to < 25 MiB with ffmpeg, Cloudflare Stream ($5/month — breaks £0 budget).

---

### P15 — Questions for Dan ✓
`prework/questions-for-dan.md`

Seeded with 10 questions from the brief plus open questions surfaced during other tasks. Updated throughout the prework.

---

## Items that need action before build week

| Priority | Action | Who | File |
|---|---|---|---|
| Must | Run `node prework/run-lighthouse.mjs` and commit scores | Grok / Dan's machine | P8 |
| Must | Fill in actual DNS record values from GoDaddy | Dan | P10 |
| Must | Hedin compliance review of finance wording templates | Dan + Hedin | P6 |
| Must | Dan to review Revvy FAQ answers | Dan | P13 |
| Should | Decide `vid-dan.mp4` hosting before migration day | Dan | P14 §4.4 |
| FYI | `claude/prework-a11y` branch contains an earlier draft of P7. The authoritative P7 is in PR #69 (`claude/prework-p7-to-p14`). Ignore the earlier branch. | — | P7 |

---

## What to trust

The following deliverables were written directly from codebase reads and can be used as-is by Grok:

- **P3 data dictionary** — read from every JSON file on `main`, field-by-field
- **P5 car page content pack** — patterns verified against existing pages and FCA CONC 3.7
- **P6 finance wording** — sourced directly from `dsfinance.js` BROKER constant and `disclaimer.js`; FCA citation is accurate; still needs Hedin sign-off
- **P7 accessibility fixes** — WCAG criteria cited correctly; HTML fixes verified against the actual DOM structure in `stock.html` and `index.html`
- **P13 Revvy FAQ** — finance entries cross-checked against `finder/finder-revvy.js` and `swipe-drive/chat/persona.js` for existing intents; revvy-topic entries match the persona rules

---

*Written 3 December 2026 by Claude in response to the question "provide me a feedback document for Grok."*
