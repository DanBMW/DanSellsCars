# Questions for Dan — One World pre-work

_Added by Claude as pre-work is completed. Dan answers before Grok Bot builds (w/c 7 Dec 2026)._

---

## From the brief (section 3.P15)

| # | Question | Why it matters | Options | Default if no answer |
|---|---|---|---|---|
| Q1 | Should `find-my-bmw.html`'s contact gate survive inside the Finder, or should the page redirect to the Finder? | Affects Tuesday's PR (8 Dec): nav, drawer and tiles point to /finder/; FMB may become a redirect or stay separate. | (a) Redirect /find-my-bmw.html to /finder/ — simpler, one entry point. (b) Keep FMB live with its own contact gate, remove from main menu but keep the URL. | Keep FMB live (b) — fewer changes to verify |
| Q2 | Confirm the three defaults in section 1.2: (a) customer side first, (b) move hosting to Cloudflare Free, (c) AI Revvy stays on free tier only or falls back to rule-based. | Grok's build plan is based on these defaults. If any changes, Monday's scope changes. | Confirm as written, or override any of the three. | Defaults confirmed |
| Q3 | Which Supabase plan is the project on? | Free projects pause after 1 week of inactivity; Pro has automatic backups. The right keep-alive strategy depends on the plan tier. | (a) Free tier — Claude will design the keep-alive Action accordingly. (b) Pro tier — no pause risk; may skip keep-alive Action. | UNKNOWN — marked in P11 output |
| Q4 | Is `stock-support.html` staying internal (noindex), or will it ever be shown to customers? | If customers ever see it, compliance needs a representative finance example for every monthly figure. | (a) Internal only, noindex forever. (b) Will be customer-facing — compliance review needed before it goes live. | Internal only (a) |
| Q5 | Should sold-car pages redirect to similar cars, or show a "sold" message for N days? | Affects how `scripts/build-car-pages.mjs` handles removed registrations. | (a) Redirect to /finder/ with similar-car search pre-filled. (b) Show "this car has sold — here are similar ones" for 30 days, then 404. | Option (b) — 30-day sold message |
| Q6 | Can a registration number appear in the URL (`/cars/AB12CDE/`), or should a slug be used instead? | Privacy: a reg number can be used to look up the keeper's address. Brand: clean slugs may look better. | (a) Use reg in URL (`/cars/AB12CDE/`) — simpler, no slug generation needed. (b) Use a slug (`/cars/2023-bmw-x3-xdrive-m-sport/`) — cleaner but needs de-duplication logic. | Use reg in URL (a) — consistent with Finder |

---

## From P1 (site inventory)

| # | Question | Why it matters | Options | Default if no answer |
|---|---|---|---|---|
| Q7 | `alerts.html` (stock alert signup, noindex=no) has 0 inbound links — is it meant to be customer-facing? | If yes, it needs to be in the sitemap and have an inbound link from the homepage or Finder. | (a) Customer-facing — add to nav/sitemap. (b) Internal only — add noindex. | Treat as internal until confirmed |
| Q8 | `video/premiere.mp4` is 49 MB, which exceeds Cloudflare Workers' 25 MiB per-file limit. Where should it be hosted? | The file cannot be deployed to Cloudflare as-is. It must be excluded or moved. | (a) Compress to < 25 MiB with ffmpeg. (b) Move to YouTube/Vimeo and embed. (c) Remove from repo if no longer used. | Dan decides — file cannot go to Cloudflare as-is |
| Q9 | `bluemango/` and `silk-house/` are third-party proposals served from the repo. Are they still needed? | They should be in `.assetsignore` to keep them off the public Cloudflare site. | (a) Still needed — keep in repo, add to `.assetsignore`. (b) No longer needed — delete from repo. | Add to `.assetsignore`; don't delete without confirmation |
| Q10 | `current-opportunities.html` (noindex=no, 31 inbound links) — is this for customers or internal only? | Currently indexed by search engines. If it has finance figures, compliance review may be needed. | (a) Customer-facing — ensure it has a representative example for each monthly figure. (b) Internal — add noindex. | UNKNOWN — Dan to confirm |

---

## From P3 (data dictionary)

| # | Question | Why it matters |
|---|---|---|
| Q-DD1 | Do `new-stock-lite.json` / `new-stock-quotes.json` / `new-offers.json` feed any public page, or are they internal only? | Determines whether these files need public accessibility/security consideration |
| Q-DD2 | Is `stock-support/sheet.json` internal only, or will it ever be customer-facing? | If customer-facing: every monthly figure needs a rep example (FCA compliance) |
| Q-DD3 | What is the `ladder` field in `sold-archive.json`? (`{maxdep, price, reg, valid_to, steps:[{apr, c, ch, d, f, m, term}]}`) | Understanding this affects how sold car history is displayed |
| Q-DD4 | Is `swipe-drive/` part of One World scope this week, or deferred? | Affects how much Supabase schema work Grok needs to plan for |

---

## From P10 (DNS)

| # | Question | Why it matters |
|---|---|---|
| Q-DNS1 | Is email active on `@dan-sells.co.uk`? Who is the email provider? | MX records must be preserved exactly during the nameserver move |
| Q-DNS2 | Does GoDaddy currently manage the nameservers, or has this moved elsewhere? | Affects where the nameserver change happens |
| Q-DNS3 | Is there a `www.dan-sells.co.uk` redirect in place and does it need to stay? | Affects the CNAME/redirect rule in Cloudflare post-migration |
| Q-DNS4 | Will the domain remain `dan-sells.co.uk` post-One World, or will `dansellscars.co.uk` become primary? | Several planning docs use `dansellscars.co.uk` but the CNAME file and all site references use `dan-sells.co.uk` |

---

## From P14 (Astro readiness)

| # | Question | Why it matters |
|---|---|---|
| Q-AST1 | Is Astro already partially set up in a branch? (The brief's protected file list mentions `astro.config.*` and an Astro folder.) | If Astro is already started, Grok builds on it rather than starting fresh |
| Q-AST2 | Will the site stay pure HTML/JS or will One World add UI framework components (React, Vue, Svelte)? | Affects Astro island strategy |
| Q-AST3 | What's the plan for `vid-dan.mp4`? (Hard blocker — 49 MB > 25 MiB Cloudflare per-file limit) | Must be resolved before migration day |
| Q-AST4 | Will legacy pages (ap1-ap6, ev-step1-7, Forecourt.html, etc.) be migrated, archived, or deleted? | Affects how much work Grok needs to do on the 161 existing HTML files |

---

_Last updated: 2 December 2026 by Claude (pre-work sessions). Add answers as a comment or reply before 7 December._
