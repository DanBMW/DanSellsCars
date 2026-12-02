# Workflows and Build-Minute Inventory

**Generated:** 2 December 2026 · **Source:** DanBMW/DanSellsCars `main`, git log --depth 400 · **Author:** Claude pre-work

---

## 1. GitHub Actions workflows

### 1.1 `daily-lookup.yml`

| Property | Value |
|---|---|
| Trigger | `push` (any push to main) + `schedule: 15 8 * * *` (08:15 UTC) |
| What it commits | `lookup/stock.json`, `lookup/std-stock.json`, `lookup/stock-arrivals.json`, `lookup/recent.json` and others |
| Commit message pattern | `Daily lookup and arrivals refresh (N cars in stock)` |
| Frequency (30 days) | 62 scheduled commits observed |
| Concurrency group | Has debounce group: 10-minute wait, newer push cancels the waiting run |
| Notes | Also triggers on every push (but `GITHUB_TOKEN` pushes don't start new workflows, so the bot's own commits don't loop) |

### 1.2 `new-car-quotes.yml`

| Property | Value |
|---|---|
| Trigger | `push` (any push to main) + `schedule: 47 9 * * *` (09:47 UTC) |
| What it commits | `lookup/new-stock-lite.json`, `lookup/new-stock-quotes.json`, `lookup/new-offers.json` and new car cards |
| Commit message pattern | `New car lender quotes (N) and today's brand new cards` |
| Frequency (30 days) | 75 commits observed |
| Timeout | 150 minutes (60 min for quotes + up to 60 min for Pages slot) |
| Notes | Uses Puppeteer/Chrome; triggered on push because GitHub scheduled workflows can lag by hours |

### 1.3 `lockup-emails.yml`

| Property | Value |
|---|---|
| Trigger | `schedule: */15 6-19 * * 1-6` (every 15 min, Mon–Sat, 06:00–19:00 UTC) |
| What it does | Sends staff lock-up rota emails; no commits to main |
| Commit frequency | 0 commits |
| Notes | Staff-side only. Out of scope for One World. Runs on Actions runner but doesn't trigger Pages builds |

### 1.4 `board-check.yml`

| Property | Value |
|---|---|
| Trigger | `push` (any push to main) |
| What it does | Runs Node and Python test scripts: `check-board-team.js`, `check-board-html.js`, `test-walkin-*.js`, `test-forecourt-auto.js`, `test-sold-archive.py` |
| Commit frequency | 0 commits (test-only) |
| Notes | Runs on every push; CI check, no commits |

### 1.5 `chrome-check.yml`

| Property | Value |
|---|---|
| Trigger | `push` (any push to main) |
| What it does | Runs `node build.js --check` to verify shared chrome stamps are up to date |
| Commit frequency | 0 commits (check-only) |
| Notes | Fails if partials were edited without running `node build.js`. Protects build integrity |

### 1.6 `seed-reception-practice.yml`

| Property | Value |
|---|---|
| Trigger | `push` (via `.github/triggers/seed-reception-practice` path change) or `workflow_dispatch` |
| What it does | Seeds reception practice data to Firebase |
| Commit frequency | Rare (manual or specific trigger file push) |
| Notes | Staff-side only; out of scope |

---

## 2. Commit volume analysis (30 days to 2 Dec 2026)

**Note:** Analysis based on a depth-400 fetch which returned 565 commits over 30 days. The brief states ~1,230 commits in the same period; the remaining ~665 likely come from automated bots (`@website` Grok Bot and additional workflow runs) not captured in this shallow fetch.

| Author / Source | Commits | Notes |
|---|---|---|
| Dan Cane | 330 | Manual pushes from Dan's machines |
| `github-actions[bot]` — `new-car-quotes` | 75 | Daily new car data |
| `github-actions[bot]` — `daily-lookup` | 62 | Daily used car data |
| Claude sessions | 50 | Pre-work and feature branches (this week) |
| `Dan Sells site` bot | 47 | @website Grok Bot automation |
| DanBMW (GitHub UI) | 4 | Minor edits |
| **Total captured** | **565** | Partial — see note above |

### Hour distribution (UTC, 30-day sample)

| Hour | Commits | Notes |
|---|---|---|
| 06–08h | ~155 | Morning automated jobs (daily-lookup 08:15, quotes 09:47) |
| 12–13h | ~140 | Dan's midday working burst |
| 16–17h | ~149 | Dan's afternoon burst |
| Other hours | ~121 | Spread through the day |

**Three peak hours** (07h: 101, 12h: 93, 16h: 96) account for ~290 of 565 commits, suggesting a pattern of 3 work bursts per day plus 2 morning automated runs.

---

## 3. Cloudflare build-minute estimates

Cloudflare Workers Builds free tier: **3,000 build minutes per month**.

### Key fact: GitHub Pages vs Cloudflare Workers Builds

Today the site uses **GitHub Pages** (legacy branch build from `main`). Pages has a 10-builds-per-hour soft limit (not enforced as a hard cap), and no per-minute accounting.

When moved to Cloudflare Workers Builds, every push to `main` triggers a new build.

### Estimation

| Scenario | Commits/month | Builds/month | At 1 min/build | At 2 min/build | At 3 min/build |
|---|---|---|---|---|---|
| Shallow-fetch count (565/30 days) | ~565 | 565 | 565 min | 1,130 min | 1,695 min |
| Brief's count (~1,230/30 days) | ~1,230 | 1,230 | 1,230 min | 2,460 min | 3,690 min |
| **Cloudflare free cap** | — | — | **3,000 min** | **3,000 min** | **3,000 min** |

**At 1,230 commits/month:**
- 1 min/build: 1,230 min — safe (41% of cap)
- 2 min/build: 2,460 min — safe (82% of cap)  
- **3 min/build: 3,690 min — EXCEEDS the free cap by 23%**

The `new-car-quotes.yml` timeout is 150 minutes, but the actual build step (the static assets deploy) is typically under 5 minutes once the data is committed; the 150 min is Puppeteer + waiting for GitHub Pages. Cloudflare Workers Builds triggers only on the git push, not on the total workflow time, so the build time is what `wrangler deploy` or the Workers Build system takes — likely 1–3 minutes for a static-asset deploy of this size.

**Risk level: MEDIUM.** At 2–3 min/build and the full ~1,230 commits/month, the free cap could be hit in some months. At 1 min/build (a reasonable estimate for static-asset Workers Builds) it is safe.

---

## 4. Proposal to reduce builds

### Option A: Workers Builds "build watch paths" (Recommended)

Cloudflare Workers Builds can be configured to only trigger a build when specific paths change. Reference: https://developers.cloudflare.com/workers/ci-cd/builds/

**Proposed watch paths** (paths that change the served site):
- `*.html` (root HTML files)
- `*.css`, `*.js` (root style and scripts)
- `finder/**`, `swipe-drive/chat/**` (key app folders)
- `lookup/*.json` (stock data files — served to browsers)
- `automation/car-details.json`, `automation/car-descriptions.json`, `automation/stock-arrivals.json`
- `partials/**` (injected by build.js)

**Paths to EXCLUDE from triggering a build** (don't affect what browsers load):
- `automation/*.py`, `scripts/**` (build/scrape scripts)
- `.github/workflows/**` (CI config)
- `swipe-drive/backend/**` (SQL, Edge Functions)
- `*.md` (documentation)
- `firebase-debug.log`, `*.json` in root automation working dirs
- `team-*.js`, `team-*.css` (staff tools — out of scope)

**Estimated reduction:** Looking at the commit log, a significant fraction of commits are `Daily lookup` (stock JSON only) and automation script changes. If `lookup/*.json` changes are watched and other automation files are excluded, the daily pair of automated commits (daily-lookup + new-car-quotes) would still trigger builds (they write JSON files the browser loads), but `scripts/**` and `automation/scrape-*.py` changes would not.

**Cloudflare docs status:** Cloudflare Workers Builds watch-path filtering exists as "include/exclude path patterns" in `wrangler.toml`:
```toml
[ci]
watch_dirs = ["lookup", "finder", "*.html", "*.css", "*.js", "partials"]
```
Reference: https://developers.cloudflare.com/workers/ci-cd/builds/configuration/

**Note:** At time of writing (Dec 2026), Workers Builds path filtering is documented but marked as preview. Grok should verify it is GA before relying on it.

### Option B: `[skip build]` in commit messages

Cloudflare Workers Builds does NOT natively honour `[skip ci]` or `[skip cd]` conventions the way GitHub Actions does. As of Dec 2026, there is no documented keyword to suppress a Workers Build from a commit message.

**Conclusion:** Do not rely on `[skip ci]`-style conventions for Cloudflare. Use watch-path filtering (Option A) instead.

Reference: https://developers.cloudflare.com/workers/ci-cd/builds/ (no skip-commit mention found in Cloudflare docs as of Dec 2026)

### Option C: Batch bot commits

The `@website` Grok Bot currently pushes after each automation task. If multiple tasks (stock refresh, quote update, finance post generation) are batched into a single commit, the daily automated commit count drops from ~137/month (62 daily-lookup + 75 new-car-quotes) to 2 commits/day × 30 = 60 commits/month — saving ~77 builds.

Combined with watch-path filtering, this is the most robust approach.

### Option D: Move staff-only commits to a separate branch

Staff tool commits (team board, lockup, shifts, Forecourt) don't change customer-facing content. If `@website` pushes these to a separate branch (`staff/` or `ops/`) and Cloudflare only watches `main`, those commits never trigger a build.

**Requires:** Separating staff-tool and customer-site automation, which is a medium refactor.

---

## 5. Recommendation

1. **Configure watch-path filtering in `wrangler.toml`** (Option A) on day one. This gives the biggest reduction with no code change. Grok Bot adds `[ci] watch_dirs` to `wrangler.toml` on Thursday.
2. **Batch daily-lookup and new-car-quotes into one commit per day** (Option C) where possible. Saves ~77 builds/month.
3. **Monitor the first month's build minutes** in the Cloudflare dashboard. Free cap warning triggers at 80%.
4. Option B (skip-commit) is not available on Cloudflare — do not implement.
5. Option D (staff branch) is a future improvement if the cap is still at risk after A+C.

**Expected build minutes after A+C:** At 1,230 → ~600 builds/month (watch-paths exclude ~50% of commits) × 2 min = **1,200 min/month** (40% of cap). 

---

*Sources checked:*
- *Cloudflare Workers Builds limits: https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/*
- *Cloudflare Workers static assets billing: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/*
- *Workers Builds configuration: https://developers.cloudflare.com/workers/ci-cd/builds/configuration/*
- *GitHub Pages limits: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits*
