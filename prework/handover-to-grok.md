# Handover to Grok — One World pre-work

Updated: 2 December 2026 · Author: Claude

---

## Summary

Pre-work for the One World build (w/c 7 Dec 2026). Claude produced research documents, inventories, specs and copy. All outputs are in `prework/` across several draft PRs. **No files in section 2.2 were touched. Nothing was pushed to `main`, merged, or deployed.**

---

## Items done

| ID | Item | Output file(s) | PR | Status |
|----|------|----------------|----|--------|
| P1 | Site inventory | `prework/site-inventory.csv`, `prework/site-inventory-summary.md` | `claude/prework-site-inventory` | Done |
| P15 | Questions for Dan | `prework/questions-for-dan.md` | `claude/prework-site-inventory` | Done (10 questions seeded) |
| P2 | Redirect map | `prework/redirect-map.md` (or similar) | `claude/prework-redirect-map` | Done |
| P3 | Data dictionary | `prework/data-dictionary.md`, `prework/data-dictionary.json` | PR #65 (`claude/prework-data-dictionary`) | Done |
| P4 | Workflow and build-minute inventory | `prework/workflow-inventory.md` (or similar) | `claude/prework-workflows` | Done |
| P5 | Per-car page content pack | `prework/car-page-content-pack.md`, `prework/car-page-examples.md` | PR #66 (`claude/prework-p5-car-pages`) | Done |
| P6 | FCA-safe finance wording templates | `prework/finance-wording-templates.md` | PR #68 (`claude/prework-p6-finance`) | Done (DRAFT — Hedin compliance review required) |
| P7 | stock.html + home accessibility fix list | `prework/a11y-stock-and-home.md` | PR #69 (`claude/prework-p7-to-p14`) | Done |
| P8 | Performance baseline | `prework/performance-baseline.md`, `prework/run-lighthouse.mjs` | PR #69 | Done (static analysis only — live Lighthouse blocked; script provided) |
| P9 | Smoke-test checklist + script | `prework/smoke-test-checklist.md`, `prework/smoke-test.mjs` | PR #69 | Done |
| P10 | DNS snapshot + runbook | `prework/dns-snapshot.md` | PR #69 | Done (DNS record values need filling from GoDaddy) |
| P11 | Supabase free-tier keep-alive | `prework/supabase-free-tier.md` | PR #69 | Done |
| P12 | Backup checklist | `prework/backup-checklist.md` | PR #69 | Done |
| P13 | Revvy FAQ knowledge base | `prework/revvy-faq.json`, `prework/revvy-faq-notes.md` | PR #69 | Done (Dan to review answers) |
| P14 | Astro migration readiness | `prework/astro-readiness.md` | PR #69 | Done |

**All 15 tasks complete.**

---

## Draft PRs (DO NOT MERGE)

| Branch | PR | Contents |
|--------|----|----------|
| `claude/prework-site-inventory` | _(earlier session)_ | P1 site inventory, P15 questions, handover stub |
| `claude/prework-redirect-map` | _(earlier session)_ | P2 redirect map |
| `claude/prework-data-dictionary` | PR #65 | P3 data dictionary (MD + JSON) |
| `claude/prework-workflows` | _(earlier session)_ | P4 workflow inventory |
| `claude/prework-p5-car-pages` | PR #66 | P5 car page content pack + examples |
| `claude/prework-p6-finance` | PR #68 | P6 finance wording templates |
| `claude/prework-p7-to-p14` | **PR #69** | P7–P14 (this PR) |

> **Note on P7:** `claude/prework-a11y` is an earlier draft of P7 from a separate session. The authoritative P7 output is in PR #69 (`claude/prework-p7-to-p14`). Ignore `claude/prework-a11y`.

---

## Critical findings Grok must know before Monday

### 1. vid-dan.mp4 — hard blocker for Cloudflare migration

`vid-dan.mp4` is **49 MB**. Cloudflare Workers/Pages has a **25 MiB per-file limit**. The file cannot be deployed to Cloudflare as-is.

**Must be resolved before migration day.** Options:
- Compress to < 25 MiB using ffmpeg
- Move to YouTube embed
- Use Cloudflare Stream (paid, $5/month → breaks £0 budget)

This is the only hard technical blocker. Everything else is work.

### 2. Render-blocking scripts on stock.html

`dsfinance.js`, `stock-core.js`, and `disclaimer.js` have no `async`/`defer` on `stock.html`. These are render-blocking and will suppress performance scores. Add `defer` to all three.

### 3. Footer heading order (both pages, shared partial)

The shared footer has: h2 → h4 (skips h3) → h4 → h3 (reversal). Fix once in the Astro layout component.

### 4. Filter facets missing fieldset/legend (stock.html)

Filter chip groups use `<p class="sl-facet-h">` headings but no `<fieldset>/<legend>`. Screen readers can't navigate facets as groups. Fix in the JS template that renders each facet group.

### 5. Supabase keep-alive — verify before build week

Confirm the pg_cron job `swipe-drive-match-alerts` exists and has run recently. If it's missing, follow the setup SQL in `prework/supabase-free-tier.md` before Monday.

### 6. P6 finance wording — Hedin compliance review required

`prework/finance-wording-templates.md` is marked DRAFT. The representative example verbatim text, lender disclosure, and commission disclosure wording must be reviewed by Hedin's compliance team before going live.

### 7. DNS record values not captured

`prework/dns-snapshot.md` §2 table is a template — actual DNS record values need to be filled from the GoDaddy DNS Management page before the nameserver move.

### 8. Revvy FAQ — Dan's review required

`prework/revvy-faq.json` is a seed knowledge base built from site content. Dan needs to review and correct the answers before Revvy goes live. 8 additional FAQ topics are suggested in the notes file.

---

## Open questions for Dan

New questions added this session (see also `prework/questions-for-dan.md` for Q1–Q10):

| # | Question | From |
|---|---|---|
| Q-DD1 | Do `new-stock-lite.json` / `new-stock-quotes.json` / `new-offers.json` feed any public page, or are they internal only? | P3 data dictionary |
| Q-DD2 | Is `stock-support/sheet.json` internal only, or will it ever be customer-facing? (If customer-facing: compliance review needed.) | P3 |
| Q-DD3 | What is the `ladder` field in `sold-archive.json`? (`{maxdep, price, reg, valid_to, steps:[{apr, c, ch, d, f, m, term}]}`) | P3 |
| Q-DD4 | Is `swipe-drive/` part of One World scope this week, or deferred? | P3 |
| Q-DNS1 | Is email active on `@dan-sells.co.uk`? Who is the email provider? | P10 DNS |
| Q-DNS2 | Does GoDaddy currently manage the nameservers, or has this moved? | P10 DNS |
| Q-DNS3 | Is there a `www.dan-sells.co.uk` redirect in place and does it need to stay? | P10 DNS |
| Q-DNS4 | Will the domain remain `dan-sells.co.uk` post-One World, or will `dansellscars.co.uk` become primary? | P10 DNS |
| Q-AST1 | Is Astro already partially set up in a branch? (`astro.config.*` and Astro folder are on the protected files list.) | P14 Astro |
| Q-AST2 | Will the site stay pure HTML/JS or will One World add UI framework components? | P14 Astro |
| Q-AST3 | What's the plan for `vid-dan.mp4`? (YouTube, compressed MP4, Cloudflare Stream?) | P14 / P8 |
| Q-AST4 | Will legacy pages (ap1-ap6, ev-step1-7, etc.) be migrated, archived, or deleted? | P14 Astro |

---

## Per-PR summaries

### PR #69 — P7 to P14 (`claude/prework-p7-to-p14`)

**P7 Accessibility** (`a11y-stock-and-home.md`): 6 issues. High: footer h2→h4 skip + h3 reversal (both pages), filter facets need fieldset/legend (stock.html). Medium: no skip-to-content link, form success has no aria-live. Low: lang="en" should be en-GB. Good list (do not change): aria-pressed, sort select label, dialog, aria-live region, touch targets all correct.

**P8 Performance** (`performance-baseline.md` + `run-lighthouse.mjs`): Static analysis confirms 49 MB video blocker, 3 render-blocking scripts, 2 CLS risks. Live Lighthouse blocked by cloud network; `run-lighthouse.mjs` ready to run from Dan's machine (3×/page, writes median JSON to `prework/lighthouse/`).

**P9 Smoke tests** (`smoke-test-checklist.md` + `smoke-test.mjs`): 30 automated checks. Node.js, no dependencies, runs with `node prework/smoke-test.mjs [base-url]`. Critical checks include: 200 on all key pages, JSON data valid, finance rep example on stock.html, Supabase reachable, no noindex on live pages.

**P10 DNS** (`dns-snapshot.md`): Template + 8-step cutover runbook. Pre-conditions checklist, roll-back procedure, Cloudflare post-cutover settings, Worker CORS origins note. Record values need GoDaddy export.

**P11 Supabase** (`supabase-free-tier.md`): pg_cron keep-alive at 10:15 UTC documented. Verification SQL + setup SQL. Build-week risk notes. What breaks on pause (stock list is NOT affected — it's static).

**P12 Backup** (`backup-checklist.md`): 7-section checklist (repo, DB dump, px storage, Worker config, DNS, GitHub Actions secrets, data freshness). Roll-back playbook with time estimates. GDPR reminder on Supabase dump.

**P13 Revvy FAQ** (`revvy-faq.json` + `revvy-faq-notes.md`): 20 Q&A entries, tone guidance, FCA compliance rules, out-of-scope list. 2 integration patterns with starter system prompt. 8 suggested additions. Dan's review required.

**P14 Astro readiness** (`astro-readiness.md`): 161 HTML files, no Astro on main. Recommendation: yes to Astro, phased. Port 15 core pages in build week; per-car pages via dynamic routing. `vid-dan.mp4` is the only hard blocker.

---

## Confirmation

- [x] No secrets in any file
- [x] Nothing pushed to main, merged, deployed, or changed in DNS/Cloudflare/Supabase/GoDaddy
- [x] None of the files in section 2.2 edited
- [x] All outputs in `prework/` on named branches
- [x] All PRs titled "DO NOT MERGE – for Grok: …" and marked as draft
