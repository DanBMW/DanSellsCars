# Handover to Grok — One World pre-work

Updated: 2 December 2026, 23:00 Europe/London · Author: Claude

---

## Summary

Pre-work for the One World build (w/c 7 Dec 2026). Claude produced research documents, inventories, specs and copy. All outputs are in `prework/` on this branch (`claude/prework-site-inventory`). No files in section 2.2 were touched. Nothing was pushed to `main`, merged, or deployed.

---

## Items done

| ID | Item | Output file(s) | Status | Notes |
|----|------|----------------|--------|-------|
| P1 | Site inventory | `prework/site-inventory.csv`, `prework/site-inventory-summary.md` | done | 161 HTML files, 2,336 tracked files total; 154 live (200), 7 partials return 404 (expected) |
| P15 | Questions for Dan | `prework/questions-for-dan.md` | done | 10 questions seeded; needs Dan's answers before 7 Dec |
| P2 | Redirect map | — | pending | |
| P3 | Data dictionary | — | pending | |
| P4 | Workflow and build-minute inventory | — | pending | |
| P5 | Per-car page content pack | — | pending | |
| P6 | FCA-safe finance wording templates | — | pending | |
| P7 | stock.html accessibility fix list | — | pending | |
| P8 | Performance baseline | — | pending | |
| P9 | Smoke-test checklist | — | pending | |
| P10 | DNS snapshot + runbook | — | pending | |
| P11 | Supabase free-tier keep-alive | — | pending | |
| P12 | Backup checklist | — | pending | |
| P13 | Revvy FAQ knowledge base | — | pending | |
| P14 | Astro migration readiness | — | pending | |

---

## Key findings Grok must know before Monday

1. **`video/premiere.mp4` is 49 MB** — exceeds Cloudflare Workers' 25 MiB per-file limit. It must go into `.assetsignore` or be moved to external hosting before the Cloudflare deploy on Thursday. Dan has been asked (Q8 in `questions-for-dan.md`).

2. **53 redirect stubs** still live in the repo root (old funnel step pages: `step1`–`step8`, `ev-step1`–`ev-step7`, `ap1`–`ap6`, `sq1`–`sq7`, expired offer pages). All return HTTP 200 and redirect onward via JS. After Cloudflare `_redirects`, these stubs can become proper 301s.

3. **`sitemap.xml` currently lists 26 URLs** including old funnel step pages (which are redirect stubs). The sitemap was cleaned to 10 URLs in a previous session but then reverted. It needs cleaning again — the redirect stubs should not be in the sitemap.

4. **`partials/` files return 404** (expected): `header.html`, `header2.html`, `drawer.html`, `drawer2.html`, `footer.html`, `footer2.html`, `legal2.html`. They are injected by `build.js` and not served as stand-alone URLs.

5. **`bluemango/` and `silk-house/` are third-party proposals** in the repo. They should be in `.assetsignore` to stay off the public Cloudflare site.

6. **`finance-posts/*.build.html`** — 8 auto-generated HTML files. All noindex. Should also be in `.assetsignore`.

7. **Total files: 2,336** — within Cloudflare's 20,000-file limit.

---

## Risks / things that could break the site

- The 49 MB video file will block a Cloudflare deploy if not excluded. This is a hard blocker for Thursday.
- Commit volume is ~1,230/month (~40/day). With Cloudflare Workers Builds at ~1–3 min/build, this could use 1,200–3,600 build minutes/month against a 3,000 free-tier cap. P4 (workflow inventory) will quantify this and propose batching.
- Supabase plan tier is UNKNOWN (assumed Free). Free projects pause after 1 week of inactivity. The pg_cron job at 10:15 UTC is the main keep-alive — but if that ever skips, the project pauses.

---

## Draft PRs (DO NOT MERGE)

| Branch | PR link | Files | Purpose |
|--------|---------|-------|---------|
| `claude/prework-site-inventory` | _(to be opened)_ | `prework/site-inventory.csv`, `prework/site-inventory-summary.md`, `prework/questions-for-dan.md`, `prework/handover-to-grok.md` | P1, P15, handover |

---

## Blockers and what is needed from Dan

- Q3: Supabase plan tier (affects P11 design)
- Q8: Where to host `video/premiere.mp4` (hard blocker for Cloudflare deploy)
- Q6: Reg in URL vs slug (affects P5 car-page content)
- Q1: FMB redirect vs keep alive (affects Tuesday's build plan)

---

## Unknowns (not verified)

- Supabase plan tier (confirmed: UNKNOWN — needs Dan's dashboard)
- GA4 and Formspree configurations (read-only lookup didn't retrieve; no login)
- Cloudflare Workers AI free-tier availability in Dan's account
- Whether `@website` Grok bot is currently running any writes to the files Claude shouldn't touch

---

## Files touched in the repo

| Branch | Files added |
|--------|-------------|
| `claude/prework-site-inventory` | `prework/site-inventory.csv` (new), `prework/site-inventory-summary.md` (new), `prework/questions-for-dan.md` (new), `prework/handover-to-grok.md` (new) |

No files in section 2.2 were edited. Nothing pushed to `main`.

---

## Confirmation

- [x] No secrets in any file
- [x] Nothing pushed to main, merged, deployed, or changed in DNS/Cloudflare/Supabase/GoDaddy
- [x] None of the files in section 2.2 edited
