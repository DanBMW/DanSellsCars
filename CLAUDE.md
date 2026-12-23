# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

The website for **dan-sells.co.uk** (see `CNAME`) — a personal lead-generation
site for Dan, a BMW sales executive. It is a flat collection of static pages in
the repo root; there is **no build step, no framework, no package.json**. Edit
the HTML/CSS/JS directly and push.

## Tech stack

- **Static HTML + CSS + vanilla JS**, hosted on **GitHub Pages** from the repo
  root. Most styling and scripting is inline per page; shared assets are
  `style.css`, `funnel.css`, `funnel-ui.js`, `ev-funnel-ui.js`, `vip-ui.js`,
  `vip.css`, `contact.js`, `disclaimer.js`, `scroll-hint.js`.
- **Firebase Realtime Database + Storage** (project `forecourt-1b6bc`,
  `europe-west1`) is the backend for the forms that persist data:
  `Forecourt.html`, the `forecourt-frenzy*.html` games, and
  `team-board.html`. (The customer signing pages - combined-form,
  rav-form, commission-disclosure and their download pages - were removed in
  October 2026; their records were backed up for Dan and deleted, and the
  rules no longer allow `disclosures/` or `rav_forms/`.) Rules
  live in `database.rules.json` and `storage.rules` (deployed via
  `firebase.json`) — keep them in sync with any new DB paths. Writes need a
  Firebase sign-in: "staff" paths (board control, admin, profit deals) need a Google account listed under `/staff/<uid>`;
  colleague paths (mug shot, newcar, forecourt, the board's own stockwatch and
  pairing writes) take the quiet anonymous sign-in from `staff-auth.js`. Storage is
  unused and fully locked. Test rule changes with
  `scripts/test-firebase-rules.mjs`; setup and limits are in `SECURITY-STAFF.md`.
- **Cloudflare Worker** — `worker.js` is the source of the worker deployed at
  `https://vehicleproxy.danielcane1992.workers.dev`. It holds the API secrets
  and proxies, selected by a `?target=` query param:
  - `dvla-lookup` — DVLA Vehicle Enquiry Service (reg → make/model/tax/MOT)
  - `vehicle-lookup` — DVSA MOT History API
  - `market-start` / `market-poll` — AutoTrader market-price scrape via an
    Apify actor (`Ca7tBqNduWgy2A2pq`)

  Editing `worker.js` in this repo does **not** deploy it — it must be
  re-deployed to Cloudflare manually. Pages that call the worker include
  `tradevalue.html`, `step5.html`, `sq1.html`, `sq3.html`, `ap1.html`,
  `ev-step4.html`, `ev.html`, `vip4.html`, `price-it.js` (the game's "Find my car": reg fills make/model/year/fuel and estimates mileage from the last MOT reading plus the car's own yearly rate; the reg is never written to Firebase, only into the Formspree offer email).

## Site structure: the funnels

The site is organised as multi-page funnels. Each funnel stores answers in
`sessionStorage` as the visitor advances, then submits everything in one go on
the final step.

| Pages | Funnel |
|---|---|
| `find-my-bmw.html` (+ `fmb.js`, `fmb.css`, `stock-core.js`) | **"Find my BMW" v2**, rebuilt 1 October 2026. One page: intro, nine tap only questions (new or approved used, life, shape, fuel, budget, extras, colour, part exchange Yes/No/Maybe, timing; one per screen, `#qi`, `#q1`..`#q7`, `#qp` in the URL, Back and browser back work), a short honest matching moment, then the results behind a **hard contact gate**. Matches are computed in JS memory; until a Formspree submission succeeds the page renders only the persona, the match count and three blurred skeleton cards (no regs, prices, models, images or links in the DOM). The gate (`#fmbGate`, a bottom sheet on mobile, a centred modal on desktop; main is `inert`, focus is trapped, Esc collapses it to a peek bar but never unlocks) asks for name, mobile and email, all required. Success unlocks the real cards, unless part exchange is Yes: then the PX steps (reg, mileage, service history, finance, keys required; condition notes optional; photos via a WhatsApp button, never blocking) must be sent in a second submission first. For Maybe the PX steps are offered and skippable. A failed submission keeps the gate and shows Try again plus WhatsApp. "Rather just WhatsApp me" messages Dan with the answers (no cars) and does **not** unlock. Unlock persists in `localStorage.fmbV2` (answers kept 7 days); `sessionStorage.fmbSent`/`fmbPxSent` stop a second submission. New or either buyers see "I'll come back to you with new car options" above a couple of used cars. **No stock counts anywhere in the questions** (Dan, 8 October: "the customers choices should be theirs, not led by our stock"): no counts on tiles or chips, no "X cars match" bar, no forecourt total on the intro, no stock led nudges, and the colour tiles are a fixed list rather than the forecourt's colours by popularity. Matching still reads the same files stock.html reads. Results are never zero: a fallback ladder (group stock, budget +10%, neighbouring fuels, neighbouring shapes, drop 7 seats, then anything in budget or the newest) widens one step at a time and says on screen what it widened. Monthly figures only with the lender's full representative example (the MBG.html display); no quote says "Ask for a quote". "See all matches" deep links to stock.html with the hard filters plus `from=fmb`. Pre answers from `?life=&body=&fuel=`. `window.fmbDebug` exposes the state for tests. The page uses disclaimer.js in **inline mode** (`<html data-dsc="inline">`): no modal over question 1, the full wording renders into `[data-dsc-slot]` on the results screen. `step1.html`..`step8.html`, `step1b`, `step4b/c/m`, `step5b` and `start.html` are now redirect stubs to `find-my-bmw.html` (offers.html pattern, query string kept). `thankyou.html`, `wait.html` and `stock-match.js` are left in place for old links; nothing new posts to them. |
| **Second round, 30 October 2026**, on the same pages. (1) **Personal PINs**: `team.html` offers Google or work email plus a six digit PIN, which is a Firebase email/password account (`team-backend.js` `signUpPin` / `signInPin` / `resetPin`). A new PIN sends a verification email, nothing else opens until it is verified, and Forgot my PIN emails a reset to the work address. Dan must enable Email/Password under Authentication, Sign-in method. (2) **Management**: Nathan, Will and Sergio are management because they are on the lockup managers list (`team-identity.js`, and `shifts/managers` is now only for extra managers). **Dan is always admin** as the creator: `auth.token.email == daniel.cane@hedinautomotive.co.uk` with a verified email counts as admin in the rules as well as the staff list. (3) **Leave**: annual leave cannot be booked here. A leave request needs its Ciphr reference (`ciphr`, max 40) and a tick that it is approved on Ciphr (`shifts-rota.js` refuses it without the reference). It is recorded for a manager to confirm, not approved by the system. (4) **Handover**: Chloe and Molly, one of them in on every open day (Monday to Saturday, not bank holidays). It is part of the day's minimum, so approvals need an override as for staff, and requests show a warning but are not stopped. (5) **Android shell**: bottom navigation, a floating New button that opens a list of what to ask for, and bottom sheets, on the calendar and home page. (6) **One Monday email**: `scripts/lockup-rota-mail.js` puts a who-is-in-this-week section (Monday to Saturday, notes on each absence, shorts flagged) above the lockup rota, from the same rules as the calendar. Other notifications still go separately. Tests: `scripts/test-rota-mail.js`, `scripts/test-shifts.js`, the rules suites, and `scripts/test-team-ui.js` (100 checks). |
| `team.html` (+ `team-home.js`, `team-session.js`, `team-identity.js`, `team-backend.js`, `team.css`), `team-admin.html` (+ `team-admin.js`) | **Team home and admin panel**, added 30 October 2026. One Google sign in across the team systems: `team-session.js` is the single session every page asks (signed in? which person? may manage?), and `team-identity.js` holds the rules (verified `@hedinautomotive.co.uk` only; linked to a person on the lockup team or managers list by email, then remembered at `shifts/links/<uid>`; admin = `staff/<uid>`; manager = admin or `shifts/managers/<personId>`). The home page shows Lockup (tonight and whether signed), Forecourt checks, the Team board, the Team calendar (today, your next seven days, what is waiting on you) and Team admin for admins. The admin panel edits people (`lockup/config/team` and `managers`, validated by `TeamIdentity.validPerson`), managers, access (unlinks), test mode, and shows the audit log; managers see it read only. Lockup, Forecourt and the team board now let a signed in manager straight in; everyone else is sent to `team.html?next=<page>` to sign in and comes back to the page if they are a manager (the shared manager PIN is no longer asked for on those pages, though `staff-gate.js` still holds it for other gates). Colleague sign off and the TV stay open as before. `noindex`, `Disallow` in `robots.txt`. Tests: `node scripts/test-team.js`, and `node scripts/test-team-ui.js` (the real pages in headless Chromium against `scripts/ui-stubs/`, an in-memory Firebase). Not yet enforced by the rules: lockup config and board writes still accept any sign in, so only the UI keeps non-managers out of those screens. |
| `lockup.html` (+ `lockup-rota.js`, `scripts/lockup-mail.js`) | **Lockup rota and sign off**, added 14 October 2026. **Two people a night** Mon to Fri (Dan, 14 Oct): `weeks/<wk>/days/<dow>` is an array of two ids, `v:2`; a stored week with single string entries is regenerated by the page and the mail script. Either rostered person starts; at sign off the signer picks who was there (`presentIds`) and a second person may add `signature2`. **Time off** (14 Oct): `lockup/absences` (absent or holiday, booked/approved/cancelled; `SEED_ABSENCES` in lockup-rota.js are written once, e.g. Carl off Fri 16 Oct), `applyAbsences` replaces only the absent person on today and later unsigned nights (fewest nights, not off, not away, not the night before or after if possible). "Arrange cover" swaps in an agreed colleague and logs to `lockup/changes`. A 6:05pm nudge (5:05pm Sat, escalation 5:30pm Sat via `R.nudgeAt/escalateAt`; showroom closes 5pm Saturday) (`mail/<date>/nudge`) goes to tonight's people if unsigned, only before 6:30pm and never in the same run as the 5pm reminder. Every one queues `lockup/notify/<id>` (create only) which the mail script emails to managers and marks `sent`. Public two week rota on the page, no PIN. **Shared progress** (14 Oct): each tick, note and photo is written to `<root>/progress/<date>/items/<id>` with `by`, `byName`, `ts`; both phones listen, newest `ts` wins, localStorage draft is the offline fallback; rules lock progress once `records/<date>` exists. `?sandbox=1` makes one browser use `lockupTest/` without flipping the global flag. **Test mode** (14 Oct, for the demo): `lockup/config/testMode` (missing = ON). While on, lockup.html, the board strip and the mail script use `lockupTest/` (same shape, deletable; managers can wipe it), staff emails go to daniel.cane@, manager emails only to nathan.jobson@, subjects start [TEST], orange TEST MODE banner. Real `lockup/` is untouched, so its seeds (Carl off Fri 16 Oct) only land once real mode starts. Phone first: tonight's rostered person (or "someone else is covering"), big tick cards for the checklist, optional note and photo per item, "Can't do it" needs a note, then a drawn signature. Records go to `lockup/records/<date>/<pushId>` and the rules make them **append only** (no edit, no delete; `ts` must be the server time). `lockup/status/<date>` drives the strip on `team-board.html` (amber from 5pm, 4pm Saturday; green when signed; red after 6:30pm). Rota: Mon to Fri generated per ISO week by `lockup-rota.js` (seeded shuffle, fewest lockups first, never on a day off, never two nights running) and stored in `lockup/weeks/<YYYY-Www>`; Saturday is managers, Sunday and UK bank holidays closed. Manager screen behind the `manager` PIN: rota swaps and reshuffle, history with filters, CSV and print to PDF, team, managers, checklist and closed days. No PIN to sign (Dan, 14 Oct). Emails: `scripts/lockup-mail.js` via the `lockup-emails` Action (Gmail SMTP, secrets GMAIL_USER, GMAIL_APP_PASSWORD, FIREBASE_SA); Dan adds the workflow file himself. `noindex`, robots Disallow, out of sitemap. |
| `shifts.html` (+ `shifts-app.js`, `shifts-rota.js`, `lockup-rota.js`) | **Shift and day-off calendar**, added 30 October 2026. Team only, `noindex`, `Disallow` in `robots.txt`, linked from nowhere public. **Sign in with a verified `@hedinautomotive.co.uk` Google account** (popup with the `hd` hint); the address must match a person on `lockup/config/team` or `managers`, and the person is linked once at `shifts/links/<uid>` (the rules check the email against the lockup config). **Managers** are people listed under `shifts/managers/<personId>`, set by Dan (`staff/<uid>`) on the Settings tab; Dan can always approve. **Six months at a glance**: a day grid (count against the minimum) and a who-is-in grid, both from one rules module. **Minimums** in `shifts/config` (weekdays 5, Saturday 7, bank holidays 4 from the sales team excluding `bhExclude` = Molly and Chloe, switches a week 1), changed by managers only. **Requests** in `shifts/requests`: holiday (needs a manager), absence (recorded at once, cover arranged, managers told if short), day off switch (give up a working day, work the usual day off instead in the same ISO week; always a manager's decision since 30 October, with warnings that never block sending), shift swap (a colleague accepts; through if staffing holds, otherwise a manager). A request that takes a day below its minimum needs a manager with an override and a reason. Managers can also add time off for someone, approved at once. **Bank holiday rota**: `shifts/bh/<date>`, filled by `bhPick` (fewest earlier bank holidays first, usual day off last, shuffle seeded by the date); a manager's saved rota is never overwritten by Fill. **Lockup integration**: approved time off and switches are written to `lockup/absences` (keys `sh_<requestId>_a|w`); a switch's day taken is kind `works` (added to `lockup-rota.js`: never away, free for cover, so `applyAbsences` and `replacement` can use it), then `applyAbsences` re-pairs the lockup weeks, logs `lockup/changes` and queues `lockup/notify`. Usual day off changes write `lockup/config/team/<id>/off`. Signed-off nights are never touched. **Test copy**: `lockup/config/testMode` picks `shiftsTest/` with `lockupTest/`, so the calendar never writes live data while lockup is in test mode. Rules: the `shifts` and `shiftsTest` sections of `database.rules.json` (keep them identical); `audit` is append only. Tests: `node scripts/test-shifts.js` (the rules), `scripts/test-shifts-rules.mjs` (the rules in the Firebase emulator, see the top of that file), and `scripts/test-lockup-slots.js` still covers the lockup rota the calendar relies on. Assumes the team's work email is a Google Workspace account; if it is Microsoft 365 the Google button will not sign anyone in and the provider needs changing. |
| `compare.html` (+ `compare-tray.js`, `automation/stock-sold.py`) | **Compare these cars**, added 16 October 2026 (Dan approved, max 4). Indexed like the stock pages (canonical, sitemap). `compare-tray.js` is loaded by stock.html and new-cars.html and is additive only: it appends a Compare tick to each `.sl-card` (key `u`+data-id) and `.nc-card` (key `n`+order number via `[data-quote]`) and shows a tray that lifts itself above `.ds-sticky` and `.dsc-bar`; a 5th car is refused with a toast. List in `localStorage.dscCompare`, card names and images in `dscCompareMeta`, nothing sent anywhere. compare.html mixes new and used (`?c=n123,u456` share link, WhatsApp prefill), Only differences toggle, best marks, Only this car has, a Dan says line built only from on screen figures, missing data reads Not listed, monthly only from the lender quote with the full representative example and broker text. **Sold for 7 days**: new from `lookup/new-stock.json` `removed` (removed_at within 7 days); used from `automation/stock-sold.json` written by `automation/stock-sold.py` (first_missing, runs_missing, `confirm_runs` 1, `keep_days` 30 since 18 November 2026 with the page reading `show_days` 7, refuses a snapshot under 60% of the last, a car that reappears is cleared). A car in a saved compare that is in neither file shows as sold from its saved meta,
**but only when the lists actually loaded** (`HAVEU`, `HAVEN`): `J()` returns an
empty object for a file it cannot fetch, so one dropped request used to make every
saved car read SOLD, "this one has found a new home". On 21 October LX26FWP showed
as sold while sitting on the forecourt at £66,000, with the snapshot, the sold
ledger, `lookup/` and Hedin's own listing all saying it was there. A failed fetch
is not a fact about a car. `J()` now retries once, and a car that cannot be placed
while the stock list is missing draws a neutral column saying so, with Try again,
and is kept out of the comparison, the picker and the similar list rather than
being called sold. Sold columns: SOLD badge, no price or finance, Find something similar (series, body, fuel, price, age, mileage across new and used). The ledger only stays fresh once the `Rebuild the sold ledger` step is in daily-lookup.yml (Dan adds workflow files himself); the page applies the 7 day window itself, so a stale file is harmless. |
| `which-bmw.html` (+ `which-bmw.js`, `which-bmw.css`) | **"Which BMW suits me" quiz**, added 2 October 2026 and cut down to **eight questions** on 3 October when Dan asked for it punchier. Deliberately **separate from Find my BMW**: that funnel asks what car you want and shows the stock that matches; this asks about your life and answers with a **model**. **The cut was measured, not argued.** Over 300 random briefs, changing one answer at a time moved the recommended car: who 99%, pace 70%, charge 58%, park 53%, load 53%, weekend 52%, attention 47%, mood 34%, love 20%, longrun 16%, age 9%, and **daily mileage 1%**. Benchmarks put the sweet spot at 5 to 8 questions with completion falling about 15% per question past 8, so everything under half was cut or merged. The daily mileage question had a needle gauge and was the only thing on the page that asked anybody to type, and it changed the answer once in a hundred runs: charging, mileage and long runs are now one tap (`life`), and the mileage that reaches Dan’s inbox is an **estimate from that answer**, labelled as one. Dan asked for the miles/minutes toggle originally, so do not put it back without re-running the measurement. **No keyboard anywhere in the quiz**, including budget: monthly and cash are chips and the deposit chips are the lender’s **own rungs** from `stock-finance-ladder.json`, so the payment is a figure BMW Financial Services gave for that car rather than one read off the line between two quotes. Keep `DEPOSITS` here and `RUNGS` in `stock-finance.py` in step. **Every option carries a line drawing** (`ICON`, inline SVG on currentColor so it inherits the accent; the pace question draws the same dial at five sweeps): images in answers are the biggest single lever on completion in the benchmarks. **A single-choice question draws no Next button**, because the tap already advances and a second control is a second decision. The finance wording is one line through the questions and expands to the full disclosure on the results screen, where the payments actually are. **"What your budget says" against "what your heart says"** stays: with a budget given the brief is ranked again with the money out and personality doubled, shown side by side with the difference in plain money, and the heart card appears **only** when that car is genuinely over budget or the labels would be untrue. Answers live in `localStorage.wbQuiz` for 7 days. Fires its own `wb_*` GA events, so it is deliberately absent from the `STEPS` map in `analytics.js`. **Sent by link only** (Dan’s ruling): `noindex`, `Disallow` in `robots.txt`, out of `sitemap.xml`, never linked from a public page. The page is styled as an **instrument cluster** rather than like the rest of the site: title card, rev counter, giant ghost numeral per question, accent hue winding cold blue to warm amber across the eight, an interstitial at the halfway point and a short beat before the answer. Note `.wb [hidden] { display: none !important }` is load bearing: an author `display` beats the browser’s own `[hidden]` rule whatever the specificity. |
| `sq1.html`–`sq3.html` (+ `sq_done`) | **Service Qualifier ("Ramp Report")** — reg-first flow for customers whose car is in for service (entry: `service.html`). sq1 reg-plate input + DVLA lookup + market-scrape kick-off, sq2 vehicle reveal + openness, sq3 contact + locked-value teaser, submits on `sq3.html` → `sq_done.html` (booking-first, cal.com links). Market prices are captured into Dan's Formspree email only — **never shown to the customer**. Funnel copy uses no dash separators at all (Dan's rule, see Sitewide copy and CTA conventions). `sq4`–`sq7` and `sq6b` are retired redirect stubs → `sq1.html`. |
| `yourcar.html` | **Ramp Report personal share link** — Dan sends `yourcar.html?reg=AB12CDE&n=Kate&d=Friday` (built via the widget on `links.html`; `d` is the optional service day, echoed in the greeting); the plate arrives pre-filled, the customer confirms car + mileage then taps **"I'm interested"** (screen 1) and books (cal.com / WhatsApp). Personalised page: keep `noindex` and out of `sitemap.xml`. Both `sq1.html` and `yourcar.html` carry a tap-to-play voice note from Dan (`dan-service-intro.mp3`, GA event `dan_audio_play`). |
| `yourbrief.html` | **Optional deep-dive brief** — nudged from `yourcar.html` stage 2 and `sq_done.html` after the initial interest/booking stages. Single page, five skippable stages (direction, timing, payment + budget, PX intent, recap ticket + notes), reuses identity from `sessionStorage` (never re-asks for what Dan has), **one** Formspree submission on send. |
| `vip.html`, `vip1.html`–`vip7.html` (+ `vip-done`) | **VIP Buyers Event pre-qualification** — off-site, invitation-only flow for the yearly buyers event. The event **runs across four days**, and each customer gets a **1 hour** appointment on their chosen day instead of the usual 2.5, so the groundwork has to be done beforehand. Copy says "on the day", never "on the night". `vip.html` is the personalised red-carpet landing page (`?n=`name `&d=`the dates the event runs across `&t=`the customer's own day and time `&v=`venue `&reg=`plate, built by the widget on `links.html`); the 7 steps mirror the Find my BMW funnel (shortlist, body style + new/used, budget, part exchange with DVLA/MOT lookup, on-the-day readiness, details, review) and submit **once** on `vip7.html` → `vip-done.html`. Shared behaviour in `vip-ui.js` + `vip.css`; hero artwork is `vip-carpet.jpg`. Personalised and internal: keep every page `noindex`, out of `sitemap.xml`, and never linked from a public page. |

**Formspree is rationed** (submission volume costs money): `yourcar.html`
sends exactly one interest email per customer ("I'm interested" tap);
booking taps are GA `booking_tap` events only — cal.com confirms real
bookings itself; `yourbrief.html` sends one email per completed brief.
One deliberate exception (Dan's request): the "skip the form" hatch on
`sq1.html` (WhatsApp/Email) fires one skip-signal email per session with
the typed reg, so Dan knows a prospect chose the direct route. Don't add
other per-step or per-tap Formspree calls to these flows.
The VIP flow follows the same rule: `vip7.html` sends exactly one email per
completed pre-qualification (guarded by the `vipSent` session key so a
refresh or a back-tap cannot re-fire it), and `vip.html`/`vip-done.html`
send nothing at all.
| `ev-step1.html`–`ev-step7.html` (+ `ev-thankyou`) | **BMW EV Finder** — EV-specific matching funnel (entry: `ev.html`). Shared behaviour in `ev-funnel-ui.js`. Submits on `ev-step6.html`. |
| `ap1.html`–`ap6.html` | **Vehicle Appraisal** — customer self-appraisal of their current car (entry: `appraisal.html`). Submits on `ap5.html`, confirmation on `ap6.html`. |

### stock.html and its finance examples

`stock.html` is **Approved Used**: the canonical, indexed used stock search
(in `sitemap.xml`, daily changefreq) and the page every nav/drawer/footer/
homepage stock link points at. The menu and footers call it **Approved Used
Stock**, beside **New Car Stock**, in a Stock section at the top of the drawer
(Dan, 8 and 9 October: he asked for the titles to say what the two pages
actually are). The page's own `plabel` reads "Approved Used" to match; the
`<title>`, Open Graph and schema already said "approved used BMWs" and were
left alone, since they are indexed and were already accurate.
`offers.html` is now a soft redirect
stub to it (meta refresh + `location.replace` keeping the query string,
canonical to stock.html, noindex) - do not rebuild a hand-picked list there.
Each car's hero is the photo with a **finance example** over it (monthly
payment, product, deposit, term and APR), reading the way the daily post cards
read, with the spec below it.

The page is a client-side **faceted** search over the two JSON files. Nine
facets: price, monthly payment, model family (from `series`, falling back to
the model name), body (from `body`; "Gran Coupé" when the model name says so),
fuel (from `fuel`, so mild hybrids are their own options), mileage, year,
colour and seats (the snapshot's own `seats` field, never guessed). Sorts by
price, monthly, mileage and newest. Filters live in the query string
(shareable), a Reset button clears them, the count is live, and the empty state
is a WhatsApp "Tell me what you're after" CTA.

Everything about the panel comes off two things, `FACETS` and `SEL`, so adding
a facet means adding a row to `FACETS` and nothing else. The rules it has to
keep, most of which were got wrong first:

- **Several options at once, OR within a facet and AND across them** (a Saloon
  or an Estate, that is also petrol). That is how faceted search reads
  everywhere else and the only arrangement people guess right without being
  told. Chips, not a native `<select multiple>`, which is close to unusable on
  the phone most of this list is read on.
- **Every option carries a count**, and it is counted against what every
  *other* facet allows (`rowsFor(key)` skips the facet it is counting). Count a
  facet against its own selection and every option but the chosen one reads 0,
  which looks broken. An option that would empty the list is shown and
  **disabled** rather than removed, so the rows do not jump about as you tap,
  and an option that is *on* is never disabled or there is no way to turn it off.
- **The bands are disjoint.** The old ones were nested (one "Under £40,000"
  containing the "Under £20,000" above it), which is fine for a single-choice
  dropdown and meaningless once two can be on at once, where the pair just means
  whichever is wider. `ALIAS` maps every value an already-shared link might
  carry (`price=u30`, `miles=u40`, `monthly=u500`...) onto the set of new bands
  covering exactly the same cars. Do not drop it: Dan sends those links to one
  customer about one budget.
- **The chips are built once and only repainted.** `buildFacets()` makes the
  DOM, `paintFacets()` updates counts and pressed/disabled state on every
  render. Rebuilding their markup each time threw keyboard focus back to the top
  of the page on every tap and replaced the very node a quick second tap was
  aimed at.
- **Selections live in `SEL`, not in the DOM**, so rebuilding the panel after
  `unlock()` widens the options cannot silently drop a filter somebody set.
- **The applied filters show as removable pills** above the count. With several
  options live across several facets this is what keeps the list explainable,
  and on a phone the panel is shut, so without it nothing on screen says why
  only four cars are showing. The count on the Filters button does the same job.
- **Body comes from `stock-core.js`** (`window.dsStock.stockBodyKey`), shared
  with Find my BMW: i4 is a Gran Coupé, X4/X6 are "SUV Coupé" (`suv-coupe`),
  Active/Gran Tourer are "MPV and Tourer" (`mpv`). The funnel's SUV maps to
  `body=suv,suv-coupe`, Coupé to `coupe,suv-coupe`, Hatchback to `hatch,mpv`.
  Fuel keys come from `dsStock.fuelKey`.
- **Cards are diffed, not redrawn.** Each card is built once (`CARDS` cache,
  `buildCard`) and only its finance slots repainted (`paintFin`); `reconcile()`
  reorders/hides nodes. Search and number inputs are debounced 150ms. The count
  is announced by the visually hidden `#slLive` after 700ms of quiet.
- **Phones get a full screen filter sheet** (`#slSheet`, at 700px and below)
  with a sticky "Show N cars" button (`#slShowBtn`). Chips are 44px or taller.
- **Shared links are read once** (`INITIAL_QS`) and re-applied after the group
  file lands, so `?all=1&colour=Green` keeps a group only value.
- `?from=fmb` shows a "Back to my matches" banner linking `find-my-bmw.html#reveal`.
- **Free text is AND over words, in any order.** A single substring match meant
  the obvious two-word search ("white touring") came back empty while both words
  were plainly on the card.

#### The budget search: deposit and monthly ceiling

Above the filter panel, outside it and always on screen (the panel is shut by
default on a phone), sit the two questions a customer actually arrives with:
what can I put down, and what can I pay a month. Picking a deposit **changes
every payment on the page** to the lender's quote at that deposit, the terms
line, the representative example and the monthly sorts with it; the monthly box
is a ceiling, not a band.

- **Those figures are the lender's at that exact deposit**, read from
  `automation/stock-finance-ladder.json`. They are never worked out here. The
  monthly payment is almost perfectly linear in the deposit (about £25.55 per
  £1,000 on one car checked) so interpolating between two rungs would be easy
  and would look right. Do not: a payment put in front of a customer has to be
  one the lender gave.
- **The rungs are £0, £1,000, £2,500, £5,000, £7,500, £10,000 and £15,000**, in
  `RUNGS` in `stock-finance.py` and `DEPOSITS` in `stock.html`. **Keep the two
  lists in step**: a deposit offered on the page that was never quoted shows
  every car as unquotable.
- **The deposit chips carry counts**, each one meaning "cars the lender will
  quote at that deposit, within the monthly ceiling you have set", so the trade
  is visible before tapping: £5,000 down might show 22 cars at £400 a month and
  £7,500 down 32. Counting a deposit means re-stamping `_monthly` across the
  list and putting it back (`countAtDeposit()`), which measured at about 3ms of
  a 68ms tap over all 332 cars.
- **The legal wording is taken off the main entry at any rung.** It is written
  about the vehicle, its mileages, the campaign dates and the FCA disclosures
  and carries no deposit or monthly figure, so it reads true for every rung.
  That was checked against the lender's own text, not assumed, and it is why
  the ladder file holds no legal text and stays about 250KB.
- **An old `?monthly=` link becomes a ceiling** at the top of whichever band it
  named, so links Dan shared before this still land somewhere sensible.
  `monthly` is no longer a facet.

Monthly filters and sorts only use a
**live** lender quote; a car without one shows "Ask for a quote", is excluded
from a monthly filter and sorts after the quoted cars. Every card has the
WhatsApp button (primary, prefilled with year, model, reg and price) plus an
email link to daniel.cane@hedinautomotive.co.uk and the Hedin listing.

**Those figures come from the lender.** `automation/stock-finance.py` pulls a
real BMW Financial Services quote per car through Hedin's own Codeweavers API,
the same path `automation/finance-quote.py` uses for the daily cards, on the
same terms (48 months, 8,000 miles, flat £1,000 deposit below £40k and 10% at
or above) so the page and the cards can never disagree.

**Between the quoted deposits the page reads off the line those quotes make**
(Dan asked for this on 1 October, so a customer can type any deposit rather
than pick one of seven). That is a deliberate, measured exception to "never
calculate a payment here", and it rests on evidence rather than on its being
convenient:

- The monthly payment is **exactly linear in the deposit**, and the rate
  depends only on the APR and term: 148 cars at 11.9% share one rate to within
  2e-6 per £1.
- A least-squares line through a car's own rungs reproduces the lender's figure
  **to the penny**: it lands exactly on 97% of the 1,913 rungs we hold, and was
  checked against live quotes at 20 deposits the lender had never been asked
  for, where 15 were exact and the rest a penny out. A penny is the floor,
  because the quotes we are given are themselves rounded to one.
- The rest of the example follows exactly, not approximately: total payable is
  deposit + payments x monthly + final payment and the charges are that less
  the cash price, both of which hold with a residual of 0.00 on all 1,913.

The maths lives in **`dsfinance.js`** (`window.dsFin`), shared by `stock.html`
and the Find my BMW matcher rather than copied into both. This repo has been
bitten by twinned code before (`shrinkShot`/`shrink`, `clipKey`), and a finance
rule that drifts between two copies is worse than a cosmetic one.

Two guards keep it honest, and neither is optional:
- **An exact rung is handed back verbatim**, never recomputed.
- **`lineFor()` checks the line against every rung the car has** (`LINE_TOL`,
  2p; every rung of all 312 cars sat within 0.83p) and a car that does not fit
  it falls back to its rungs alone. If BMW ever makes the rate depend on the
  deposit, that car stops being interpolated instead of quietly going wrong.
- **It is never used past the most the lender will take** (`maxdep`, or the top
  rung). Above that the card says so rather than inventing a payment.

What is still NOT ours to calculate: anything that changes the **term or the
mileage**. Those move the optional final payment, which comes out of the
lender's residual tables and cannot be derived from anything we hold. A
different term means a new quote.

The quotes live in `automation/stock-finance.json`, keyed by listing id,
**alongside** the stock snapshot rather than inside it: the snapshot is
refreshed by its own job and read by the board's forecourt view too. Re-run it
whenever the snapshot changes.

The same job also writes **`automation/stock-finance-ladder.json`**: the
lender's quote for each car at each deposit rung, which is what the budget
search reads. One line a car, the way the snapshot is written, so the daily
diff stays readable.

- **The listing page fetch is the expensive part** (1.8s of what used to be
  2.8s a car); quoting the same car again at another deposit is about half a
  second, which is why the ladder reuses one page fetch and why seven rungs
  cost about 6.7s a car rather than seven times the job. The full run is about
  37 minutes for 330-odd cars, up from 16.
- **The lender silently clamps a deposit it will not take.** Ask for £7,500 on
  a £16,495 car and it answers with an ordinary-looking quote that is actually
  for £6,433.05 and says nothing about it; the only tell is `TotalDeposit`
  coming back lower than you asked. A rung like that is dropped rather than
  stored, because keeping it would offer a customer a deposit the lender has
  already refused and show the same payment under three different deposits.
  The ceiling is recorded as `maxdep` and the card says it ("most this one
  takes on PCP is about £6,433 down") instead of a bare "ask for a quote".
  Every rung above a clamped one is skipped: they all clamp to the same place.
- **The count of regular payments is stored per rung**, not taken off the
  default quote. The term came back the same at every deposit on every car
  checked, but the page prints "47 monthly payments of ..." and a wrong count
  there is a wrong financial promotion.

### The reception board's clock - walkins-appscript.gs

`clockOn(ref, text)` turns the "Arrived: 23:59" line in a reception email into
a real time. It stamps the stated hour onto the date of the email that carried
it, **and the two are not always the same day**.

Chris arrives at 23:59 and reception's notification is resent at 00:04. The
old code stamped 23:59 onto the new day, which is 23h55m in the future, hit
its own `more than 12 hours` test and threw the time away. The caller then
falls back to the email's own timestamp, and the visit key is name plus
arrival time, so the resend keyed as `chris|00:04` against the original's
`chris|23:59`: **a second Chris on the wall that no pick-up cleared**. The fix
rolls the stamped time to whichever day it is nearest, which is always the
right one, and after rolling it is within 12 hours by construction so there is
nothing left for the old test to catch.

**It was found by a red CI run on an unrelated push.** `test-walkin-parse.js`
anchors its sample emails to NOW (the version before it pinned them to 13:28,
so they aged out of the four hour window and it passed all morning and failed
all afternoon). Anchoring to now moved the problem rather than ending it: the
oldest sample is 105 minutes back, so for **35 minutes a day** some samples
fell on the previous date. Measured by running the suite at every minute:
00:02 to 00:29, 00:50 to 00:51, and 01:40 to 01:44. A push landed at 01:44 on
9 October 2026 and the job went red.

`scripts/test-walkin-times.js` now runs the whole suite at **23 pinned times**,
each in its own process with `Date` fixed, covering all three windows and
their edges plus ordinary hours. It is in `board-check.yml` after the suite
itself. Checked both ways: it fails on the old `clockOn` and passes on the new
one, and the suite passes at every one of 480 three-minute slots across the
day. **Do not "fix" a time-dependent failure here by loosening an assertion**;
pin the clock, which is what this file is for.

**Google's "server error" emails from the `refresh` trigger (18 November 2026).**
Dan got two Apps Script failure emails: `refresh`, time based, "We're sorry, a
server error occurred", each run hung about 8 minutes inside a Gmail call
(17 Nov 16:41 and 18 Nov 04:24 GMT). That is Google's side, and nothing was
lost: the cache kept the last scan and `doGet` rescans once it is 3 minutes
old. `refresh()` is now the trigger wrapper only: a script lock (a run that
finds another still going returns `busy`), and a failure is recorded in the
`refresh_fail_v1` property and swallowed rather than thrown (a throw is what
sends the email), unless scans have been failing for `FAIL_LOUD_MINS` (30),
when it throws so a real outage still reaches him. The scan itself is
`scanAndStore_()`, which `doGet` calls so `?refresh=1` still reports an error.
The trigger keeps the name `refresh`, so only a paste and Save is needed in
script.google.com. Tests: the last block of `scripts/test-walkin-parse.js`.

### The Fully Protected walkthrough - fully-protected.mp4

An **AI generated** video explaining the Fully Protected Package, added
9 October 2026 in the protection section of `current-opportunities.html`,
between the five element opener and the product list. **Replaced 27 October
2026** at Dan's request with a longer, better made version: 832x1504 portrait
(26:47, not a flat 9:16), **2m51s**, **22.8MB** at about 1.06 Mbps, H.264 and
AAC. It has chapter cards for each of the five elements (Tyre and Alloy
Insurance, Asset Protection, Williams Racing Ceramic Coating, Extended
Warranty and the rest), no burnt in subtitles, and no watermark.

- **The caption says it is AI generated, and must keep saying so** (Dan,
  9 October). The original clip carried a "Video Created with AI" watermark in
  its own top right corner, and the caption under it read "Filmed on my phone,
  so it is the same explanation you would get across the desk" - which the
  watermark contradicted in front of the customer. It now reads "This video is
  AI generated. The explanation is the same one you would get from me across
  the desk", which is both halves of the truth: the words are Dan's, the
  pictures are not a recording of him. Do not quietly drop that first
  sentence, and do not reinstate any claim that it was filmed.
  **It is two lines, not one run of grey** (Dan, 27 October: "have a line
  below the video saying this video is AI generated in small writing"). It
  had been below the video since 9 October, but as one unbroken sentence in
  `--dim`, the faintest colour in the palette, and he read the page without
  noticing it, which is the only test a disclosure has to pass. The AI
  sentence is now its own line in `--body-c`; the size is unchanged, because
  small is what he asked for. Do not merge them back.
- **That sentence carries MORE weight since the replacement, not less.** The
  new clip has no watermark, so the caption is now the only thing on the page
  telling a customer, and the footage is good enough to pass for filmed: it is
  unmistakably Dan, in the Ruxley showroom, in his own Hedin polo, and nothing
  in the file's metadata says otherwise (encoder reads `Lavf63.1.101`, which is
  only ffmpeg). It was checked frame by frame rather than taken on trust, and
  it is generated: the Hedin wordmark on the polo is illegible and changes
  shape shot to shot, and at about 2m25s in the workshop an arm melts into a
  white box whose edges smear. If a later version ever is a real recording of
  Dan, change the caption deliberately and say so here; do not assume either
  way from the absence of a watermark.

- **`preload="none"` is load bearing.** Nineteen megabytes on a public page
  that most visitors will not watch, on a phone, on their own data: the
  element fetches nothing until the play button is pressed. Tested by watching
  the network: zero requests for the file on load, one after the press. Do not
  swap it for `metadata` or `auto` to make it start faster.
- **`[hidden]` did not hide anything here, and that was the main fault.**
  `.prot-vid-frame video` sets `display:block` and `.prot-vid-btn` sets
  `display:flex`, and an author `display` beats the browser's own
  `[hidden]{display:none}` whatever the specificity. So the script's
  `vid.hidden=false; btn.hidden=true` did nothing at all: the video was never
  hidden to begin with, and after the tap the opaque button panel stayed
  exactly where it was, `inset:0` across the whole frame, with the clip
  playing behind it and the controls underneath it too, so a second tap could
  not rescue it. Measured in a browser rather than reasoned about:
  `getComputedStyle(btn).display` came back `flex` and the box 328x585 with
  `btn.hidden === true`. `.prot-vid [hidden]{display:none !important}` fixes
  it. **This is the third page in this repo to hit the same trap** (see
  `.wb [hidden]` on `which-bmw.html`), so check for it whenever a script
  hides something by the `hidden` property on an element the CSS gives a
  `display` to.
- **The file must be written faststart, and neither of them arrived that
  way.** Dan reported on 9 October that the first one would not play on his
  phone: "it just goes black". The MP4 had `ftyp`, then a 20MB `mdat`, then
  `moov` at the very end, so a phone could not begin until it had hunted the
  index down at the far end of the file, over mobile data, after a
  `preload="none"` element had already revealed itself as a black rectangle.
  **The 27 October replacement had exactly the same fault** - `moov` after a
  22MB `mdat` - which is the argument for checking every time rather than
  hoping. Both were remuxed `-movflags +faststart`: stream copy, so not a
  pixel changed. Verified rather than assumed, both times: `moov` moved to
  offset 32, the `mdat` payload is byte identical by SHA-256, and every chunk
  offset shifted by exactly the size of the moved `moov` and still lands on
  identical bytes (6,320 offsets by 140,818 in October; 8,208 by 119,947 on
  the replacement). **Anything that ever replaces this file has to be written
  faststart too**, and `python3` four lines of box walking is enough to
  check.
- **No `load()` before `play()`.** The click handler called `vid.load()` first.
  It was never needed (with `preload="none"` it is `play()` that starts the
  fetch) and it is actively harmful: `load()` resets the element and restarts
  resource selection asynchronously, so `play()` is issued against an element
  that has not finished choosing its source, which is one of the ways iOS
  stops counting the user gesture. That was the second half of the black
  screen.
- **There IS a poster**, `fully-protected-poster.jpg`, a real frame from the
  clip, 660x1194 and 51KB. It is taken at **68.5s**, not half a second in:
  the replacement opens on a near black title card, and a poster of that is
  precisely the black rectangle a poster exists to avoid. The note that used to sit here said one could
  not be made because this sandbox's Chromium has no H.264 decoder
  (`canPlayType` is empty, `DEMUXER_ERROR_NO_SUPPORTED_STREAMS`) and there was
  no ffmpeg. The decoder part is still true and irrelevant: **ffmpeg is at
  `/usr/bin/ffmpeg`** and extracted the frame in one command. A limit of the
  tool at hand is not a limit of the problem, and it was recorded as one for a
  day. 51KB fetched on load is the right trade: without it the press reveals a
  black rectangle while the first bytes arrive.
- **The frame takes the clip's own ratio and is capped at 330px wide**,
  because a vertical phone video in a full width box is a tower on a desktop
  screen. It is `aspect-ratio:26/47` rather than a flat `9/16`: 832/1504 is
  0.553 against 0.5625, and with `object-fit:cover` the difference is about
  1.7% cropped off the top and bottom for nothing. Change it with the file.
- **The reveal order matters for iOS**: the video is un-hidden *before*
  `play()` is called (a hidden video cannot start) and `play()` runs inside
  the click itself, not after an await. A refused play leaves the controls up
  for a second tap rather than a dead frame.
- GA `protection_video_play {page, video}`.
- **Note for anyone verifying video work here**: the headless browser cannot
  decode H.264, and `window.scrollTo` does not move this page, so a screenshot
  has to use `captureBeyondViewport` with the clip set to the element's own
  offset, and `.reveal` elements need `.in` added by hand first or the capture
  comes back as an empty dark rectangle. **ffmpeg is not in the container
  either**, whatever an older note here said about `/usr/bin/ffmpeg`:
  `pip install imageio-ffmpeg` fetches a full 7.x build and is what the
  27 October remux, the poster and the frame by frame check were done with.
  Playwright's own `/opt/pw-browsers/ffmpeg-1011` is built
  `--disable-everything` and cannot even open an MP4.

### "Fresh in" - automation/stock-arrivals.json

Dan asked on 8 October for a marker on cars that have just landed, and for the
used stock files to be left alone in the most part. **Hedin publish no arrival
date on a car**, which is why the board keeps its own ledger in Firebase, so
the answer comes from this repo's own history: a car's arrival is the first
morning its id appears in a committed snapshot. `automation/stock-arrivals.py`
reads that out of git and writes `automation/stock-arrivals.json`, which
`stock.html` reads.

- **A sidecar, so neither stock file changes.** Same reason `car-details.json`
  is one: the snapshot is read by the board's forecourt view too and its shape
  is a contract with readers this script knows nothing about.
- **The first day of each list's history is a SEED and nothing on it is
  fresh.** The snapshot's first commit, 13 August 2026, is titled "Seed
  baseline snapshot" and already carried 67 cars, not one of which arrived
  that day. `history_from` is published so the page applies the rule itself,
  and a car whose `first_seen` equals it is never badged. The board's own
  stockwatch learned this the same way. **`lookup/_history.json`
  is deliberately not the source**: it began on 7 October, so 311 of its 318
  cars share one `first_seen` and every one of them would read as new.
- **The seed day is only ever as old as the clone.** This sidecar was first
  written believing the history began on 21 September over 17 mornings. It
  did not: that was a partially deepened clone, and the oldest commit it could
  reach looked indistinguishable from the file's first. The truth is 38
  mornings from 13 August, and the forecourt ledger holds 144 cars rather than
  96. Nothing inside the 7 day badge window moved when it was rebuilt whole,
  so no car was ever badged wrongly, but a figure read off a run in a
  truncated clone is not a fact about the repository. Check
  `git rev-parse --is-shallow-repository` before believing one.
- **It refuses to run in a shallow clone, and that guard is not optional.**
  Every arrival date here is "the first morning this file appeared in a
  commit", so a clone holding only the last few days reports that morning as
  the seed and resets every car that genuinely arrived before it. A fresh
  container on 9 October 2026 held **6 snapshot commits against the real 17
  days**, and a run there would have rewritten a 96 car ledger to a 5 day one,
  losing every true arrival date in between. It does not crash and it is not
  visible in the output: the file comes out perfectly well formed and wrong.
  Note the self healing claim below holds **only against the full history**.
  `git fetch --unshallow` first (`--shallow-since` is not enough: the boundary
  commit looks like the one that added the file, so the seed just moves to
  wherever the clone happens to stop). If the morning Routine's checkout is
  shallow this will now fail loudly rather than publish a wrong ledger, which
  is the right way round but does mean the Routine needs the unshallow.
- **Rebuilt from git every run, so it is idempotent and self healing.** Nothing
  carries forward. Miss it for three days and the next run reconstructs the
  same answer; run it twice in a day and the second writes nothing. A job on a
  routine that cannot be re-run is the one that goes wrong.
- **A car that leaves and comes back keeps its original arrival.** It is stock
  that was unavailable for a while, not new stock, and a badge saying otherwise
  tells a customer something untrue.
- The group list is tracked separately with its own seed (28 September),
  because its history is shorter.
- On the page: a green **Fresh in** badge on the photograph, "Arrived today /
  yesterday / N days ago" on the meta line, a **Just arrived** facet and a
  **Just arrived first** sort. The facet is the one place `buildFacets()`
  keeps a single option: its `single` flag says so, because a yes or no facet
  is a predicate that does split the list, where one option drawn from the
  values the cars happen to have ("every car is a Saloon") filters nothing.
  It is a facet rather than only a badge so it carries a count and goes into
  the query string: "here is what has just landed" is a link Dan sends.
- The arrivals file landing after the cards are built is why `ARRV` counts
  towards the `cardFor()` rebuild alongside `DETV`, and why `stampFresh()` is
  called again in `unlock()` - the merged group cars have never been stamped,
  exactly the trap `attachMonthly()` already had.
- **Failure is quiet**: no badge, no sort, the chip counts zero, and the page
  is what it always was. `FRESH_DAYS` (7) is the window.
- **The new cars have the same marker on a different ledger.** There is no git
  history for `lookup/new-stock.json` worth reading (it began on 8 October), so
  `new-stock.py` keeps `first_seen` per order itself, carried forward from
  yesterday's file, plus `seeded_on` for the day the ledger began. Same seed
  rule, same seven day window, same badge and chip on `new-cars.html`; the chip
  is absent entirely until something really is new, because a car with no value
  sits in no option.
- **Run it after the snapshot and the group list**, and commit the file.

### Photographs and equipment - car-details.json

`automation/car-details.py` fetches each car's own listing page once and writes
`automation/car-details.json`: up to six gallery photographs, the factory
equipment list (median 43 lines a car, 434 distinct across the fleet), the trim
version and the emissions figure. A **sidecar**, not a change to either stock
file, for the usual reason: the snapshot is read by the board as well and must
keep its shape.

- **Equipment is what makes the search box worth having.** "harman kardon"
  finds 46 cars, "tow bar" 3, "heated seats" 75. None of that was findable when
  the haystack was model, colour and trim. The haystack is stamped onto each
  car once (`hayFor`) rather than rebuilt per keystroke.
- **Equipment does not change once a car is on the forecourt**, so the file
  itself is the "already fetched" marker and only new arrivals cost a request.
  The first run was 329 cars in about seven minutes; an ordinary morning is a
  few seconds.
- **A page with no `car_` fields fails that one car** rather than being
  recorded as having nothing, which would mark it done for ever.
- **Gallery urls are stored as the CDN's uuid alone** and put back together by
  the page, which is about 70 characters a photograph saved on a file a phone
  downloads.
- **Only the photograph on screen is ever fetched.** The card has one `<img>`
  and the arrows set its `src`; 332 cards times six photographs would be thirty
  megabytes nobody asked for. The equipment list is built the first time its
  `<details>` is opened for the same reason - fourteen thousand list items
  otherwise.
- **A photograph url is a lease, not an address**, and that is what
  `automation/stock-images.py` exists for. Hedin re-process a car's pictures
  from time to time and the old CDN file is deleted when they do, so anything
  stored goes dead without warning. The snapshot never re-read its `image`
  (the morning routine carried it across and fetched one only for a new
  arrival) so the damage accumulated: 9 of 82 cars broken on 7 October 2026,
  the oldest dead since the day the car arrived. `car-details.json` is worse
  in principle because it is fetched once a car and then treated as done for
  ever, which is true of the equipment and not of the pictures: 98 dead
  gallery slides across 22 cars on the same morning. `group-stock.py` was the
  one that was right, because it takes the image off the list payload on every
  run, so it was never more than a day behind.
  The script runs daily, after both stock lists and the car details, and does
  three things in order: takes the hero off the group's own list payload (one
  request for every car the group has, which is where the snapshot should
  always have read it, the routine's old claim that "only the listing page
  carries the photo" being simply wrong), asks the CDN whether each url
  resolves, and for anything still dead reads that one car's listing page.
  Two rules it must keep. **A url is only written once it has answered 200**,
  so it can never put a worse guess over a working photograph, and a car it
  cannot mend keeps what it had rather than being handed a blank. And **the
  listing page is read by car id, never by taking the first `car_` block on
  it**: a listing url for a car that has gone answers 404 with a 138KB page
  carrying eight OTHER cars in a "similar vehicles" strip, and reading the
  first gallery there puts a stranger's photographs on this car's card. That
  page is far too big for the fetch size check to notice, and an id that is
  absent from its own page is how a sold car is told apart from a broken one.
  It exits non-zero only when more than a twentieth of a file cannot be
  mended. One or two a morning is normal and not actionable: a car whose
  listing has gone drops out of tomorrow's snapshot, and a car whose listing
  is up with no pictures has not been photographed yet. Failing on those would
  put a scheduled job permanently in the red, which is how a red job stops
  being read.

Three things the page has to respect:
- **A quote expires, and they all expire together.** `valid_to` is BMW
  Financial Services' own campaign end date, not a rolling window from the day
  of the quote: every entry in the file carries the same one (checked across
  three consecutive runs, all reading 2026-09-30T23:59:59), so the whole page
  lapses on one day when a campaign rolls over rather than car by car.
  `finLive()` drops a lapsed one and the card falls back to "message me for a
  quote" - showing a stale monthly payment as current would be worse than
  showing none. That is what puts this on the morning routine: the figures are
  only ever as current as the last run.
- **A rollover blanks the page until something re-quotes, and the lender may
  not be ready.** The campaign ended 30 Sep 23:59; the Routine does not run
  until about 08:00, so both pages showed "Ask for a quote" overnight - and on
  1 October the lender (Hedin's own listing pages too) was still declining
  almost every used car, quoting only a handful of electrified ones at 6.9% on
  a campaign to `2026-12-31T23:59:59+00:00` (note the offset - older values
  carried none). Nothing on our side can fix a lender that will not quote,
  and the page must not show a lapsed figure, so the answer is to re-quote
  promptly and retry. `stock-finance.py --when-lapsed` is built for that: a
  no-op unless under 60% of the cars hold a live quote and the last run was
  over three hours ago, so it can be scheduled just after midnight UK time and
  again late morning and mid-afternoon (clear of the Routine's 07:00-08:00 UTC
  window) and an ordinary day costs Hedin's site nothing. A ready-made
  `.github/workflows/finance-requote.yml` doing exactly that was drafted on
  1 October but could not be pushed - the automation token has no Workflows
  permission - so until Dan adds it, the Routine is the only re-quote.
  **That blockage is narrower than it reads.** A Claude Code session pushed
  `.github/workflows/daily-lookup.yml` on 9 October with no trouble at all, so
  it is the automation token specifically, not this repo. The re-quote
  workflow is worth revisiting from a session: unlike the lookup job it does
  reach out to Hedin's site, so it is Dan's call rather than a free one.
- **A network error keeps a still-live quote.** `stock-finance.py` retries a
  car twice on a network or server error, and if it still cannot reach the
  lender it keeps the quote it already holds while that quote is inside its own
  `valid_to` - the lender's figure, not ours - rather than one bad minute on
  Hedin's site emptying the page. A refusal still drops the car's quote, and a
  run in which every car errored exits non-zero so a scheduled run shows red.
- **Not every car can be quoted.** Older stock gets "contact us directly for
  finance information" from the lender; that is normal, not a fault, and
  those cars simply show the fallback.
- **The representative example is on the card**, in full, along with the
  lender's own wording for that quote reference. This page goes to customers.
- The term shown is the one the lender returned, which is not always 48
  months - it comes back shorter on older cars.

### BMW badges decoded - bmw-model-codes.html

Dan sent seven American infographics on 28 October 2026 and asked for a
section explaining the model codes "in the UK, reframed". The pictures were
the brief, not the content: **two of their three fuel claims are wrong here**
("Gas", "Diesel, not sold in the US") and the body words are American
("Sedan"). The reframing is the whole value, so do not quietly let a later
edit drift back towards the American version.

It is a **guide page**, in `sitemap.xml`, carded first on `guides.html` and
linked from the Keep reading block of both finance guides. Public and
indexed: "what does 320i mean" is a real search and this is the kind of page
that earns a link.

- **Every claim was checked against this repo's own data, not against the
  artwork or from memory.** `lookup/new-stock.json` is BMW's own UK locator
  feed for Ruxley and `automation/hedin-*-stock.json` are the group's
  listings, which is a better source for "what is BMW called in Britain
  today" than anything else reachable from here. That is where the evidence
  comes from: the 220i, 320i, 420i and 520i all reading **1,998cc** while a
  120 reads **1,499cc** (so the middle number cannot be litres); a 120, a
  320i and a 520i making about **170, 182 and 207hp** (so the tier is
  relative to its own family); a 120d, a 320d and a 520d all making **189**;
  and `M135` parked next to `M135i` on one forecourt.
- **No claim about any model being discontinued.** The cards asserted two
  ("the M8 ended production in 2026", "the X4 ended production in 2025") and
  the forecourt contradicts both, since there is an X4 and an X6 in group
  stock. Production status is not something this repo can know, so the page
  says nothing about it and says out loud that it is saying nothing.
- **The UK specific points the American charts have no room for**, and the
  reason the page exists: diesel is everywhere here, up to an M Performance
  diesel in the `M340d`; `sDrive` means two wheel drive and **which two
  depends on the car** (an X1 sDrive drives the front, a 2 Series Coupe the
  rear, both proven by the `drive` field); electric cars badge two wheel
  drive as `eDrive` and keep `xDrive` for four; `iX` is its own model while
  `iX1` and `iX3` are electric X cars; and BMW has started **dropping the
  fuel letter** on petrol models (`120` for `120i`, `M135` for `M135i`,
  `X3 20 xDrive` for `X3 20i`).
- **The diagrams are CSS, not images.** They reflow on a phone, read to a
  screen reader and cost nothing to download. The four part one carries
  `is-long` and `is-word`, because at the three part glyph size "xDrive" ran
  off the right edge of a 390px screen and sat on top of the "d" beside it.
  Measured in a browser, not guessed.
- **The decoder** (`window.mcDebug.parse`, the same test seam `fmb.js` and
  `new-cars.html` give) reads a badge the way the prose explains it, so the
  two cannot drift. It runs entirely in the browser and sends nothing
  anywhere. It was checked against **all 102 distinct model names** in the
  two used stock files plus BMW's new car feed, and the real list is what
  found every bug: the `i3s`, the `128ti`, `XM Label`, `i4 M50` (an M
  Performance tier that sits after the model), cars wearing two trim names
  ("M Sport Shadow Edition") and a pasted registration document string
  ("330e 2.0 330e 22.3kWh M Sport Auto Euro 6 (s/s) 4dr"). All 102 now parse
  with nothing left unplaced. **It fails honestly**: an unrecognised chunk is
  named, with a WhatsApp link, rather than dropped or guessed at, because a
  decoder that invents an answer about somebody's car is worse than one that
  says it does not know. Re-run that check against the live stock files
  before changing the parser.
- **`?q=M Sport` is deliberately not linked** from the M section. stock.html's
  free text search is AND over words and matches equipment as well as trim, so
  it returned 265 of 267 cars: a link showing almost everything reads as a
  broken filter, even though the point it would be making (nearly all of it is
  M Sport) is correct.
- There is no `sr-only` class in `style.css`, `premium.css` or
  `content-premium.css`, so the decoder's input label brings its own
  (`.mc-sr`).
- GA `codes_decode {badge, decoded, parts, entry}`.

### Hidden used car lookup - lookup/

Added 7 October 2026 for a colleague's appointment booking page: they take a
reg and pull that car's details and photo. **Sent by link only**: `lookup/index.html`
carries `<meta name="robots" content="noindex,nofollow">`, `robots.txt` has
`Disallow: /lookup/`, it is out of `sitemap.xml` and must never be linked from
any page. It is hidden from search, not private: anyone with the URL can read it.

- **`scripts/build-lookup.mjs` writes it** (Node 18+, no dependencies) from
  `hedin-stock-snapshot.json` (source `forecourt`), `hedin-group-stock.json`
  (source `group`), `stock-finance.json` and `car-details.json`:
  `lookup/stock.json` (today's stock only: `generated_at`, `count`, `counts`,
  `cars` keyed by reg, uppercase, no spaces), `lookup/recent.json` (cars that
  left stock in the last 30 days, same shape) and one `lookup/reg/<REG>.json`
  per car in either. A car in both lists is the forecourt's. Only fields the
  stock files hold, null where they hold nothing. `finance` is the
  `stock-finance.json` entry verbatim plus `representative_example`
  (dsfinance.js wording), and null when there is no live quote.
- **A car that leaves stock is kept for 30 days** (Dan, 7 October). Its reg
  file keeps the last known data with `status: "removed"`, `removed_at` (the
  London date the script first found it gone), `available_until` (removed_at
  plus 30 days) and `finance: null`; the file is deleted once today is past
  `available_until`. A car in stock has `status: "in_stock"` and both dates
  null; one that comes back is in_stock again with fresh data. So a 404 means
  "not in stock and not in the last 30 days".
- **`lookup/_history.json` is the ledger** (`first_seen`, `last_seen`,
  `removed_at` per reg, London dates). It is committed but, starting with an
  underscore, Jekyll does not publish it. Do not delete it: without it every
  car looks new and the 30 day clock restarts.
- **Idempotent and guarded.** Reg files carry no timestamp and `generated_at`
  only moves on a real change or the first run of a London day, so running it
  twice in a day writes nothing the second time. It refuses to write and exits
  1 if today's stock has fewer than 50 cars, more than 40% of yesterday's cars
  vanish at once, or a stock file is missing or unreadable, rather than mark
  good cars as removed. `LOOKUP_TODAY=YYYY-MM-DD` overrides the date for tests.
- **Run it after every stock or quote refresh**: `node scripts/build-lookup.mjs`
  then commit all of `lookup/`, including `lookup/_history.json`, `recent.json`
  and any deleted reg files.
- `lookup/widget.js` is a drop in script the colleague's site loads from here;
  it fills a reg box's sibling fields and fires a `dsc:car` event. It never
  fills finance (a monthly figure needs its full representative example).
  GitHub Pages serves everything with `Access-Control-Allow-Origin: *`, which
  is what lets another site fetch the JSON.

### Walkaround video and 360 spin - aos-media.js

Added 8 October 2026 at Dan's request. Hedin film most used BMWs for
AutoOnShow: a walkaround video and a 125 frame exterior spin. Neither stock
file carries them, so **`aos-media.js`** (one shared script, `window.aosMedia`)
builds the address from the reg and the browser asks AutoOnShow's CDN
directly. Used on `stock.html` (each card's photo area), `MBG.html`, the Find
my BMW used result cards (`fmb.js`, only after the gate unlocks) and
`lookup/` (badges on the list cards, the player in the detail view).

- **Addresses.** `https://eu.cdn.autosonshow.tv/{library}/bmwforecourt/{REG}/video_med.mp4`
  and `.../360_{frame}.jpg`, frame padded to at least two digits (`360_01` to
  `360_125`). REG is uppercase letters and digits only. No query string is
  needed. `internal01.jpg` in the same folder is an interior still, never a
  spin frame.
- **Libraries**: 3927 Ruxley, 3924 Bromley, 3925 Enfield, 3929 Woolwich,
  4974 Blackheath. The stock files hold no branch, so a forecourt car
  (`hedin-stock-snapshot.json`, `c._home`, lookup `source: forecourt`) tries
  3927, 3924, 3925, 3929, 4974 and a group car tries 3924, 3925, 3929, 4974,
  3927, for the video **and** the spin (the appointments app only tries two
  for video; group cars turn up at 3925 and 3929, so all five are tried). A
  missing file answers **403 AccessDenied**, not 404. First file that loads
  wins.
- **Checks.** The spin goes first: frame 1 only, via `new Image()` (8
  seconds a library). **A car with a spin gets the Video button straight
  away** and no hidden video check runs: iPhones (Low Power Mode, data saver)
  often never preload a `<video>` nobody can see, so a hidden check there
  times out and the button went missing (8 October). Only a car with no spin
  gets the hidden `<video preload=metadata muted playsinline>` check
  (`loadedmetadata` found, `error` next library, 8 seconds no answer).
- **The tap does the rest.** `openVideo()` sets the src and calls `play()`
  synchronously inside the tap (iOS needs that), trying the spin's library
  first. A 403 moves on to the next library (muted if iOS refuses an
  unprompted start; the walkarounds have no sound); if none has it the photo
  comes back quietly and the Video button goes for that car.
- **The session cache** (`sessionStorage`, prefix `aos2:`, keys `v:REG` and
  `s:REG`) holds the library, or '' only when every library answered "not
  here". A check where any library never answered, or one cancelled because
  the car left the screen, stores nothing. The prefix moved from `aos:` to
  `aos2:` because the first version stored '' for timed out iPhone checks.
  Pages load `aos-media.js?v=N`; bump N with a behaviour change.
- **Only cars on screen are checked**: one IntersectionObserver, a 250ms
  dwell so a fast scroll does not fire checks, and a car that leaves the
  screen cancels its check. On 8 October a phone scrolling 3,000px down
  stock.html checked 4 of 81 cars. Never check the whole list.
- **Markup.** A page marks a photo area with `data-aos-reg`, `data-aos-src`
  (`forecourt` or `group`) and optionally `data-aos-mode="badges"` (plain
  labels, for a card that is itself a link), then calls `aosMedia.scan(root)`
  after it renders. Nothing shows until a file is confirmed: then a small
  "Video" and/or "360" button sits in the corner. Tapping one opens the
  player or the spin **over the photo**, with a "Photos" button to go back;
  photo arrows and thumbnails call `aosMedia.leave(area)`.
- **The spin** swaps one `<img>` src. About 8px of drag is one frame,
  dragging right goes forward, both ends wrap, the arrow buttons and the
  keyboard arrows step, Escape leaves. It assumes 125 frames until one fails,
  then `count = failedFrame - 1` (most cars are 122 to 124, found from the
  preload of frames 124 and 125 behind frame 1). Only frames two behind to
  twelve ahead are fetched. `touch-action: pan-y` keeps the page scrolling
  on a phone; `user-select: none` and `draggable=false` stop the blue
  highlight.
- **Not used, deliberately**: the `br-api.aos.tv` API (it needs the BMW
  page's bearer token; do not scrape or republish it), the worker (no
  proxying), Firebase. No page has a Content-Security-Policy today; if one is
  added it needs `media-src` and `img-src` for `https://eu.cdn.autosonshow.tv`.
- **GA4**: `video_play {reg, library, page}` on the first play of an opened
  video, `spin_open {reg, library, page}`.
- Coverage on 8 October: 14 of 15 sampled cars had both (9 of 10 forecourt
  cars at 3927, one at 3929; group cars at 3924, 3925 and 3929).

### New car headroom - lookup/new-headroom/ (INTERNAL ONLY)
Added 21 October 2026 for Dan. `lookup/new-headroom/index.html` reads `lookup/new-stock.json` and `lookup/new-stock-quotes.json` in the browser, so it is current after every morning run with no build step (nothing to add to the routine). Standard price: the car's own price when the locator `dealer_price` flag is off (`retailer_price` false, confidence high); otherwise the median of standard priced cars with the same `description` (medium with 2+, low with 1, none with 0, when the current price is treated as standard). Floor = standard less the max discount (default 10%, editable). Monthly at floor lowers the credit by the price cut on the quote's own deposit, APR, 47 payments and final payment; it is an internal estimate, never a quote. Budget filter by max monthly and/or max cash price. Never show to customers: `noindex,nofollow`, covered by `Disallow: /lookup/`, out of `sitemap.xml`, never linked from a public page.

### New cars, ready to build - lookup/new-stock.json and new-cars.html

`automation/new-stock.py` reads the BMW New Car Locator for retailer **22181,
Hedin Automotive Ruxley**, and writes `lookup/new-stock.json`: the new car
equivalent of the used `lookup/stock.json` that Hedin Appointments already
reads. `new-cars.html` is the customer facing search over it. First run,
8 October 2026: 58 models, 8 requests, **80 cars**.

**These are physical cars, already built and unregistered** (Dan, 8 October).
Not factory orders and not build slots: the locator calls the wait a lead time
because it is delivery, not manufacture. The first version of the page said
"ready to build" and "the new cars BMW will build for us", which was wrong in
the way that matters to a customer deciding whether to wait. The copy says
brand new, already built, unregistered. Keep it that way.

**It is a script on the morning routine, not a Cloudflare Worker.** The brief
asked for a Worker publishing to `https://dan-sells.co.uk/lookup/new-stock.json`,
and that cannot work: the URL is GitHub Pages serving this repo and a Worker
cannot write a file into it. A Worker would have to publish to its own
workers.dev address, which every reader would then need repointing at. Doing
it here keeps the URL the brief asked for and the same history and review as
the used files.

The source has four traps, all confirmed against the live locator rather than
assumed:

- **`https://stock.bmw.co.uk/retailer/22181` is the search form, not a list.**
  The cars come from `/results`, which only answers to `Accept:
  application/json`. The `data-modelno` ids are read off that form **every
  run**: a model whose id is not in the query is absent from the results, so a
  newly stocked model would go missing silently rather than loudly.
- **`monthly_max` is the string `none`, base64 encoded**, not a high number. A
  numeric cap quietly drops cars. `f`, `monthly_min`, `monthly_max` and
  `debug` are all base64 of a plain string; the model ids are plain numbers.
- **The paging offset lives in the `_new_car_stock_tool_session` cookie.**
  `/results/more` without it is a 500, and two requests in parallel share one
  offset and lose a page, so the pages are fetched strictly one at a time. A
  500 means the session was lost rather than that the list ended: the whole
  run restarts from `/results`, because keeping the partial list would publish
  a short catalogue and mark everything after the break as removed.
- **Image urls are copied byte for byte.** They are 600 to 900 character
  configurator renders carrying `%25`, and decoding one turns it into a 404.
  They render the **specification**, not the physical car, so two identical
  orders share a url.

Other things it has to keep:

- **The order number is the key.** There is no registration and no readable
  VIN; `vin` and `iv` are opaque tokens and are not published. `order_number`
  is base64 of the digits and anything that is not 6 to 8 digits is dropped.
- **A car is kept for 30 days after the locator drops it**, in `removed` on the
  same file, with `removed_at` the London date it left. The clock runs from the
  day it **left**, not the day it arrived: gone on 8 October, still listed on
  7 November, gone on 8 November. A car that comes back leaves `removed`.
- **A short run never empties the catalogue.** Under 50 cars, or no model ids,
  is treated as a broken run and yesterday's file is kept. Only a full
  successful pull updates `removed`, or one bad minute at BMW would mark all 80
  cars as gone.
- **Entities are unescaped on the way in.** The feed sends
  `BMW&nbsp;Individual Tanzanite Blue`; markup in a data file is wrong whether
  the page escapes it or not.
- **The monthly payment and its representative example.** Dan asked for the
  monthlies to be visible on 8 October. The first answer here was that it could
  not be done; that answer was wrong in one specific way and the correction is
  worth keeping, because it is the only calculated payment on this site that
  the lender did not hand us directly.
  - **BMW's own figures, not ours**: the monthly (`monthly_finance_payment`),
    the APR per car (`monthly_apr`, running 2.9 / 3.9 / 4.9 / 5.9 on the first
    run) and the cash price. These are published per car and are copied, never
    touched.
  - **BMW's own terms, read off the page every run** by `finance_terms()`:
    **BMW Select (PCP), 48 months, £4,500 deposit, 8,000 miles a year**. The
    first look missed the mileage because the page carries the *template*
    (`%{default_annual_mileage}`) as well as the filled sentence; the filled
    one is there, in `finance_disclaimer`, and only the filled one is read. A
    run where the page gives only the template writes no example at all rather
    than assuming last week's deposit still applies.
  - **Worked out by `example_for()`**: the optional final payment, the total
    amount payable and the total charge for credit. Discount the payments at
    the effective monthly rate the APR implies, take that off the credit, carry
    the remainder to the end of the term; the other two then follow by
    addition.
  Three pieces of evidence, all measured rather than argued, are why this is
  allowed to reach a customer when "never calculate a payment here" is the
  standing rule:
  - **It was checked against the lender.** The same sum run against all 301
    real BMW Financial Services quotes in `stock-finance.json` reproduces the
    lender's own optional final payment with a **median error of 15p and a
    worst case of 29p**; every one of the 301 is within a pound.
  - **47 payments on a 48 month term is the lender's convention**, not a
    guess: every one of those 301 quotes has exactly one fewer regular payment
    than its term.
  - **The answers behave like a residual table, which is the real test.** BMW
    set a residual by derivative and mileage, not by how a car is optioned, so
    cars of one derivative should land near the same figure **in pounds**
    however far apart their prices are. They do: ten 120 M Sports spread over
    £1,708 of price all land within **£1** of £14,811; three M5 Saloons spread
    over £17,103 land within £414; the XMs within £359 over £7,315. A wrong
    deposit or term would scatter them, and this is the check to re-run if the
    figures are ever doubted.
  **What is still not ours, and must not be invented: the excess mileage
  charge.** The locator publishes no rate at all, and across the 301 real
  quotes it runs from 4.1p to 28.4p a mile with no relation to anything we
  hold. It is a term of the agreement and a required item of the example, so
  a car without it shows no monthly (see `finOk`). Do not fill it in with a
  plausible figure.
  **Guards**, neither optional: a residual outside `RESIDUAL_BAND` (20% to 70%
  of the cash price) is dropped and the car falls back to "message me for a
  quote", the same rule `car-details.py` keeps for an absurd harvested figure;
  and the card states in its own words that the three derived figures are
  worked out from BMW's published ones and are **not a quotation**.
  **The sum lives in `new-stock.py`, not in the page**, and is written into the
  JSON as `finance_example`. That is deliberate: the colleague backend reads
  the same file, and a finance rule that drifts between two copies is the
  mistake this repo has already made with `shrinkShot`/`shrink` and `clipKey`.
  It is a different sum from `dsfinance.js`, which interpolates between quotes
  the lender gave; this one recovers a term the lender did not publish.
  **The Codeweavers route was tested, not assumed.** `Status: 'New'` with the
  OTR price and no registration validates against the same endpoint
  `stock-finance.py` uses, and the lender answers "Please contact us directly
  for finance information", which is its ordinary decline. The likely reason
  is the missing VIN: the locator encrypts it (`vin` plus an `iv`, AES, not a
  readable VIN) and there is no per-car URL on stock.bmw.co.uk to read one
  from. Hedin's own site has no new car listings to read one off either
  (`/buy-car/new-cars` is a client side shell with no `car_` objects on it).
  **If a VIN per order number can be got out of Hedin's own system, prefer
  that route**: it reuses a pipeline that already has compliance sign-off and
  returns the final payment, the total payable and the excess mileage rate
  from the lender directly, so nothing would need deriving.
  **Sign-off: Dan confirmed 11 Oct 2026: the new car finance figures are
  BMW's own quotes and are signed off.** Note for whoever touches this next:
  the monthly, APR and cash price are BMW's; the optional final payment, total
  payable and charge for credit are still derived by `example_for()`, and the
  excess mileage rate is not in the data at all.
- **`NEW_FINANCE_APPROVED` (new-cars.html, set true 11 Oct 2026)** is the one
  switch for every new car monthly on that page: card, "Monthly, lowest first"
  sort, WhatsApp prefill and page note. Even when true, `finOk(c)`, which is
  now a thin call to `dsFin.newOk` in `dsfinance.js` so this page, today's
  offers and the morning's card job cannot drift apart, shows a
  monthly only if the car's own quote has every item of the
  representative example as a number (monthly, payments, term_months,
  cash_price, deposit, amount_of_credit, final_payment, total_payable,
  annual_mileage, excess_pence, apr) plus lender and product; the record adds
  up (cash = deposit + any `deposit_contribution` + credit; total = deposit +
  payments x monthly + final; monthly, APR and price match the car's top level
  fields); and `generated_at` is under `FIN_MAX_AGE_DAYS` (3) old. Anything
  else shows the cash price and "Finance available. I'll send you a
  personalised quote." The example is shown open, in the same words and order
  as `dsfinance.js` `repExample`, with the Hedin / ITC credit broker statement.
  Never fill a missing item with a plausible figure, and never show the £24
  per £1,000 rule to a customer: it is for matching only.
- **New car lender quotes (12 Oct 2026, Dan chose this).** The card figures
  are no longer `finance_example` (derived, no excess rate). Each car's own
  page on stock.bmw.co.uk (`/vehicle/<vin>/<iv>?dn=22181&f=dHJ1ZQ%3D%3D`,
  the locator's opaque vin/iv passed through URL encoded) loads a BMW
  Financial Services quote via Codeweavers whose response carries the plain
  VIN (`Vehicle.Physical.Vin`) and a full PCP example: £4,500 deposit, 48
  months, 47 payments, **10,000 miles a year** (the locator's own monthly is
  on 8,000, so the two differ; show only the quote's). 
  `automation/new-stock-urls.py` lists the page links (never committed),
  `automation/new-stock-quotes.mjs` opens each page once in headless Chrome,
  one at a time with pauses, and records the VIN and the PCP quote into
  `lookup/new-stock-quotes.json` keyed by order number. **Scheduled since
  18 October 2026**: `.github/workflows/new-car-quotes.yml` runs it off the
  morning's own push of `lookup/new-stock.json` (cron 09:47 UTC as a
  backstop), then builds the day's brand new cards, and commits both. It was
  recorded here as unschedulable because the box token has no `workflow`
  scope; a session can push a workflow, which is how `daily-lookup.yml` got
  there, and the same applied here.
  **Why that mattered, not tidiness.** A brand new monthly is shown only
  while the quotes file is under three days old, so an unrun job does not
  look broken, it looks like a page with no finance on it: written by hand on
  12 October, by 18 October all 70 cars read "Finance available, I'll send
  you a personalised quote" with 70 perfectly good quotes in the file, valid
  to 4 January. Nothing outside the repo could tell the difference, which is
  the argument for the job failing loudly when it cannot quote. `new-cars.html` reads it as `c._q`; `finOk`
  checks every field, cash = deposit + contribution + credit, total =
  deposit + payments x monthly + final, total = cash + charge, quote cash
  within £1 of the card price, `valid_to` in the future and the quotes file
  under 3 days old. **Hard rules:** never decrypt or reverse engineer vin/iv
  or pull keys out of BMW or Codeweavers JS; never call those APIs directly or
  change quote parameters (that is why the mileage is 10,000, not Dan's
  8,000); record only what the page's own requests return; never commit keys,
  tokens or quote ids. The used route (`stock-finance.py`, Hedin listings)
  cannot quote new cars: a new VIN is declined as "missing from the
  inclusion list". How-to for other agents:
  site-review/newfin/bmw-new-car-vin-quote-howto.md on the box.
- **Ask for a personalised quotation.** The figures above that button are BMW's
  example on BMW's own fixed terms, and nobody buys on those terms, so the
  button asks for the real one. It opens the **site contact modal** rather than
  WhatsApp, because the card already carries a WhatsApp button and two of those
  is one decision too many, and it presets the message with the car, the order
  number and the three things Dan cannot quote without: deposit, annual mileage
  and term. GA `new_car_quote_request`.
- **There is no RRP in the locator, and one must not be invented.** Dan asked
  for the list price struck through beside the offer price on 8 October. The
  whole payload was checked: there is **one** price a car
  (`visible_cash_price`, which BMW's own tooltip says is the on the road price)
  and a `dealer_price` boolean, true on 39 of the 80 and false on 41. There is
  no second price anywhere in the results envelope, and the locator has no per
  car route to read one off: the only paths on the whole page are `/results`
  and the retailer form.
  So the flag is published as `retailer_price` and the card says **which kind
  of price it is**, "Hedin Ruxley price, on the road" or "BMW on the road
  price", and claims no saving. `priceBlock()` already draws the struck through
  figure and a "You save" line the moment a car carries a `list_price`, so the
  day a list price per order number comes out of Hedin's system that is the one
  place to fill in. Do not derive one: under the CMA's pricing guidance a
  struck through price has to be one that was genuinely charged, so it is not
  a number to work out, it is a fact to look up.
- **The specification is published in the four parts BMW keep it in**:
  `options` (the extras this car was ordered with, median 2), `packages`,
  `standard` (median 22, max 35) and `standard_packages`. The `standard` flag
  on each entry agrees exactly with the list it sits in, so the lists are kept
  apart and the flag is not stored. Option **photographs are not stored**: 22
  options a car at 700 characters a url is a megabyte on a file a phone
  downloads, for pictures of a wheel. `options` keeps its old meaning because
  the colleague contract already reads it.
  The list is built the first time its `<details>` is opened, the same rule
  `stock.html` keeps, and it is in the search haystack, which is what makes the
  search box worth having here as it was there: "harman" finds 23 cars,
  "heated seats" 73.
- **Share this search.** Every filter, the sort and the search box already live
  in the query string, so the current URL **is** the search and the share is a
  one line summary plus that link ("11 brand new BMWs matching 1 Series:").
  Native share where the phone has one, clipboard otherwise, and an honest
  "Copy the address bar" when neither is allowed. GA `new_car_share`.
- **The phone filter sheet measures the chrome, it does not assume it.**
  `fitSheet()` reads the header's own bottom and the sticky bar's height into
  `--nc-top` and `--nc-bot` when the sheet opens, on resize and while it is
  open and the page scrolls. A hard coded 76px was wrong by the header's 1px
  border on the first measurement, and would be wrong by more the first time
  somebody edits `partials/header2.html`, which this page does not own. The
  failure is not cosmetic: the sheet covering the header hides the menu, which
  is the way out of the sheet.
- **`window.ncDebug`** exposes `shareText`, `quoteMsg`, `byOrder`, `fitSheet`,
  `shown` and `sel` for the tests, the same seam `fmb.js` gives. A headless
  browser will not honestly answer for `navigator.share` or the clipboard, so
  the tests check what the page *would* say through that seam and check the
  button separately.
- **The locator gives a 0 to 62 time**, which the used stock does not, so the
  page can sort on it. Do not copy that figure onto a used car: the quiz uses
  horsepower per tonne precisely because no used source publishes one.
- **The card gallery fetches only the picture on screen**, the same rule
  `stock.html` keeps: one `<img>` and the arrows set its `src`. 80 cards times
  five configurator renders is a lot of picture nobody asked for. The urls ride
  on the element in `data-pics` rather than in a closure, so a redraw cannot
  lose them.
- `confirmed_delivery_date_to` is left out: on a car whose availability read
  1 to 3 weeks it was already in the past. The week range is published instead.
- The page is **`noindex` for now** and deliberately not in `robots.txt`, so
  Google can see the noindex (the same reasoning as the funnel steps). It is
  not in `sitemap.xml`. Make it public when Dan says so.

**What a colleague's system draws on.** Two surfaces, the same pair the used
cars give:

- **`lookup/new-stock.json`**, the whole catalogue in one request, in the shape
  the brief defined: `cars` as an array and the 30 day `removed` list beside
  it. That shape is a contract somebody else already wrote against, so it is
  left exactly as specified even though the used `stock.json` keys its cars by
  reg instead.
- **`lookup/order/<ORDER>.json`**, one file a car, which is
  `lookup/reg/<REG>.json` for new stock. The key is the BMW order number
  because there is no registration and no readable VIN. Each carries the same
  three fields the used contract uses, `status` (`in_stock` or `removed`),
  `removed_at` and `available_until`, null where they do not apply, so **a 404
  means "not in stock and not in the last 30 days"** exactly as it does for a
  reg. `new-stock.py` writes both, from one pull and one ledger: a second
  source of truth for "what left when" would drift.

  A file is rewritten only when its content changed and carries **no
  `generated_at`**, so an ordinary morning touches nothing and the daily diff
  stays readable. Files past the 30 days are deleted, which is what makes the
  404 mean anything. Do not add a timestamp to these.

  Both surfaces carry `finance_example` per car and `finance_terms` on the
  catalogue. A colleague's page showing the monthly **must show the whole
  example with it**, the way `stock.html` does: that is the condition the
  figure is published under, not a presentational preference.

### Today's offers - todays-offers.html

Dan asked on 11 October for the daily used car cards and a couple of new cars
on one page that rotates daily, where a customer claims an offer on the day it
is there and he gets a message with everything he needs.

**It adds no automation at all, and that is the point.** The used offers are
the three cars the morning routine already picks for the Instagram finance
cards (`finance-posts/index.json`): they already rotate, already carry a 21 day
cooldown so one car cannot come round twice in three weeks, and already hold a
live lender quote with a quote reference. So the page shows exactly the cars
that morning's posts show, which is what somebody who saw the post is looking
for, and the morning does no more work than it did yesterday.

- **The brand new pair comes off the London date alone** (`newPair()`, an FNV
  hash of the date into the order-number-sorted list), the way the board picks
  its forecourt six: every visitor on a day sees the same two, it rolls at
  midnight with nobody pressing anything, and there is no state to keep. Two
  different models where the stock allows it, because two 1 Series side by side
  is one offer rather than two.
- **The day is London's**, not UTC and not the visitor's clock, so two people
  in different time zones see the same offer. The countdown is built by asking
  what London says the time is and taking the rest of the day off the clock, so
  it needs no table of when the clocks change, and when it runs out the page
  reloads itself onto the new day rather than leaving yesterday's car
  claimable.
- **A used monthly figure carries the lender's whole representative example**,
  read from `stock-finance.json` through `dsfinance.js` and only while
  `FN.live()` says the quote stands. **A brand new card shows no monthly at
  all**: BMW publish one but no deposit, term or final payment that could make
  a compliant example, and the figures `new-stock.py` derives are explicitly
  not a quotation. Same rule the Find my BMW matcher keeps. The cash price and
  which kind of price it is go on the card instead.
- **The claim is one Formspree submission**, `form: todays-offer`, guarded by
  `localStorage` per offer reference (`OFFER-YYMMDD-REG`) so a refresh or a
  double tap cannot fire a second: Formspree is rationed and a claim is the one
  message this page exists to send. It carries the car, the reg or order
  number, the price, the monthly, the deposit, the term, the APR, the quote
  reference, the whole representative example, the customer and the day, so
  Dan can act on the email without opening anything. `_replyto` is the
  customer's email or Dan's Hedin address, never a noreply on a domain with no
  MX. A failure keeps the form with Try again and a WhatsApp link, the same
  shape the Find my BMW gate uses; success shows WhatsApp prefilled with the
  same detail.
- **If the morning's cards have not landed**, the newest day in the file is
  shown and the page says so in words rather than calling an older car today's
  offer.
- **This page is the daily share, not the cards** (Dan, 11 October: "I plan on
  sharing the page link daily instead of the cards, so make it customer
  friendly"). That makes it the thing a customer opens from Instagram or
  WhatsApp rather than an internal convenience, so it carries a real gallery,
  a full page view per car, and a way out for the four in five it will not
  suit.
  - **Each card is a gallery**, one `<img>` whose src the arrows set, with the
    urls on the element in `data-pics` rather than in a closure. Five cars
    times six photographs is a lot of picture nobody asked for, which is the
    rule `stock.html` and `new-cars.html` both keep. Stepping a photograph
    calls `aosMedia.leave()` first, because the 360 may be open over it.
  - **A tap anywhere else opens the car full page** (`#toCar`): the 360 where
    AutoOnShow has one, opened by `autoSpin()` waiting for aos-media's own
    button rather than assuming a time, then the price, the facts, the figures,
    the specification and the claim underneath. One column at every width. It
    draws at **z-index 420**, above the site header's 200 and the sticky bar's
    150, and hides both while it is open: at 80 the header bled straight
    through its top bar.
  - **A claim made in either place shows in the other** (`paintEverywhere`), or
    somebody who goes back is asked again for something Dan already has.
    `claimClick()` is one description of what a tap on those controls means, so
    the card and the full page view cannot drift apart.
  - **WhatsApp sits beside the claim, not only after it**, because it is the
    primary action everywhere else on this site and this link is itself shared
    over WhatsApp. A "Not quite the one?" block closes the page with WhatsApp,
    all the approved used stock and Find my BMW, since five cars will not suit
    most people who open it.
- **A brand new card now shows the lender's monthly** (18 October). It used to
  show no monthly at all, because when this page was built BMW published a
  payment with no deposit, term or final payment that could make a compliant
  example. That stopped being true on 12 October, when `new-stock-quotes.mjs`
  began recording BMW Financial Services' own quote per car. So a brand new
  card shows the payment on exactly the terms `new-cars.html` shows it, with
  the whole representative example open beside it, and only while
  `dsFin.newOk` passes: every item present, the quote adding up three ways
  and agreeing with the car's price, inside its own `valid_to`, and the
  quotes file under three days old. Anything else is the cash price, which
  kind of price it is, and a personalised quote line, which is where this
  page started. The checks and the wording live in **`dsfinance.js`**
  (`newOk`, `newRep`, `BROKER`), lifted out of `new-cars.html` so the two
  pages and the morning's card job cannot drift apart.
- **The pair is picked by `new-pair.js`, which the card job runs too.** The
  rule used to sit inside `todays-offers.js`; it now sits in one file that
  both the browser and node read, because the morning builds an Instagram
  card for each of the two and a card for a car the page is not offering
  would be worse than no card.
- **Dan's own cards are on the page he opens every morning** (Dan, 16 October:
  "bring back the offer images that I can share on my insta"). The images were
  never lost: the morning routine writes the three 1080x1920 story cards into
  `finance-posts/` every day, and they are the same three cars this page
  shows. What went when he started sharing the page link instead of the cards
  was his route to them. `postsBlock()` draws a staff panel under the hero
  with each card, its figures, its caption, Save image, Copy caption and, on a
  phone whose share sheet takes files, one Share button that hands the JPEG
  straight to Instagram with the caption on the clipboard. A quote that has
  lapsed is flagged **do not post** and one ending within five days is flagged
  too, because the whole point of the card is a rate somebody can still have.
  It is `?dan=1` once (`links.html` opens it that way) and then remembered in
  `localStorage.dsOfferPosts`, so the link he shares with customers is exactly
  what it was; `?dan=0` or Hide this turns it off. A tidiness gate, not a
  secret, the way `finance-posts.html` already is.
  **The brand new pair has its own cards since 18 October**, built by
  `automation/new-car-post.py` on the morning routine and read from
  `finance-posts/new-index.json`, so the panel offers all five of the day's
  offers the same way. A card could not be drawn in the browser: BMW's
  configurator renders come back with no `Access-Control-Allow-Origin` header
  (checked 16 October), so a canvas drawn from one cannot be exported. Where
  the morning has not built one, the panel still falls back to a generated
  caption and a link to BMW's own photograph.
- `noindex, follow`, out of `sitemap.xml`, and deliberately **not** in
  `robots.txt`, so Google can see the noindex (the funnel step reasoning).
  It stays noindex even though Dan shares it daily: the content changes every
  midnight, so an indexed snapshot would promise a car that has moved on.
  Linked from the Today section of `links.html`. GA `offers_view`,
  `offer_claim_open`, `offer_claim`, `offer_claim_error`, `offer_whatsapp`,
  `offer_car_view`, `offer_ask_whatsapp`, `offer_share` (the "Share today's offers on WhatsApp" button in the Not quite the one block, wa.me with no number so they pick the friend), and, on the staff panel only, `offer_post_panel`, `offer_post_share`, `offer_post_save` and `offer_post_caption`. The representative example renders `open` on this page (11 October review): it is the page Dan promotes daily, so the example sits in plain view beside every used monthly rather than behind a tap. `window.toDebug` is the test seam.

### The daily routines, and what owns what

Six Routines and one workflow run this site. Reviewed 11 October 2026:

- **06:00 UTC, new car stock.** `new-stock.py`, about a minute.
- **07:00 UTC, the big one.** Snapshot, group list, car details, images, the
  three finance cards, then the quotes and the ladder. Twenty minutes to an
  hour and a half, the quote run being nearly all of it.
- **09:20 UTC, the sanity check.** Read only. It used to run at 07:30, inside
  the window the quote job is still working in: on 10 October the quotes were
  not committed until 08:50 and on 11 October not until 09:36, so the check was
  reading a half finished morning and its "roughly twenty minutes" was wrong.
- **09:00 UTC, the current opportunities post.**
- **18:00 UTC every other day, the BMW Mad Product drop.**
- **`new-car-quotes.yml`**, which owns `lookup/new-stock-quotes.json` and the
  brand new story cards. Triggered by the morning's push of
  `lookup/new-stock.json`, with a 09:47 UTC cron behind it. It opens each
  car's own page on stock.bmw.co.uk once in headless Chrome to record the
  lender's quote, about 15 minutes for 70 cars, then runs
  `automation/new-car-post.py`. A refused quote run keeps yesterday's file
  and still fails the run at the end, so a quiet failure cannot leave the new
  car pages without finance for days, which is exactly what happened between
  12 and 18 October.
- **`daily-lookup.yml`**, which owns `lookup/` and `automation/stock-arrivals.json`.
  **It is triggered by the morning's own commits, not only by its cron.** A
  scheduled workflow fires when GitHub gets round to it, and on this repo that
  was 14:26 and 14:53 on consecutive days against a `15 8` cron, so the lookup
  a colleague's booking system reads sat a whole morning behind the stock it is
  built from. The push trigger watches the four stock files; it cannot loop,
  because a push made with `GITHUB_TOKEN` starts no workflow and the files this
  job writes are not among the four anyway. The cron stays as a backstop.

**Pushes to main are rationed (10 November 2026).** Every push to main
rebuilds and redeploys the whole Pages site, and a push that lands while a
build is running cancels it: 27 October to 10 November saw 785 Pages builds,
269 cancelled and 21 failed. So automated pushes keep to their own minutes of
the hour (the map is at the top of `scripts/pages-slot.sh`):
`daily-refresh.py` commits each part and pushes ONCE at the end;
`daily-lookup.yml` waits ten quiet minutes after a stock push (a newer push
cancels the waiting run) and pushes at :40 to :47; `new-car-quotes.yml`
pushes at :18 to :26. Both workflows also wait for a running Pages build and
for main to be at least eight minutes quiet. A new automated job that pushes
to main should take a free slot the same way, commit only when something
other than a timestamp changed, and never push on the hour.

Two things found in that review that are Dan's call rather than this repo's:
the 08:00 Instagram draft Routine still reads `offers.html` for its car list,
and that page has been a 574 byte redirect stub since 8 October, so it has
nothing to draw on; and `new-stock.py` was being run twice a day, once at 06:00
and again as Part Five of the 07:00 Routine, for an identical answer.

### The rest of the group's stock - hedin-group-stock.json

`stock.html` opens on Dan's own forecourt and nothing else. Underneath that
list sits **"Not seeing what you are looking for? Click here to unlock our
other stock"**, which merges in every other used BMW the group has -
`automation/hedin-group-stock.json`, written by `automation/group-stock.py`.

- **BMW only** (Dan's ruling). The same Hedin site sells Mercedes-Benz, MINI
  and smart, and the fetcher drops all three: this is Dan's BMW stock list, and
  a Mercedes appearing behind the button is not what somebody who came for a
  BMW is asking to see. The filter is enforced twice - once when building each
  record, then again as a refusal to write the file at all if a non-BMW
  survived.
- **Two files, never one.** The Ruxley snapshot keeps its shape, its fields,
  its daily job and every reader it already has (the board's forecourt view,
  the finance cards, the quote job). The group list is a second file beside it,
  so a failure fetching the other branches' cars can never cost the list Dan
  actually sends. The page loads it quietly and holds it in `MORE` until the
  button is tapped; if it does not load, the button never appears and the page
  is exactly what it was.
- **Dan's cars always sort first.** `_home` is the primary sort key in
  `render()`, so unlocking adds cars *underneath* rather than shuffling his own
  stock down the page - which is the whole point of the ordering.
- **Neither file records where a car is** (Dan's ruling). Hedin's payload gives
  `car_site_city`; the fetcher uses it only to exclude the Ruxley cars and
  never writes it out. This repo is public, so a branch written into the file
  is a branch published to anyone who fetches it, and the button exists so the
  enquiry comes to Dan. The Hedin listing each card links to says where the car
  is, which is Hedin's to publish.
- **The daily Instagram finance cards are Ruxley only** (Dan's ruling) and
  must stay that way. `automation/finance-post.py` picks from
  `hedin-stock-snapshot.json` and never from `hedin-group-stock.json` - the
  cards advertise cars Dan sells off his own forecourt. The two files sit
  beside each other with the same shape, so pointing the card job at the wrong
  one is an easy accident, and the result is Dan posting a monthly payment on a
  car that is not his to sell.
- **The unlocked cars carry finance examples too** (Dan asked for this on 28
  September). `automation/stock-finance.py` reads both stock files and writes
  one `stock-finance.json` keyed by listing id, so a car shows its example the
  moment the button is pressed - the page needed no change at all, because
  every card already looks its own quote up by id. The lender quotes other
  branches' cars through the same Codeweavers path (checked against five cars
  from £12k to £98k before this was wired up) and declines older ones exactly
  as it declines older Ruxley stock, which the page already handles.
  `unlock()` has to call `attachMonthly()` after merging: `_monthly` is what
  the monthly filter and sorts read, it is stamped on when the quotes arrive
  and when the snapshot loads, and both have happened by then - so without it
  the newly merged cars look unquoted to the filter while their own cards
  plainly show a monthly payment.
  The run is about 2 seconds a car, so 318 cars is roughly eleven minutes.
- **Both stock files are on the morning routine, and it is TWO Routines.**
  "Daily Stock Refresh + Group Stock + Finance Cards + Stock Quotes" runs at
  07:00 and finishes about 07:56, five parts in order, each its own commit and
  push: the Ruxley snapshot, then `group-stock.py` with `car-details.py` and
  `stock-images.py`, then the Instagram cards, then `stock-finance.py`, then
  `new-stock.py`. The group list sits before the quote run deliberately,
  because the quote job reads it. ("Daily New Car Stock Pull" also runs
  `new-stock.py` on its own at 06:00; running it twice a day is deliberate.)
  Then **`.github/workflows/daily-lookup.yml` at 08:15 UTC** runs
  `node scripts/build-lookup.mjs` and `python3 automation/stock-arrivals.py`
  and commits what changed. About 25 seconds.
  **It is a GitHub Actions workflow and not a Routine, deliberately.** These
  two were written up here as a "fifth and sixth step" of the big Routine and
  never added to its instructions, so for the whole of their existence they
  ran only when somebody ran them by hand: on 9 October 2026 the snapshot, the
  group list and the quotes all refreshed at 07:22 while `lookup/stock.json`
  still read 08:57 the previous morning, so a colleague's booking system was
  being handed yesterday's prices and the Fresh in badges were a day behind.
  **A note in this file is not a scheduled job.** A Routine was tried first and
  both test firings came up with no git checkout at all, which is a lot of
  moving parts to put behind `node x.mjs`. Neither script needs the network, a
  browser, a secret or any judgement, so GitHub, which already has the repo,
  is the right place for them. The workflow can be pushed from a session like
  this one, whatever the note on `finance-requote.yml` below says about the
  automation token.
  **`fetch-depth: 0` in that workflow is load bearing**, not a tidiness
  setting. `stock-arrivals.py` derives each car's arrival from the first
  morning its id appears in a committed snapshot, so a shallow clone reports
  whatever few days it holds as the whole history; the script refuses to run
  in one rather than write a confident wrong answer, so without the full depth
  the job fails outright every morning. Checked in a real run: it printed
  "144 cars, history from 2026-08-13 over 38 mornings".
  The arrivals script must run **after** the day's snapshot has been
  committed, not merely written, or the newest morning is missing from the
  history and yesterday's arrivals read as today's. Either script refusing
  leaves its own files alone, lets the other half push, and then fails the run
  so it is visible rather than silent. A group-list failure is not allowed to stop the rest: the script
  refuses to write rather than publish a bad list, and the routine is told to
  leave yesterday's file alone and carry on, since the page and the quote run
  are both happy with a day-old one.
- **The quote file prunes on a full run only.** A sold car's entry is never
  revisited, because the car has left both lists, so the file only ever grew.
  Pruning is skipped under `--only` and `--limit`: there the cars that were not
  asked about are not gone, just outside today's slice, and dropping them would
  empty the file.
- **The spec comes from each car's own listing page.** The unfiltered list
  page carries no colour, body, power, seats, doors or trim - only the Ruxley
  feed does - and without them the colour, body style and seats filters
  silently dropped every unlocked car: open the extra stock, choose Estate, and
  be shown Dan's own cars only, which reads as a broken button. `listing_spec()`
  reads them off the car's page, one fetch a car, done only for cars new to the
  file; the rest carry their spec across from yesterday, the way the Ruxley job
  carries an image across. `colour` is the marker for "this record was
  enriched".
- **Do not run TAIL over a listing-page model name.** `display_name(clean=True)`
  skips it. TAIL strips trailing body words, which is right for the list page's
  registration-document string ("2.0 20i MHT M Sport Auto xDrive Euro 6 (s/s)
  5dr") and wrong for the listing page's clean one: it turned every Gran Coupe
  into a "Gran" and every Active Tourer into an "Active", twenty-four cars on
  the first run, and broke the body-style filter, which reads "Gran Coupe" off
  the model name.
- **A listing page that returns no `car_` fields fails that car.** The wrong
  URL still came back big enough to pass the size check, so every car recorded
  a spec of nothing with no error - and because `colour` is the enrichment
  marker, tomorrow's run would have retried for ever. Better to drop the one
  car and let it be picked up next time.
- **The count check is against the site's own total**, read from a deliberately
  short page. The HTML carries several unrelated "x of y" pairs, so the total
  is the one whose first number is the count actually on that page - taking the
  largest made a complete list look short and the job refused to write it. Once
  every car fits on one page the counter stops being printed, which is why the
  total is read from a short page and the full list checked against it.
- **`?all=1` in the URL opens it unlocked**, so a list Dan has unlocked and
  shared arrives that way. `WANT_ALL` is read **once at load and never again**:
  the two fetches race, and the first `render()` calls `syncUrl()`, which
  rewrites the query string from the current state - at which point nothing is
  unlocked and the flag is dropped. Re-reading `location` afterwards says no,
  and the shared link opened locked.

### The model reference behind the quiz

`which-bmw.html` reasons about **models**, not individual cars, so it needs
figures the stock files do not carry. Three scripts build them, in this order,
and all three are safe to re-run:

1. **`automation/car-details.py`** already fetched each car's listing page for
   photographs and equipment; it now also keeps the boot in litres, kerb weight,
   CO2, electric range, power, seats, doors and first registration. No extra
   requests: the same page, more fields read off it.
2. **`automation/model-specs.py`** fetches outside dimensions, which Hedin do
   not publish at all, from Wikipedia infoboxes via `Special:Export` (the
   `api.php` endpoint is rate limited from here, the export view is not). Every
   row records the page and generation it came from. 24 of 24 families.
3. **`automation/model-table.py`** joins the lot into `bmw-models.json` plus a
   CSV, and **`automation/model-workbook.py`** writes `bmw-model-data.xlsx`
   for Dan: the models, every car, the daily snapshots from git, and a Notes
   sheet sourcing every column.

Things that bite, all of them found the hard way:

- **Hedin's unit labels are wrong, and the numbers are right.** Kerb weight is
  labelled lbs on a figure that is kilograms ("2,495 lbs" on a 2,495kg X5) and
  CO2 g/mile on a figure that is g/km. Checked against published figures for
  four cars across four fuel types. They are relabelled once on the way in, as
  `weight_kg` and `co2_gkm`, and the raw strings are **not** stored beside
  them: a wrong unit in a public file is a wrong unit waiting to reach a
  customer.
- **`car_fuel` is unusable** and is not harvested. It reads "Hybrid" for both a
  petrol 220i and a diesel X5 40d, which is why the snapshot derives its own
  `fuelGroup`.
- **Every harvested figure is bounded** (`SPEC` in `car-details.py`). Hedin
  publish a 5,271 litre boot for two of the three XMs, a car with a 527 litre
  boot. An out of range figure is dropped and named in the run, never clamped,
  because clamping invents a different wrong number. The XM therefore shows no
  boot figure at all, which is the honest answer and better than an absurd one.
- **Wikipedia markup has three traps.** Dimensions are `{{cvt}}` on some pages
  and `{{convert}}` on others; a model page lists every generation in
  chronological order, so the FIRST block is the oldest car on it (on the X3, a
  2003 E83); and a field can wrap several figures in a multi-line `{{ubl}}`,
  where the only thing marking a top-level key from a list item is that the key
  starts its line with `|`.
- **"BMW i3" is a disambiguation page.** The name now covers a 2026 Neue
  Klasse car, a China-only electric 3 Series and the 2013-2022 hatchback. The
  four in stock are the hatchback, and the quiz **never recommends it**: saying
  "an i3" would read as an offer of the new one.
- **There are no 0-62 times** in any source reachable from here, so pace is
  **horsepower per tonne** from Hedin's own power and kerb weight for that car,
  never the badge: a 2.5 tonne X5 40d and a 1.5 tonne 120 read alike on
  horsepower and feel nothing alike.
- **"Five adults in comfort" is width AND wheelbase**, 1,950mm and 2,970mm,
  fitted to Dan's ruling that this means "X5 and above" and reproducing it
  exactly. It deliberately excludes the 5 Series and i5, which are longer than
  an X5 but 104mm narrower across the back seat. Length alone would wave them
  through. The rule lives in `model-table.py`; change it there, not in the
  workbook, which is rebuilt from it.
- **The history only goes back as far as the file does.** The snapshot's first
  commit is 13 August 2026, so that is the whole of the stock history, and
  the Notes sheet says so rather than letting somebody assume otherwise. It
  grows by a row a day. (An earlier note here said 21 September: that was a
  truncated clone talking, see "Fresh in" above.)

### Find my BMW: brand new matches and no skipping (8 October 2026)

Dan asked for two things on 8 October, and both live in `fmb.js`.

**Every answer is the customer's own tap.** Nothing is pre selected, there is
no Skip anywhere in the nine questions, and Continue stays disabled until the
question is answered. `needs(q)` is the one rule for both the button and
`next()` (so Enter cannot get round it). It is presented in the original
design: no prompt box, the question's own hint line is the guidance. Anyone
with no preference has an explicit tap for it: Open minded, Not fussed, Not
sure. On the budget question a monthly brief needs both a monthly chip and a
deposit chip (Not sure counts). There are no sliders in this funnel (the
budget is chips), so there is no starting value to carry through. Dan asked
for the question screens back as they were on 8 October, so do not add
prompt boxes or counts to them.

**New or either buyers are matched against `lookup/new-stock.json`.** It is
loaded lazily (`want('newc')`) once they tap new or either. Hard filters are
the same as the used matcher: shape (body comes from `stock-core.js` with a
body read off the description, since the locator has no body field), fuel,
7 seats and budget. BMW quotes every car at **£4,500 down**; for matching
only, each £1,000 more deposit takes £24 a month off and each £1,000 less
adds £24, pro rata: `estimate = quoted - 24 x (deposit - 4500) / 1000`.
Not sure on deposit matches at £4,500. A cash brief compares the cash price.
Up to three are shown above the used cars, one of each model first, colour
they asked for, then soonest, then cheapest.

- **No monthly figure on a new car card, quoted or estimated.** The quoted
  figure has no representative example behind it (see "New cars" above: no
  optional final payment, total payable or mileage), and the £24 rule is
  Dan's rule of thumb, not the lender's line, so it does not qualify for the
  `dsfinance.js` exception either. Cards show the cash price, the delivery
  window and "Finance available. I'll send you a personalised quote".
- **Nothing fits is not a dead end.** The banner reads "Thanks, NAME. I'll be
  in touch with brand new options that suit you." and the used cars follow
  as before. The lead goes in the same single contact submission either way.
- The contact payload gains `new_match_count`, `new_matching_basis` and
  `new_match_N_{order, model, price, quoted_monthly, est_monthly, when}` for
  the top three. Those figures are for Dan's email only.
- A brand new card's WhatsApp fires the existing `fmb_card_whatsapp` with
  `source: new` and the order number in `reg`.
- The sitewide sticky WhatsApp/Callback bar sat over the Continue button on
  phones from 5 October; the page's own script now hides it while a question
  screen (`#fmbBar`) or the gate is showing.


### Find my BMW v3 and desk mode (8 October 2026)

The public flow and Dan's desk share one matcher, `fmb-match.js`. `fmb.js` is the customer flow. `desk.html` + `desk.js` + `desk.css` is staff only.

**Public flow** (`find-my-bmw.html`). Opens on "Which BMW are you thinking about?" (`#qm`), then new or used, who drives, a typical week, miles, people, boot, home charging only when electric or plug in is in play, shape only when the models do not already imply it, fuel, budget, wish list, colour, part exchange, timing. Continue stays disabled until that screen is answered. No stock counts on any question. The hard contact gate is unchanged: no regs, prices or photos until Formspree succeeds. The hero line on a strict match is "out of the X cars in our stock". X is every Hedin BMW group approved used car (Ruxley is inside that group figure, not added again) plus brand new cars when they asked for new or either. Saved answers are `localStorage.fmbV3`. The contact form name is `find-my-bmw-v3`. GA events carry `fmb_version: 3`. New cards still show cash price and a personalised quote line, never a monthly figure. A monthly figure on a used card still carries the full representative example.

**Desk mode** (`https://dan-sells.co.uk/desk.html`). Dan's own fact find, not the customer funnel. Same password as the links page (the `admin` gate in `staff-gate.js`). `noindex`, `Disallow: /desk.html`, not in the sitemap, not linked from a public page. He fills any section in any order, then presses Find car. Customer name, mobile and email appear only after that. Submit sends one email to Formspree `xqewleog`, `form: find-my-bmw-desk`, body in `fact_find`, subject `Desk fact-find: NAME, MODEL REG`. Nothing is posted until he presses Submit. The draft lives only in `localStorage.fmbDeskDraft` on that device and clears on a successful Submit or New customer. Locking the screen, or the gate asking again, does not wipe the form. Brand new cars up to 5% over the budget (`NEW_STRETCH` in `fmb-match.js`) stay in a "Within reach" tier for Dan only, with the exact percentage. The customer view does not show that percentage. After Find car, Present this car opens a full screen customer view, using the Fullscreen API with an overlay if the browser refuses. It shows the top pick, alternatives and brand new options, with why lines drawn from what the customer said, and it hides notes, SIV, settlement, equity and any over budget percentage. Close or Escape returns to the fact find. A small ? on each field suggests an open question. Hover shows it and moving the mouse off hides it. Those tips never print and never go in the email. Customer profile prints A4 from the browser. GA on this page is `traffic_type: internal` and `desk_session: true`, and desk events use `funnel: fmb_desk`.

**The deposit is one block, always on screen, and it is the whole deposit** (Dan, 10 October: "the desk html appears to miss deposit option, and is pretty clunky"). It used to sit inside the budget panel that only drew for the Monthly pay route, and `answers()` only read it there, so a cash or undecided customer had every monthly figure on the results quoted at the lender's default rather than at their own money. `depositTotal()` is now read on every route. It is **cash plus the part exchange equity**, because a part exchange is a deposit: the equity is the SIV less the settlement where both are known, falling back to the PX figure, and it counts only when they have actually said they are part exchanging, since a car they are keeping is not a deposit. Negative equity counts downwards, because that is what it does to the deal. The block shows the three figures and says in words that every monthly figure is quoted at that total; the email states the total and how it is made up. `finAt()` in `fmb-match.js` reads the lender's ladder at that deposit, so this number changes every payment Dan puts in front of somebody.

**The part exchange is four facts, and print is a button** (Dan, 10 October: "current PX can be basic information including reg and mileage, settlement and a box for valuation maybe? ... I will do a proper appraisal and valuation when a customer comes in"). Section 3 asks for the registration (with the DVLA lookup, which now fills the car's name as well as its mileage), the car, the mileage, the settlement and a valuation. Fuel, gearbox, service history, outstanding finance, condition, keys, the separate SIV and the Yes/No part exchange question all came off: he appraises the car properly in person, and a desk guess at any of them is a figure somebody might hold him to. Equity is **the valuation less the settlement**, and the valuation is what makes it a figure at all, since a settlement typed on its own would otherwise read as that much negative equity and drop the deposit below the cash. It goes onto the deposit with no Yes/No gate, because that is what Dan asked for. The printed document names it a desk figure with the appraisal still to come. **Print** now sits in the sticky action bar as well as under the result, and prints whatever is filled in: the customer requirements document with no car on it is still the document, and waiting for stock to load would be a surprising reason not to print.

**A photograph enlarges, and a car opens full page** (Dan, 10 October). One tap rule, in `cardTaps()`: a photograph enlarges (`#deskShot`, centred over the page on a desktop, the whole screen on a phone, arrows and Escape, a "360 and full details" button), and anything else on a card opens that car full page (`#deskCar`): the 360 across the top, then the price, the facts, the monthly with its full representative example, the why line and the specification list. It is one column at every width, because a car is a tall thing to read about. The presentation hands the same view its own slide list, so Next and Previous walk the cars on screen, and in front of a customer the over budget percentage and the listing link stay hidden. `autoSpin()` waits for aos-media's own 360 button to appear rather than assuming how long the CDN will take, and a car with no spin simply keeps its photographs. The cards and the car view read **one list** (`VIEWCARS`, built in `resultHtml()`), so a card's `data-car` index cannot point at a different car from the one it was drawn from. `presentKey()` stands down while either overlay is up, or the deck would step a car underneath them. GA `fmb_desk_car_view` and `fmb_desk_photo`.

**Present v2, immersive draft** (Dan, 16 October 2026). `desk.html?present=v2` only: `present-v2.js` (+ `present-v2.css`, loaded by the script only under the flag) takes over `openPresent()` and shows chapters (the car with a Ken Burns hero and "Picked for NAME", why it suits you from the checked desk chips and the matcher why line, walkaround and 360 via aos-media's own URL approach, key spec with the existing customer finance and full representative example, alternatives, brand new, compare these using compare.html's best mark and no tie claim rules, next steps). Arrows, swipe, keys, F for fullscreen, Esc closes. It reads `window.fmbDeskPresentData()` (read only, customer safe helpers) so staff notes and over budget figures never reach it. Without the flag the live presentation is unchanged.

**The seven steps fold, and Find car is a sticky bar.** The page was 4,748px tall at 1440 with Find car at the bottom of step 7, which is the "clunky" half. Each step is a `<details>` with an "N answered" or "empty" badge, one open at a time, and the jump bar opens a folded step rather than linking to it, since a plain anchor scrolls to a folded `<details>` and leaves it folded, which reads as a dead link. The bar carries a live summary of what the match will actually use, so there is something to read before pressing it. Page is now about 1,560px. `--desk-chrome` is **measured** from the header in `fitChrome()`, at boot, on resize and at the moment of every jump: the header is sticky and wraps to two lines on a phone, and a figure fixed in the stylesheet would be wrong on exactly the screen it matters on. It is measured again at each jump because the header has no height while the gate is up.


### "A few in stock that fit" - the Find my BMW matcher

`stock-match.js` fills a section at the bottom of `thankyou.html` with real cars
from the **whole group** that match the brief the customer has just sent Dan,
with the payments worked out at **their own deposit**. Dan asked for this on
1 October as the point of the funnel: the brief goes to him, and the customer
gets something back rather than only a thank you.

Two rules from Dan, and neither is decoration:
- **No link to the Hedin listing, here of all places.** On `stock.html` a
  customer who came browsing is given the listing. Here they have just handed
  Dan a brief, and the next move is meant to come to him.
- **One action a card, and it is WhatsApp**, pre-filled with "Hi Dan, I've seen
  this and I'm interested", the car, the reg, the price and the payment at
  their deposit, so he knows which car before reading a word. GA fires
  `match_interest`.

How it chooses:
- **Hard**: body style if they picked any (`touring` is BMW for an estate and is
  the only one that does not translate itself); a finance brief must come in at
  or under the monthly they said, at the deposit they said; a cash brief at or
  under the cash figure. Nothing is stretched to fill the grid, and **a brief
  nothing fits shows nothing at all** rather than six near-misses.
- **Must-haves gate, and say so when they cannot.** `step5b.html` asks for
  features one tap for must-have, two for nice-to-have. Cars with every
  must-have are shown on their own; **only if nothing has the lot** does it fall
  back to the closest, and the sub-line then says that out loud rather than
  quietly handing somebody a car missing the one thing they insisted on.
- **Soft**: nice-to-haves, a colour they asked for, their model preference
  (against the model name and the series), trim, Dan's own forecourt over the
  other branches, newer, fewer miles.
- **Every card names the asks it actually satisfies**, so the ordering explains
  itself and a fallback card shows plainly what it is missing.
- **A percentage match sits on each photograph** (`matchPct`). It is the share
  of THEIR OWN BRIEF the car delivers, not the ranking score scaled to 100:
  that number would move on things nobody asked about (age, mileage, which
  forecourt) and could not be explained to the customer who reads it. Weights
  are must-have 3, colour 2, model 2, nice-to-have 1, and body style and budget
  3 each - those two are hard filters, so a car that got this far meets them,
  but they were asked for and belong in the total. Three rules:
  - **Only what they stated is counted**, so somebody who skipped a step is
    never marked down for it.
  - **A feature Hedin do not itemise is in neither half.** Counting sat-nav
    against a car would hold every one below 100% for something we cannot see.
  - **The percentage leads the ordering.** A 90% card above a 95% one reads as
    broken however good the reason, so the score only breaks ties.
  With nothing but a budget and a body style stated every car is 100% and the
  badge says nothing, so it is hidden unless something could separate them.

#### Matching "features that matter" against real equipment

`FEATURES` lives in **`stock-core.js`** (`window.dsStock`), shared by Find my
BMW v2 and `stock.html`; `stock-match.js` carries the older copy for the
retired pages. It maps the wish list options onto the words Hedin's listings
use, and was built by reading all 434 equipment lines across the stock, not
guessed. Four things bite:

- **A feature is often only named inside the package that carries it.** Dan
  pointed this out about adaptive cruise, which BMW sells as **Driving
  Assistant Plus** and **Driving Assistant Professional**: those are the lines
  the listings print, and "Active Cruise Control" by name appears on one car in
  the fleet. Matching the name alone found 24 cars of 330 where 97 have it.
  Two lines must **not** count and both read like a match: plain **"Driving
  Assistant"** (122 cars) is lane departure and collision warning with ordinary
  cruise control and no adaptive anything, so the pattern requires Plus or Pro;
  and **"Driving Assistant Plus preparation"** (20 cars) means wired for it and
  not fitted, which is the "Deletion of" trap in a second costume. That is what
  the optional `not` regex on a feature is for. Before widening any other
  option, print every line matching the obvious word and read them: three of
  the seven here were wrong.
- **Lines are truncated at about 40 characters.** The car with adaptive cruise
  says "Digital Aftermarket - Active Cruise Cont", no "rol". Patterns match the
  stump. A pattern written for the full phrase found 1 car instead of 24.
- **"Deletion of X" means the car does NOT have it.** 50 cars carry one, among
  them "Deletion of Harman/Kardon" and "Deletion of Head-Up Display". A plain
  substring match counts those as a match, so anything starting "Deletion of"
  is thrown out first.
- **Standard fit is not itemised, and `firm:false` marks it.** Sat-nav appears
  on 8 cars of 332 and Apple CarPlay on 7, when in truth nearly all of them
  have both; 360 cameras and leather appear on none at all, because upholstery
  is not in the list. Those are **never used to rule a car out and never
  claimed as present** - filtering on them would show somebody asking for
  sat-nav eight cars. The usable ones are heated seats, heated steering wheel,
  panoramic roof, electric seats, parking sensors, keyless entry, head-up
  display, wireless charging, premium sound and adaptive cruise.
- **Trim can only rank, never filter**: M Sport is on 270 of 332 cars. "Luxury
  / High spec" has almost nothing literal to match (one model name in the whole
  list), so it is read as how much kit the car carries, which is what somebody
  choosing it means.
- A cash brief still shows the standard example, labelled with the deposit it
  is based on, rather than one worked out on a deposit they never gave.
- It reads the same five files `stock.html` publishes, so there is no second
  list to keep in step, and **every one of them failing is silent**: the page
  has already thanked somebody and must not break over a side feature.

**Local area pages** (`bmw-deals-<town>.html`, 30 towns, plus the hub `bmw-deals-near-me.html`) are generated: edit `scripts/areas-data.js` (each town has its own copy so the pages are not near duplicates), then `node scripts/build-areas.js && node build.js`, and add any new page to `sitemap.xml` (the script prints the lines). Live lease figures come from `area-deals.js` in the browser, so no price is baked into the HTML. `bmw-sidcup.html` and `bmw-sevenoaks.html` are hand-made and are linked to, not rebuilt. Tagline: "your inside BMW guy". Dan, 23 Dec 2026. Copy rules from Dan: never speak badly of other retailers or claim to be the nearest; no promises of figures up front; no repeat customer claims; keep it professional (showroom, coffee, parking, 3D screens, A and B road test routes, stock on site, "I never fall out with a customer over finances", people travel from all over the UK).

**Model lease pages** (`bmw-<model>-lease-deals.html`, 14 models) are generated each morning by the new car quotes workflow: `node scripts/build-lease-models.js && node build.js`. Today's qualifying deals are written into the HTML (same checks as lease-deals.html, savings in pounds only), and the script also rewrites the "Lease deals by model" links on lease-deals.html between `<!-- models:links -->` markers. Models live in the MODELS list in the script; a model with no deals keeps its page.

Other notable pages: retired offer stubs (`ix3-offer.html`, `x1-offer.html`,
`1series-offer.html`, `offers.html` which redirects to `stock.html`), valuation tools (`tradevalue.html`
customer-facing, `Value.html` trade tool), dealership pages
(`bmw-sevenoaks.html`, `bmw-sidcup.html`), and legal pages (`privacy.html`,
`terms.html`, `disclaimer.js` — first-visit acknowledgement is a slim bottom
bar with the same wording and "Continue to page"; Find my BMW stays inline).

## Sitewide copy and CTA conventions

- **WhatsApp is the primary action** everywhere: the homepage hero, every stock
  card, the shared contact block in `partials/footer2.html` (one big
  `btn-line` WhatsApp button, then email / book / Instagram as `btn-quiet`
  text links), and the final step of the Find my BMW (`step8.html`) and EV
  (`ev-step6.html`) funnels, which open WhatsApp with a short summary of the
  answers. The Formspree submission on those steps stays as the secondary
  "Or send this brief by form" link, so lead capture is unchanged.
- **No dash separators in visible copy** (Dan's rule, now sitewide, not just
  the funnels): no " - ", " – ", " — ", `&ndash;` or `&mdash;` between clauses.
  Use a comma, colon, full stop or a rewrite; `<title>` separators are " | ".
  Hyphenated words (part-exchange, all-weather) are fine.
- **Homepage reviews** are verbatim customer comments from the Hedin Ruxley
  reviews page (https://www.hedinautomotiveruxleybmw.co.uk/about-us/customer-reviews/),
  trimmed only with ellipses, attributed "Customer review via Hedin Ruxley BMW,
  <Month YYYY>" because the source shows no reviewer names. That page only
  keeps 90 days, so older quotes were checked against Wayback Machine copies.
  Never reword one or add one that names only another salesperson.
- **SEO**: every public page carries an absolute canonical, meta description,
  Open Graph and `twitter:card`; internal tools carry `noindex` and are listed
  as `Disallow` in `robots.txt`. `sitemap.xml` is hand-maintained: add new
  public pages, keep redirect stubs, drafts (`how-i-work.html` until it goes
  live) and internal tools out. Funnel steps and thank-you pages (`ap1`
  to `ap6`, `sq1` to `sq3`, `sq_done`, `ev-step1` to `ev-step7`,
  `ev-thankyou`, `thankyou`, `purchase-thankyou`, `x1-insta`) carry
  `noindex, follow` and are deliberately **not** in `robots.txt`: a Disallow
  would stop Google seeing the noindex. Their landing pages (`appraisal`,
  `service`, `EV`) are the indexed entry points. Search Console, 7 October
  2026.

## Shared IDs and endpoints

- **GA4 property `G-XZL1RF6SV6`** — the gtag snippet is pasted into the
  `<head>` of nearly every page individually. A new page needs the snippet
  added; a property change means editing every page.
- **Formspree endpoint `https://formspree.io/f/xqewleog`** — the single form
  backend for all lead submissions: funnel final steps (`step8.html`,
  `ev-step6.html`, `ap5.html`, `sq3.html`, `vip7.html`), `yourcar.html` interest pings,
  `yourbrief.html`, `contact.js`, `tradevalue.html`,
  `index.html`, offer pages, `refer.html`, `thankyou.html`, `wait.html`,
  and more. Search for `formspree.io` before changing anything about the
  payload shape.
- **`_replyto` must be an address that can actually receive mail.** Every form
  used to fall back to `noreply@dan-sells.co.uk` when the customer had not
  given an email, and three of them (`yourcar.html`, `sq1.html`,
  `yourbrief.html`) sent it every single time, because a one tap interest
  signal never asks for one. **dan-sells.co.uk has no MX record** - it is
  GitHub Pages, it cannot receive mail - so that address is undeliverable, and
  Formspree filed those submissions as spam, and a spam-filed submission is
  still accepted (`ok:true`, HTTP 200) while no notification goes out at all.
  Dan found months of them sitting in the dashboard's Spam folder in October
  2026. The undeliverable `_replyto` is the best explanation rather than a
  proven one: the three pages hardcoded to noreply are exactly the ones whose
  emails he missed, and the notifications that did arrive carried a real
  customer address. **Notifications go to Dan's Hedin address**, not to the
  gmail account, so checking the gmail mailbox proves nothing about whether a
  submission was emailed.
  The fallback is now `daniel.cane@hedinautomotive.co.uk`, which is Dan's own
  address, is already public on every stock card, and sits on a domain with
  real MX records. A customer's own email is still preferred wherever the page
  has one. Do not reintroduce a noreply address on a domain that cannot
  receive mail, here or anywhere else.
- **Find my BMW v2 payloads** (`fmb.js`). Contact, `form: find-my-bmw-v2`:
  `lead_id` (`FMB-YYMMDD-XXXXX`, also in `sessionStorage.fmbLead`), `name,
  email, phone, _subject, _replyto, _gotcha` (honeypot), `interest`
  (new/used/either), `interest_detail` (the same words as the lead summary;
  brand new always means a factory order to spec or a new car in stock), `part_exchange` (Yes/No/Maybe/blank), `marketing_opt_in,
  marketing_channels`, the answers (`lifestyle, body, fuel, pay_route,
  monthly_max, deposit, cash_max, extras, colours, timing, persona`), matching
  context (`match_count_forecourt, match_count_group, fallback_level, relaxed,
  quote_coverage, top_regs, see_all_url, page_url, leadsummary`) and for the
  top 5 matches `match_N_{reg, model, price, monthly, match, why, url, source,
  relaxed}` (source "Ruxley forecourt" or "Group stock"). Part exchange,
  `form: find-my-bmw-px`, same `lead_id`, `lead_addendum: "true"` (so
  analytics.js does not count a second lead), `name, phone, email, px_reg,
  px_answer, px_mileage, px_service_history, px_outstanding_finance,
  px_settlement, px_condition, px_notes, px_keys, px_photos, interest,
  interest_detail,
  page_url, pxsummary`. PX photos go by WhatsApp (prefilled with the reg, the
  lead ref and a photo checklist) because Formspree file uploads need a paid
  plan. Success needs `response.ok` and no JSON error (12s timeout); anything
  else keeps the gate with Try again and WhatsApp. The site wide contact
  modal (`partials/footer2.html`) checks the response the same way and has
  the same honeypot and guard.

## GA4 events — analytics.js

`analytics.js` (included with `<script src="analytics.js" defer>` on every
GA-tagged page) fires the conversion events; keep its slug→step map in sync
when adding/renaming funnel pages. Events:

- Find my BMW desk mode fires its own events from `desk.js` (all carry `funnel: fmb_desk`, and the page config sets `traffic_type: internal` and `desk_session: true` so these do not mix with customer traffic): `fmb_desk_open`, `fmb_desk_find`, `fmb_desk_submit`, `fmb_desk_copy`, `fmb_desk_mailto`, `fmb_desk_whatsapp`, `fmb_desk_profile`, `fmb_desk_print`, `fmb_desk_customer_view`, `fmb_desk_px_lookup`, `fmb_desk_car_view`, `fmb_desk_photo`, `fmb_desk_lock`, `fmb_desk_restore`, `fmb_desk_new_customer`, `fmb_desk_present`.
- Find my BMW v2 fires its own events from `fmb.js` (all carry
  `funnel: fmb, fmb_version: 2`): `fmb_intro_view`, `fmb_start {entry}`,
  `fmb_step_1`..`fmb_step_9 {step, step_name}`, `fmb_answer {step, step_name,
  answer, open_minded, match_count}`, `fmb_back`, `fmb_zero_match`,
  `fmb_resume`, `fmb_reveal_locked`, `fmb_gate_view`, `fmb_gate_collapse`,
  `fmb_gate_reopen`, `fmb_contact_invalid`, `fmb_contact_submit`,
  `fmb_lead_sent`, `fmb_lead_error {status}`, `fmb_gate_submit_error {which:
  contact|px}`, `fmb_lead_retry`, `fmb_gate_whatsapp`, `fmb_px_start`,
  `fmb_px_step_1`..`fmb_px_step_7`, `fmb_px_skip` (Maybe only),
  `fmb_px_submit`, `fmb_px_sent`, `fmb_px_error`, `fmb_px_photos_whatsapp`,
  `fmb_unlock`, `fmb_reveal {match_count, group_count, top_pct,
  fallback_level, persona, quote_coverage}`, `fmb_more_matches`,
  `fmb_card_whatsapp {reg, rank, pct, source}`, `fmb_whatsapp_send`,
  `fmb_see_all`, and `fmb_complete` (once per session via `gaDone_fmb`).
  analytics.js adds `generate_lead` on the contact POST only when Formspree
  returns ok (a failed attempt is not counted) and `lead_addendum_sent` on the PX POST.
- `<funnel>_step_<n>` — funnel step view. Funnels: `ev` (EV Finder, 1–6), `sq` (Service Qualifier, 1–3),
  `ap` (Appraisal, 1–5), `vip` (VIP Buyers Event, 1–7). Redirect pages fire
  nothing. `vip.html` is the invitation landing page, not a step: it fires
  its own `vip_invite_view` and `vip_start`.
- `<funnel>_complete` — confirmation page view (`thankyou`/`wait`,
  `ev-thankyou`, `sq_done`, `ap6`, `vip-done`), deduped per session.
- `generate_lead` `{form_page}` — a Formspree submission that succeeded (a `fetch`
  wrapper detects formspree.io calls, so new forms are tracked for free).
- `whatsapp_click` `{link_location: float|header|drawer|contact|inline}` — any
  `wa.me` link click (delegated listener).
- `callback_request` `{page}` — successful Request a callback form (contact block or sticky)
- `booking_click` `{page}` — any cal.com booking link
- `video_play` `{reg, library, page}` and `spin_open` `{reg, library, page}`
  — the AutoOnShow walkaround video and 360 spin (`aos-media.js`).
- `share` `{method: native, ref_code}` — the "Share my BMW story" native share.
- `referral_visit` `{ref_code}` — landing with `?ref=CODE` from a shared
  story link. The code persists 90 days (localStorage `dsRefBy`) and is
  stamped onto later `generate_lead` events and injected into Formspree
  payloads as `referral_code`, so referred leads are visible in Dan's email.

## Story sharing / referral loop — story-share.js

`thankyou.html` and `ev-thankyou.html` share one module, `story-share.js`
(loaded blocking in `<head>`, before the inline scripts that call it).
(`sq_done.html` used it too until the Service Qualifier became the reg-first
"Ramp Report" — that page is now booking-only.) Each page keeps its own `socialify()` copy scrubbing (surname,
exact £ figures) and calls `dsStoryShare.init({social, firstName, tagline,
fileName, shareTitle})`. The module mints the visitor's referral code
(e.g. `KATE-7X2M`, localStorage `dsMyRef`), rewrites the `dan-sells.co.uk`
mention in the share text to `dan-sells.co.uk/?ref=CODE`, draws the 1080×1080
share card (story + code + URL), provides the global `copyStory()` /
`shareInstagram()` button handlers, and fills each page's `#refNudge` with
the £250-credit/£125-cash nudge that points at `refer.html`.

## Shared header/drawer/footer — edit partials, then run build.js

The site header, nav drawer, and footer live in `partials/header.html`,
`partials/drawer.html`, `partials/footer.html`. Each page that carries them
contains the stamped markup between marker comments:

```html
<!-- chrome:header {"wa":"...optional per-page vars..."} -->
...stamped content — never edit this by hand...
<!-- /chrome:header -->
```

To change the chrome: edit the partial, run **`node build.js`** (no
dependencies), and commit both the partial and the restamped pages. CI
(`.github/workflows/chrome-check.yml`) runs `node build.js --check` and fails
if they're out of sync.

**The nav drawer's Close button is absolutely positioned and the menu is
centred**, so on a short screen the top of the list rises until it meets it:
at 390x640 "Home" sat at 42 and Close at 24 to 58, which put the first item in
the menu under the only way out of it. It needs no scrolling, just a phone
with browser chrome on it. `.ph-drawer-inner` therefore **reserves** the
button's space in its top padding (78px plus the safe area) rather than
relying on the content being short, and the booking link's "opens cal.com"
label drops to its own line below 400px instead of hanging off the end.
Measured clear at 320x568 through 414x896.

Per-page variation goes through `{{name|default}}` tokens in the partials,
overridden by the JSON on a page's opening marker. Current tokens: `base`
(prefix on every internal link in the chrome, empty everywhere except
`404.html`, which sets `"/"`), `wa`
(URL-encoded WhatsApp pre-fill message, header), `blurb1`/`blurb2` (footer
description lines), `legalTail` (extra sentence(s) at the end of the footer
legal paragraph — used by `bmw-pcp-explained.html` and
`bmw-finance-compared.html` for their finance disclaimers). `owner` (the name used in the footer2 and legal2 legal text, default
"Dan Cane"; `MBG.html` sets it to "Dan" because Dan asked for his surname
not to appear on that page).

**The menu opens on two stock buttons** (Dan, 8 October 2026: "should show
approved used stock/new car stock"): `partials/drawer2.html` has a "Stock"
group straight under Home with **Approved Used Stock** (`stock.html`) and
**New Car Stock** (`new-cars.html`) as outlined buttons
(`.ph-drawer-stock` in `premium.css`, outlined so WhatsApp stays the only
solid call to action). They replaced "Available Now" and "New cars" in the
Practical group. **Today's offers** (`todays-offers.html`) is the third
outlined button in that group (Dan, 11 October 2026), and the footers and the
old `drawer.html` list it straight after New Car Stock. Keep those three labels
in all four partials. Linking it does not change its noindex or keep it out of
the sitemap.

**`404.html` is the one page whose chrome links must be absolute**, and that
is what the `base` token is for. GitHub Pages serves it for any missing path,
with the browser's address bar left on that path, so a relative `index.html`
in the menu resolves against the missing folder and every link in the chrome
is broken exactly when somebody is already lost. It was fixed on 22 October by
editing the stamped block by hand, which the markers say never to do: the page
then no longer matched the partial and `chrome-check` failed on every push
from 08:01 on 23 October, including all five of the morning's stock commits.
Fixing it in the partials means the build produces the absolute paths, so the
check passes and nobody has to remember.

Pages without the chrome markers (all funnel pages, plus
`business-proposal.html`/`finance-proposal.html` which have their own minimal
header) are untouched by the build. The GA4 snippet and other `<head>` content
are still duplicated per page — only the header/drawer/footer are templated.

## Staff-only pages — must stay noindex

**Never put a password, PIN, token or key in this repo** (it is public, and
git history keeps everything forever). Staff page passwords/PINs live only as
salted hashes in `staff-gate.js` (`node scripts/gate-hash.mjs <gate>` to
change one); server-side keys live in Cloudflare worker secrets. See
`SECURITY-STAFF.md` for what each gate does and does not protect.

- `Forecourt.html` — internal forecourt stock check tool (PIN-gated,
  Firebase-backed).
  Vehicle statuses: `pending`, `in-progress`, `done` (sold is done with
  answers.sold) and `inaccessible` (exec taps "Car is inaccessible", required
  note saved as vehicles/<key>/inaccessible {note, by, at}, manager notice
  raised; managers Reopen back to pending). `?sandbox=1` uses `forecourtTest/`.
  `scripts/forecourt-mail.js` (run at the end of lockup-mail.js, same
  workflow) emails each exec at 08:30 UK on open days with their pending or
  in-progress cars; names matched to lockup/config/team, unmatched go to the
  managers; dedupe at lockup/mail/<date>/forecourt/<exec>.
- **Fortnightly forecourt check, automatic (built 19 October 2026, OFF until
  Dan says).** `scripts/forecourt-auto.js`, called by lockup-mail.js just
  before it sends its queue, so it reuses that Gmail sender and the
  `lockup/notify` queue (fixed ids `fc_<cycle>_<kind>`, written once, marked
  sent by the queue: nothing goes twice; a queued `csv` + `csvName` is sent as
  an attachment). Switch: `forecourt/auto/config` `{enabled, sandbox, start:
  '2026-10-26', everyDays: 14, fuelDaily}`; while `enabled` is not true it
  writes nothing. `sandbox: true` runs it on `forecourtTest/` with every email
  to Dan and `[SANDBOX]` subjects. Every other Monday (bank holiday: next open
  day), from 07:30 once lookup/stock.json is that day's (or from 09:30 anyway),
  it archives `forecourt/current` to `forecourt/auto/history/<id>`, loads the
  Ruxley stock (same filter as "Load today's stock"), shares the cars across
  the active lockup/config/team (counts within 1, the odd cars to people in
  that Monday, rotated each cycle, swapped so nobody gets a car they had on
  the board being archived) and queues each exec an allocation email in the
  wording of the board's "Share with Sales Executives" message. Anyone off
  that day (weekly `off`, `never`, or a lockup absence) gets theirs at 08:00
  on their next working day. Cycle state: `forecourt/auto/cycles/<id>`. The
  daily follow up is the existing 08:30 reminder; on cycle day and on an
  exec's day off it is pre marked in lockup/mail so it skips them. When every
  cycle car is done, inaccessible or gone from stock it queues Will Potter
  the finished report (the board's "Copy issues" text as the spine, every car,
  who, when, notes, inaccessible reasons, timings, the board's CSV attached)
  and the fuel list to team plus managers; then a 09:00 fuel list on open days
  while any are unticked, for the fortnight. Reports tab card: status, "Send
  report to Will now" (writes `forecourt/auto/requests/report`), fuel list
  link. Fuel = the existing check items "Min 1/4 Tank Fuel" or "Fully Charged
  EV-PHEV" answered NO; ticks on `forecourt-fuel.html` (staff, noindex) at
  `<root>/current/fuel/<key> {by, at}`. Tests: `scripts/test-forecourt-auto.js`
  (board-check).
  **Changes 19 October (Dan):** the window is three open days, Monday to
  Wednesday, deadline 17:00 on the third (a bank holiday moves the whole
  window). Loading starts 07:30 once the stock list is in, and from 08:10 it
  uses the latest list so the 08:15 allocation summary (who has which cars,
  counts, deadline, any stock note) always goes to Will Potter and Elvis
  Urbonas (elvinas.urbonas@, used car progressor; `REPORT_TO` in the script).
  The report goes to both at 17:00 on the deadline day whether or not every
  car is done, listing cars not done and whose; finishing early does not send
  it early, only the manager button ("Send report to Will and Elvis now")
  does. The fuel list goes with it, then 09:00 daily after the deadline while
  any are unticked. Allocation emails and the 08:30 reminder carry the
  deadline; the reminder says FINAL DAY on each exec's last working day of the
  window (`reminderNote`, so someone off Wednesday or on a booked absence gets
  it the day before). People off all three days are left out.
  `forecourt/auto/config/exclude` (lockup team ids, now `['chloe','molly']`,
  Dan 19 Oct) are never allocated forecourt cars and never sent the 08:30
  forecourt reminder (forecourt-mail.js checks it too, even for a hand-added
  board), but stay on the lockup rota and still get the team fuel list.
  **Stock source (19 Oct):** the cycle load and "Left stock" use
  `loadStock()`: `automation/hedin-stock-snapshot.json`, the Ruxley list
  stock.html itself reads (committed by the 07:00 UTC used car Routine), with
  lookup/stock.json only describing cars that have left. It does not wait for
  daily-lookup.yml (whose cron has run hours late; lookup's `generated_at`
  also only moves on a change, so it is no freshness signal). On cycle day
  `stockFresh()` asks the GitHub API (read only `GITHUB_TOKEN`, `permissions:
  contents: read` in lockup-emails.yml) when the Routine last committed any
  of its five morning files and whether this run's checkout has it; the load
  waits for that until 08:10, then uses the latest list and says so in the
  08:15 summary. If the API fails it loads anyway.
- `newcar.html` — upload page for the new car manager's daily 76 Plate
  leaderboard screenshot. PIN-gated (the `newcar` gate in `staff-gate.js`),
  writes to `newcar/current`. Like the
  board, its UI runs from a plain script so a blocked Firebase CDN cannot
  leave a dead page.
- `team-board.html` — the **£15,000 Profit Challenge** board: a live race-to-the-
  top scoreboard for the used car team (the digital replacement for the paper
  board that used to hang up). Public to view by URL, but adding/editing deals
  is behind the manager PIN. Team photos live in `team/` (see below).
- `mugshot.html` — **Mug Shot of the Week**: the team upload a picture and vote;
  the winner takes a slot in the board rotation for the week. No PIN (a PIN
  would stop the team voting, which is the point). Data is `mugshot/entries`,
  `mugshot/votes/<entry>/<voter>` and a single decided `mugshot/current`.
  **The board only ever reads `mugshot/current`** - never the entries or the
  votes - because it sits on a wall all day and should not pull everybody's
  photos down. Weeks run Monday to Sunday and every client derives the key from
  its own clock, so the roll needs nobody to press anything: whoever has the
  page open when the week turns computes the winner and writes it, stamped with
  the week, so a second client writes the same answer. It takes the newest
  *finished* week that had entries rather than strictly last week, so a quiet
  week or nobody opening the page for a fortnight does not lose the winner.
  **There is no limit on entries per person** - put up as many as you like.
  Voting is **two stages**: swipe left (or the cross) to pass, swipe right (or
  the tick) for yes, and only a yes then asks for a score out of five. One
  number is stored per voter per picture: **0 is a pass**, 1-5 is a yes and how
  good. Do not go back to storing only the yeses - a picture eight people
  passed on and one person rated 5 would top the board. `score()` therefore
  counts every judgement (a pass as a nought) and gives every entry two
  notional 3s to start with, so one lonely 5 cannot beat a picture the whole
  team liked. What is *displayed* is the average of the yeses with the yes
  count beside it, which is the readable version; the score is only the sort.
  **Nothing is shown back when they have judged the lot** - no standings, no
  running scores, no hint of who is ahead (Dan's call: the winner going up on
  the board Monday is the moment, and a leaderboard here gives it away days
  early). `thisWeeksEntries()` still ranks them, for the roll; it just is not
  drawn.
  The deck must stay responsive, because the whole thing is judged in one
  sitting on a phone. Three rules, all of which were got wrong first time:
  a judged card is taken **out of the deck immediately** (`.leaving`) and flies
  off on its own while the next card is already live - the first version nulled
  the top card, waited 680ms and only then redrew, so five quick taps landed
  one vote; cards already on screen are **reused, not rebuilt**, because the
  pictures are data URLs of up to a megabyte and tearing down three `<img>`
  elements per vote was the hitch between one picture and the next; and a
  single short `TAP_GUARD` (160ms) swallows the accidental double tap that
  would otherwise pass two pictures with one finger, while leaving deliberate
  quick tapping to count.
  **Once a device has judged a picture it never sees it again - but only if
  the vote actually landed.** The voter id is per device (localStorage
  `dsMug`) and `dsMugSeen` is an *optimistic* marker so the deck can move on
  the instant somebody taps, before the write comes back. The **stored vote is
  the truth**, and `reconcileSeen()` enforces that on every votes snapshot: a
  locally-seen id with no vote behind it and nothing in flight means the write
  never landed, so the picture goes back in the deck. Do not go back to marking
  seen unconditionally - that is what took pictures away from people for good
  while the database rules were unpublished, refusing every pass (a 0) and
  losing it silently. A failed write is retried twice before it gives up, and
  only then does the card come back with a message beside the deck.
  `reconcileSeen()` also drops ids whose entry has been pruned, which is what
  `tidySeen()` used to do.
  `onUp()` must branch on the stage: it used to wipe the stamp whatever was
  happening, so resting a thumb on a picture after saying yes looked like the
  yes had not registered. `render()` leaves the deck alone while
  `dragging` **or** the stage is `stars`, so somebody else's vote arriving
  cannot swap the card out from under a half-finished judgement.
  Two things the deck needs: the card images carry `draggable="false"` and
  `-webkit-user-drag:none`, because the browser's own image-drag stops the
  mousemove stream and killed swiping on a laptop; and the window listeners are
  bound **once**, not per render, which was leaking a set per card. The
  "nothing new to draw" check in `renderDeck()` requires a **non-empty** id
  list: a card swiped off is still in the box, so an empty deck matching an
  empty `deckIds` used to bail out and leave the last card's counter on screen.
  Entries over 21 days old are pruned after a roll - everything here carries a
  photo. The rules allow a write per **voter**, not on the whole
  `votes/<entry>` node, so pruning deletes each voter key individually;
  removing the parent is refused.
  Dan can take an entry down from the admin console (`mugshot/blocked/<id>`):
  it disappears from the deck and the standings, cannot win a later week, and
  if it had already won, the roll runs again to replace it - and the board
  itself watches `mugshot/blocked` too, so a pulled winner comes off the wall
  even with nobody on `mugshot.html` to re-run the roll.
  The board asks for entries itself, **permanently**: a QR badge sits in the
  **top right corner at all times** (Dan's call - it used to be a 15-second
  slot in the rotation plus a small one on the winner's own screen, so
  somebody walking past had to happen to be there at the right moment). It
  draws at z-index 310, above every cut scene, because "at all times" means
  during a sketch too, and it is deliberately **not a link** - a wall display
  should not be one stray tap from another page. The badge is only as wide as
  the code itself (`--qrbox`, a single custom property shared with the
  forecourt view, which narrows so the grid never runs under it); top right is
  the one corner nothing else wants, with the standings bottom left, Dan's
  credit bottom right and the title centred. It shows only in the wall
  layout (1200px up); below that the board stacks, the mascots sit across the
  top, there is no free corner, and it is being read on a phone rather than
  scanned off a wall.
  Two things had to give way for it, both in the wall layout only. The rails
  start `--qrspace` lower (**both** of them - a lopsided pair reads as a bug),
  and the speech bubbles take a **fixed** height rather than a minimum: a long
  line used to grow the bubble, which grew the rail, which pushed the mascot up
  into the corner, and made the two of them hop about every 7.5 seconds as the
  lines rotated. The QR is a
  **pre-generated inline SVG** - the URL never changes, so there is no library
  and nothing to fetch. Regenerate it with segno (`border=2` bakes in the quiet
  zone) and **check it still decodes at the size it renders at**: the first
  small one was 84px and OpenCV could not read it out of a screenshot, which is
  a fair proxy for a phone across the office.
- `admin.html` — **Dan's admin console for the board** (password checked
  by `staff-gate.js`, which holds only a salted PBKDF2 hash - change it with
  `node scripts/gate-hash.mjs admin`, never write it in the repo. It is a
  client-side gate like the board's PIN - it stops the wrong person prodding
  it, not somebody determined). One page for everything the wall does: a switch
  per slot in the rotation and per cut scene/stunt, the seconds on each screen
  and the minutes between scenes, both targets, holding a board up on every
  screen, reloading every screen, playing a sketch, the banner, taking a
  manager's screenshot or a birthday card down, and overruling the mug shot of
  the week. Switches write a single boolean to `boardsettings/<key>`; the
  sketches switch writes `boardcontrol/videos` instead, because that already
  owns it and two switches for one thing is worse than one in the wrong place.
- `links.html` — Dan's internal links/dashboard page, **gated with the same
  password as the admin console** (the `admin` gate in `staff-gate.js`, matched
  case-insensitively, remembered per browser session in `dan_links_unlocked`).
  Like every gate on this site it hides the page rather than protecting it:
  the markup is all in the HTML and readable with View Source or curl, and
  the site is served from a public repo. Real protection means Firebase Auth.
  (Includes the Formspree
  record-ID → PDF download widgets, the Ramp Report link builder with its
  localStorage sent-log, the VIP Buyers Event invitation builder with its own
  `dsVipLog` sent-log, and the print-materials links).
- `vip.html` and `vip1.html`–`vip7.html` / `vip-done.html` — the VIP Buyers
  Event pre-qualification. Sent by personal link only, never linked publicly.
- `which-bmw.html` — the "Which BMW suits me" quiz. Customer facing but **sent
  by link only** (Dan's ruling, 2 October): keep it `noindex`, `Disallow` in
  `robots.txt`, out of `sitemap.xml`, and off the nav, the homepage and every
  other public page. It is not a secret, it is a link Dan hands to somebody
  who does not know what they want yet.
- `print-car-card.html` / `print-car-card-dark.html` — A4 in-car cards for
  service customers (QR → `sq1.html?utm_source=car-qr`, referral QR →
  `refer.html?utm_source=car-qr`). QRs are inline SVG; regenerate if the
  target URLs ever change.
- **The games are internal-only, never customer-facing** (Dan's ruling):
  `forecourt-frenzy.html`, `forecourt-frenzy-classic.html`,
  `world-cup-tracker-live-leaderboard.html`, `sweepstake-2026.html`.

These must never be linked from public pages, must stay **out of
`sitemap.xml`**, and must carry
`<meta name="robots" content="noindex, nofollow">`. Do not remove that meta
tag, and do not add these pages to any nav.

## The Profit Challenge board — team-board.html

A single self-contained page; no build step, no shared assets. It replaces the
hand-drawn £15,000 challenge board that used to hang on the wall.

**It hangs in the managers' office** (Dan's ruling) - a staff display, not
something customers stand in front of. That is why the banter, Nathan's arson and Will's
reply to it are pitched where they are. Do not soften that content on the
assumption a customer might see it, and do not use "customers can see it" as a
reason for a decision here; if something needs holding back, it is because Dan
said so.

- **Team roster** is the `TEAM` array at the top of the page script — id,
  initials, display name and photo path, in the same left-to-right order as the
  old paper board (DW, CA, MS, KJ, CH, TA, DC, PS). Changing the team means
  editing that array **and** the `exec` regex in `database.rules.json`, which
  whitelists the same ids (`dw|ca|ms|kj|ch|ta|dc|ps`). Patryk Sygiet (`ps`) was
  added 1 December 2026; the board falls back to an initials tile until a
  360×240 photo is saved as `team/ps.jpg`.
- **Photos** are in `team/` (`dw|ca|ms|kj|ch|ta|dc.jpg`, plus `will.jpg` and
  `serge.jpg` for the two mascots at the top). All existing shots are 360×240
  and framed the same way, so the CSS crops them with one shared `object-position`.
  They came from the Hedin Automotive Ruxley BMW team page, except `ms.jpg`
  (Mon Singh), who is not on that page — his was cropped from a photo Dan
  supplied. A missing photo degrades to an initials tile rather than a broken
  image.
- **Data** lives at `profitchallenge/months/<YYYY-MM>/deals/<pushId>` as
  `{exec, profit, reg, ts}`. The month key is derived from the clock, so the
  board **auto-rolls on the 1st** and every finished month stays readable via
  "Past months". Nothing needs resetting by hand.
- **Month tabs** sit under the title on the board itself: every month that has
  deals, plus the current one, plus anything banked ahead (dashed, gold when
  selected). It always opens on the current month. `renderMonthTabs()` builds
  them from `backend.months()`, capped to the last eleven past months. A board
  left on a finished month reverts to the live one after three minutes of no
  interaction - a wall display stuck on July is a broken board. The tabs
  replaced the old "Past months" modal, which did the same job less directly.
- **Next month ahead of time.** The manager panel has a two-way month selector:
  the live month, or the next one, for cars sold at the end of a month that will
  not be collected until the following one. Those deals are written straight to
  `profitchallenge/months/<next>/deals`, stay off the live board, and appear by
  themselves when the clock rolls over. Leaving the panel always returns the
  wall display to the live month, so nobody can walk off and leave next month on
  the screen. `monthState()` is the single source of truth for how a month is
  labelled (live / next month / finished) - `showMonth()` and `dsOnDeals()` both
  use it.
- **Manager access** is the same shared PIN as `Forecourt.html` (the
  `manager` gate in `staff-gate.js`, a salted hash; change it with
  `node scripts/gate-hash.mjs manager`). Note this is a client-side gate; what
  actually protects `profitchallenge` (and every other manager action) is the
  database rule. **Deals take a manager's team login, not Google** (Dan,
  12 November 2026): Will opened the panel with his team PIN, because
  `managerCheck()` lets any manager in, and then every save was refused,
  since the deals rule only knew the staff list, and the `STAFF` guard turned
  the refusal into a "Sign in with Google" card he had no way through. The
  deals rule now also accepts a linked manager (verified
  @hedinautomotive.co.uk, `shifts/links/<uid>` pointing at someone on
  `lockup/config/managers` or `shifts/managers`), the same expression the
  calendar and Santa use, and add, edit and delete go through `MANAGER`
  rather than `STAFF`: a refusal never asks for Google, it sends a signed out
  person to `team.html?next=team-board.html` and tells a signed in manager the
  rules may need publishing. Every other control in the panel (banner,
  birthdays, screenshot, reload, sketches) is still staff only.
  `scripts/test-firebase-rules.mjs` covers it both ways (the old rule fails
  the three manager cases). The rules also validate shape — known `exec` id, numeric
  `profit` within ±100000, short `reg` — and are scoped so a bad write cannot
  touch any other path. Reads stay public so the wall display needs no
  sign-in; make them staff-only too if the figures ever need to be private.
- **Will and Serge are animated cheerleaders** (inline SVG bodies + pom poms,
  their team photos as heads) and their speech bubbles rotate every 7.5s from
  the `LINES` pools in the page — one pool per character per mood (`empty`,
  `trailing`, `middle`, `chasing`, `leader`, `close`, `champion`, `general`).
  `middle` and `chasing` carry most of the weight and name someone from the
  middle of the pack - picking on whoever is last every time gets old, and
  unfair - with `chasing` reading the live gap to the person above them. Will encourages, Serge
  stays unconvinced: that contrast is the joke from the paper board, so keep it
  if you add lines. `{name}` and `{amount}` are filled from the live board by
  **`fill()`, which the caller has to run** - `setBubble()` does not substitute.
  Miss it and the braces go up on the wall, which is what `champScene()` did
  with `LINES.*.champion` for a while. `setBubble()` now has a backstop that
  degrades an unfilled line to a sentence, but it has no context to fill from,
  so it is a net rather than the mechanism: call `fill()`. A
  shuffle bag stops repeats until a pool is exhausted, and a new deal, new
  leader or new champion sets both of them cheering for four seconds. Note the
  pom pom `translate` sits on a wrapper `<g>` — a CSS `transform` animation on
  the same element would replace the attribute and fling it across the page.
- **One cut scene at a time.** `SCENES` is a running order (video, breakdance,
  video, Nathan, video, stats, video, fire) and `nextCutScene()` takes the next
  one roughly every five minutes. Because the video sits in every other slot
  that gives a sketch about every ten minutes - which is the figure Dan asks
  for - and each of the other four about every forty. Six independent schedules meant the board was
  interrupted every couple of minutes; one queue fixes that, and the sketches
  come round most often because there are nine of them. A scene that returns
  `false` - an empty board, nothing uploaded, another scene holding the floor -
  passes straight to the next rather than wasting the slot. The paper ball
  keeps its own frequent timer because it covers nothing.
- **Stunt timing.** `every()` runs its first outing soon after load rather than
  waiting a full interval. A wall display gets switched on and watched: waiting
  ten minutes for the first thing to happen makes it look broken, and every
  refresh restarts the clock.
- **Stunts.** Every 45-95s Will and Serge lob a paper ball across the board
  (`throwPaper()` - Web Animations API, coordinates read from the two heads at
  runtime so it works at any layout, target flinches on impact). Every 2.5-5
  minutes Nathan Jobson, the new car manager, slides in from the right to
  insist new cars are better (`nathanVisit()`, photo `team/nj.jpg`); Will tells
  him to leave and Serge takes his side. A `busy` flag stops the two stunts
  overlapping and `holdUntil` pauses the normal 7.5s rotation while one plays.
  Note the intruder animates `right`, not `transform` - and if you ever need to
  screenshot the overlay in headless Chromium, `page.screenshot` will not
  capture it; use CDP `Page.captureScreenshot` with `fromSurface:false`.
- **Our stunts belong to our board.** The paper ball, Nathan's visit and the
  fire are all pinned to the used car board and to Will and Serge standing
  either side of it, but they draw at z-index 90+ while a picture view sits at
  50 - so with the new car board up they painted over the top of it while the
  two of them were hidden behind it, and Nathan appeared to be setting fire to
  his own leaderboard. All three now check `ourBoardUp()` and decline
  otherwise; the cut-scene queue simply moves to the next slot.
- **Will's answer.** `willRelief()` runs only while the new car leaderboard is
  up and only when Will is on the rail beside it, about every second time that
  board comes round. Both rails carry a cartoon body for this (the same SVG
  shape as Will and Serge, without the pom poms), and the stream leaves him at
  hip height and **the board fills up from the bottom**: a translucent layer
  rises to 92% of the picture over nine seconds with a rolling surface and
  bubbles in it, the stream lands on the rising surface rather than the floor,
  a puddle spreads underneath, then it drains away. Nathan's lines are read in
  order rather than shuffled, so he escalates as it climbs. Coordinates come
  from the body and picture rects so it lands right at any size. It sits at
  z-index 60 - above the picture, below every cut scene, so a sketch still
  paints over it - and is skipped entirely under reduced motion.
- **Nathan's arson attempt.** `nathanFire()` sets fire to the **whole board**,
  not a corner of it: the `.board` rect is read at runtime and a row of flames
  is built across its full width (one every ~28px, three layers - body, bright
  core, and a taller lick every fourth), plus a char band and a flame layer
  that both climb the board over seven seconds, embers rising off the top edge,
  drifting smoke and an orange wash over the whole room. It burns for eleven
  seconds, then goes out and the char fades. Flame heights are a **percentage
  of their container**, which is what makes them grow as the fire climbs -
  fixed pixel heights just sat there while the char rose past them.
- **Everything answers to a switch.** `boardsettings` is a flat map of
  booleans and numbers written by `admin.html`; the board reads it through
  `sOn(k)` / `sNum(k,default)` and **never** touches `SET[...]` directly.
  **Absent means on**, so a database with nothing under `boardsettings`
  behaves exactly as the board did before the console existed, and clearing a
  setting is how you put a thing back to normal - there is no second "default"
  value to keep in step. Every cut scene and stunt tests its own key first
  (`dance`, `stats`, `nathan`, `fire`, `relief`, `paper`, `champ`, `bubbles`,
  `ncchat`, `sound`), and `views()` tests one per slot (`newcar`, `extras`,
  `mugshot`, `mugask` - the corner QR - `forecourt`, `birthdays`, `ticker`).
  Numbers:
  `viewsecs`, `scenemins`, `target`, `units` - `TARGET` and `UNIT_TARGET` are
  therefore variables, not constants, and `applySettings()` re-renders. A slot
  switched off comes off the wall immediately (`resyncView()`), rather than
  staying up until the rotation happens to move on.
- **The banner along the bottom.** `ticker/items/<pushId>` = `{text, by, ts,
  until?}`, added from the manager panel or the admin console, with an optional
  expiry. It draws at **z-index 320, above every scene** - a 44px strip should
  not vanish for ten seconds because a sketch is playing - and `body.hasticker`
  lifts Dan's credit line clear of it. Each copy of the message carries its own
  trailing separator, so the track is that block twice and a `-50%` slide loops
  seamlessly; the unit repeats until it is wider than the screen or a short
  message trails a gap. `paintTicker()` compares a signature first and leaves a
  running banner alone - repainting would jump it back to the start every time
  anything else on the board changed.
- **What's new on the forecourt.** A fifteen-second view built from
  `automation/hedin-stock-snapshot.json` - the same file `stock.html` reads, a
  plain file next to the page, so the slot works with no backend at all. The
  snapshot cannot say what is *new* (there is no arrival date on a car), so the
  board keeps a ledger of ids it has seen at `stockwatch/seen` and works out
  the difference once a day, writing the answer to `stockwatch/day` so every
  screen shows the same cars. **The day rolls at 9am**, not midnight: the
  overnight snapshot refresh has landed by then and the list does not change
  under the team mid-morning. The first run **seeds** the ledger and claims
  nothing is new - otherwise the board would announce all sixty-nine cars as
  fresh in - and a car that sells drops out of the ledger, so one that comes
  back counts again. With nothing new it shows a different six of the stock
  each morning instead, picked from the day key so every screen agrees; the
  slot is worth having either way. Three cards across, deliberately: an
  auto-fit grid put all six in a line on a wall display and cut every model
  name in half.
- **Event deals.** Will's event list on the wall for a few days - highest
  margin first, the top three picked out in gold, with the ex-demo bonus
  along the bottom. It is a **view**, not a cut scene, and it takes 40s
  rather than 30 (`viewMs()`): nine cars cannot be read in the time a photo
  can.
  **The figures are encrypted, and this is the one thing here that is not
  merely a hidden gate.** Margin data is genuinely confidential, so neither
  of the usual options was good enough: this repo is public
  (`raw.githubusercontent.com` serves every file to anyone, and a commit
  stays in the history even after deletion), and `eventdeals` in the database
  is world-readable by its rules like every other path. So the database holds
  **ciphertext only** - `{enc, salt, iv, ts, until}`, AES-GCM 256 with the
  key stretched from a passphrase by PBKDF2-SHA256 at 250k iterations.
  Reading the repo or the database without the passphrase gets nothing.
  **The passphrase is never in this repo and never in the database.** It is
  kept in each browser's localStorage as `dsEvKey`.
  **A wall display is a television, so nothing is typed on it.** A locked
  screen publishes an ECDH P-256 **public** key to `evpair/<screenId>` and
  keeps the private half non-extractable in that browser. Dan's phone lists
  the waiting screens in the manager panel, does ECDH against that public
  key, and writes the passphrase encrypted under the shared secret. The
  screen decrypts with its private half, stores the passphrase and deletes
  the pairing record.
  **There is a QR for it** (`.pairqr`, top left), up **only** while that
  screen is locked and has an offer standing, and gone the moment it
  unlocks - so it is not a second permanent badge on the wall. It points at
  the board with `#pair` on the end, which opens the unlock sheet
  (`m-pair`) straight away rather than making somebody find it in the
  manager panel, and it is outside the manager PIN deliberately: the
  passphrase is the gate here, and the PIN is in public JS anyway. The QR
  carries **no** screen id and **no** passphrase - it is a fixed URL, so it
  is pre-generated with segno like the mug shot one rather than needing a
  library at runtime, and the sheet lists whichever screens are actually
  waiting. It overlaps Will's rail at 1920 and Dan's call was that this does
  not matter because it is temporary; do not push the mascots around for it.
  Checked with OpenCV that **both** QRs decode out of a full-frame
  screenshot at 1920 and 2560, which is a fair proxy for a phone across the
  office - `detectAndDecodeMulti`, since the single-QR detector finds only
  one of the two. What sits in the database in between is a public key
  and a blob only that one screen can open - an eavesdropper holding the
  entire record cannot read it, which is tested rather than assumed. Do not
  replace this with writing the passphrase to the database "just for a
  moment": that puts both halves in one place and undoes the encryption. A screen that has not been given
  it does not carry the slot at all - `evLocked()` is true, `views()` omits
  it, and nothing of the list reaches the DOM. Do not add a fallback that
  renders it unencrypted, and do not commit the passphrase to make life
  easier.
  Encrypt a new list with `node encrypt-deals.js <passphrase> <plain.json>
  <until-ms>` (kept out of the repo for the same reason) - Node's `webcrypto`
  is the same API the board decrypts with, so interop is a guarantee rather
  than a hope. `until` is deliberately **plaintext**, so a locked screen
  still expires the slot without being able to read it.
  **The panel has to be repainted when the list arrives.** `paintEventPanel()`
  runs once when the backend connects, which is *before* the `eventdeals`
  watch delivers anything, so without a repaint in `dsOnEventDeals` (and on
  the early returns in `evDecrypt`, and when the manager panel is opened) it
  reads "Nothing published at the moment" for ever afterwards - while the
  board itself is perfectly happy. That is a badly misleading message: it
  sends you looking for a publishing fault that is not there.
  Decryption is async but `views()` is not, so the plaintext is decrypted
  once into `EVPLAIN` when the data or the key arrives and `evLive()` reads
  that synchronously. `until` is an expiry: the slot leaves the rotation by
  itself and nobody has to remember to take it down. Two switches:
  `eventdeals` for the slot, and `dealmargin`, which hides the pounds while
  keeping the running order - which cars to push, without the figure itself
  up on a wall.
- **The view rotation.** The wall display cycles through whatever there is to
  show (`views()`, `showView()`, `rotateView()`) - 30 seconds each (`VIEW_MS`),
  except a birthday card, which gets 15 (`BDAY_VIEW_MS`): it is one line of
  text, and with two or three up at once a full slot each pushes the boards
  themselves too far apart. The timing is therefore a self-rescheduling
  timeout keyed off the current view (`armRotation()`, `viewMs()`), not one
  fixed interval - every path that changes or holds a view has to re-arm it.
  The cycle is:
  the used car board, the new car leaderboard, then either manager's extra
  screenshot if they have put one up. These are **views, not cut scenes** -
  they never take the `busy` lock, and the image view sits at z-index 50 so
  every cut scene paints over whichever one is up. `views()` is rebuilt on
  every call, so an upload joins the cycle and a removal drops out of it with
  no restart; `showView()` clamps an index that has gone out of range. A
  manager opening the panel parks it back on the used car board, and Will and
  Serge have their say as it comes back to theirs.
- **Pinning a board.** The manager panel's "What's on the board" section holds
  the display on one board instead of cycling: the used car board, the new car
  leaderboard, either secondary screenshot, or back to Rotate
  (`VIEWPINS`, `pinnedView`, `applyPin()`, `setPinnedView()`). Like the sketch
  controls it goes through `boardcontrol`, but unlike the one-shot play command
  it is **state** - `boardcontrol/view`, an `{id, ts}` pair - so a screen
  switched on later comes up on the pinned board rather than starting to
  rotate. A pin holds the display through a manager opening the panel, since
  holding a board is the point, and **lapses after fifteen minutes**
  (`PIN_MS`): somebody holds a board up to talk to the team and walks off, and
  a wall display stuck on one screen all afternoon is a broken board. Every
  screen expires it off the same stored timestamp rather than one of them
  writing the reset, so there is no race, a screen switched on mid-pin adopts
  the right remainder, and one switched on after it lapsed comes up rotating.
  Pinning a slot nobody has uploaded to yet is allowed: the button is disabled
  while it is empty, and `applyPin()` keeps the used car board up and snaps onto
  the picture the moment it arrives (and back off it when it is removed).
- **The extra screenshots.** Either manager can put an arbitrary picture on the
  board with a caption above it - Will from the "Screenshot on the board"
  section of the board's own manager panel (`extra/used`), Nathan from a second
  optional slot beneath his leaderboard upload on `newcar.html`
  (`extra/newcar`). Both have a remove button, and a slot that is empty is
  simply skipped, so neither is ever a blank frame in the rotation. Both reuse
  the same in-browser shrink-to-a-data-URL step as the leaderboard upload
  (`shrinkShot()` on the board, `shrink()` on `newcar.html` - twins by
  necessity, since the board is deliberately self-contained; change both
  together).
- **Nathan and Will on the new car board.** The leaderboard view - and only
  that view, not an uploaded screenshot - carries its own pair of heads in the
  bottom corners with the same speech bubbles as Will and Serge, rotating every
  7.5s from the `NCCHAT` pools through the same shuffle bag (`ncChat()`,
  `ncChatLine()`), and that rotation respects `holdUntil` - without it the 7.5s
  timer talked straight over both of them mid-set-piece.
  Nathan gloats about new cars, Will defends the used pitch;
  that opposition is the joke, so keep it if you add lines. They are **side
  rails level with the middle of the picture**, the same shape as Will and
  Serge on our own board. The `chatty` class narrows the image to leave room
  for them - by `calc(100vw - 540px)` as well as a percentage, because the
  rails are a fixed-ish width and a percentage alone lets them sit on the
  picture at laptop sizes. Below 1000px there is no room at all and the rails
  are hidden - and **that narrowing rule must stay inside the same media
  query**. Left outside it, `calc(100vw - 540px)` goes negative below 540px
  wide, `max-width` resolves to 0, and the new car board is invisible on a
  phone: caption and timestamp render, picture does not.
- **Dan's credit line.** A fixed `.credit` in the bottom-right corner at
  z-index 300, above every board, view and cut scene, so it reads on the wall
  whatever the display is showing. It is deliberately clear of the centred
  `.foot` and of both mascots at every screen size.
- **New car leaderboard.** Nathan uploads the daily 76 Plate
  screenshot from `newcar.html` (listed on `links.html`; its own PIN, separate
  from the board's manager PIN). The image
  is downscaled and JPEG-compressed **in the browser** and stored as a data URL
  at `newcar/current` in the database - Storage was avoided because its rules
  are not managed by `firebase.json` and would have been extra setup. The rules
  cap the string at 1.4MB and the page keeps to 1.3MB, shrinking in passes
  until it fits. Until the first upload it falls back to `newcar/seed.jpg`, a
  **clean rebuild** of Nathan's spreadsheet rather than a photo of his screen -
  source in `newcar/source/76-plate-leaderboard.html`, rendered at 1600x1000
  through headless Chromium, so the figures can be edited and re-rendered. The
  transcription off the photo was checked, not trusted: every row's five
  columns sum to its stated total, and the blue and green team totals (70 and
  123) sum to 193, the sum of all eight execs.
- **Team sketch cut scene.** `videoScene()` takes four of the eight slots in
  `SCENES`, so a sketch plays roughly every 10 minutes. It shows one of
  the AI-generated team sketches in `video/` full screen (`CLIPS` array; add a
  clip by adding a row with its `ar` = width/height - the clips are a mix of
  16:9 and portrait and the frame sizes itself from that, corrected from the
  file on `loadedmetadata`). It never plays the same one twice running. A
  guard closes the scene if the file stalls - the board must never be left
  covered - and it **follows the clip's own length** (duration + 4s, floor 16s,
  ceiling 120s, re-armed from `loadedmetadata`), along with `holdUntil` so Will
  and Serge stay quiet for the whole thing. It was a flat 16s while every sketch
  was ten seconds; that would have cut the 28s pool clip off mid-swim.
  **The pool clip is a recording of a live scene.** `sketch-pool.mp4` is Will
  swimming, from Dan's own Clive's Driving School app - a real-time three.js
  scene, not a file, so there was nothing to download. It was captured by
  mirroring the app locally, pinning its render loop to a fixed 1/20s timestep
  (it clamps delta to 0.05s, so a hand-stepped loop gives exact 20fps timing
  however slowly the software renderer draws), stepping and screenshotting every
  frame, then encoding the 561 frames with the app's own soundtrack. Re-record it
  the same way if the scene changes: 152s of headless wall clock is 28s of film.
  **Sound.** Clips play with sound, except any carrying `sound:false` -
  sketch 4, the shredding sketch, which swears. Dan asked for that one to stay
  silent; the board is in the managers' office, so it is his call rather than a
  customer one, but leave the flag alone unless he says otherwise.
  **`sound` says whether, `clipvol` says how loud.** The board sits in an
  office people are working in, so a sketch at full volume is wrong even when
  sound is wanted: `clipVol()` reads `clipvol` (0-100, default 30) and sets it
  on the element, and a change made on a phone reaches a sketch already
  playing. A clip carrying `forceSound` (Episode 2) ignores it and plays at
  full - that is a film somebody has deliberately put on. The tap-to-unmute
  path uses the same level, or the first tap of the day would blast the office.
  **A volume is the one setting where 0 is a real value**, so volumes read
  through `sVol()` rather than `sNum()`, whose `v>0` guard is right for
  everything else it serves (`scenemins` 0 or `viewsecs` 0 would break the
  rotation outright) but silently turned `radiovol: 0` into 45.
  **Always ask for sound and let the browser refuse** - never pre-mute on the
  assumption it will. A display whose browser is configured to allow autoplay
  with sound (Chrome launched `--autoplay-policy=no-user-gesture-required`,
  Edge's per-site Media autoplay set to Allow, or a site Chrome has built up
  enough media engagement for) then plays with sound and never needs touching.
  Gating the attempt behind a gesture, which is what this did at first, left
  those displays silent for no reason. When `play()` is refused the clip drops
  to muted and plays anyway with a "tap for sound" badge - never let the
  fallback skip the clip, an empty slot on the wall is worse than a quiet one -
  and the first tap on that screen unmutes the clip that is already running
  (`liveVideo`) rather than only helping the next one. The clips are warmed into the browser cache 20s after load on wide
  screens only, so a phone does not pull down thirty megabytes it will probably
  never play - and **never on a wall display**, whatever its width.
  `warmVideo()` tests `isLowMemWall()`, the same check the premiere uses to
  refuse its blob. The clip set is about 70MB and a webOS browser has nothing
  like the headroom: warming it filled the LG's memory over a morning and the
  next page load was refused outright - "Not enough memory to open this
  webpage", the board dead on the wall - from a prefetch whose only job was to
  make a sketch start a second sooner. A television is the widest screen in the
  building, so the width check is not a substitute for the device check.
- **The trailer.** `video/trailer.mp4` is the team film trailer, and it is
  **not one of the sketches**: it is deliberately kept out of `CLIPS` so the
  random sketch slot can never pick it, and it runs on its own hourly timer
  (`TRAILER_EVERY`) outside the `SCENES` queue - it is an event, not one of the
  rotation's turns. `trailerScene()` puts a plain black title card up first
  (`.trailercard`, "Used Car Team Pictures presents / Coming soon to this
  screen") for `TRAILER_CARD_MS`, then hands to `videoScene(TRAILER)`. The card
  takes the floor and hands it straight back - one tick's gap - so the clip
  keeps all of `videoScene`'s own handling: sound with the muted fallback, the
  length-aware guard, the stall backstop. The card draws at the same z-index as
  the clip (96) on **solid** black rather than the video scene's near-black, so
  the cut from card to trailer reads as one piece. Its first outing is a few
  minutes after load, not an hour, so a screen switched on does not sit there.
  It has its own `trailer` switch in the admin console and its own play button;
  `playNow('trailer')` routes to the card, not straight to the clip.
- **The Showroom Sheriff, Episode 2.** `video/sheriff-ep2.mp4` - 832x464,
  5m02s, 40MB, with its own soundtrack. A manager presses play and every
  screen gets a title card ("Used Car Team Pictures presents / The Showroom
  Sheriff / Episode Two") and then the episode. Never on a timer, and
  deliberately **not** in `CLIPS`, so the sketch slot can never pick it.
  **Modelled on `trailerScene()`, not `premiereScene()`, on purpose.** The
  premiere pulls its whole file into memory before a frame plays, which is the
  only way to promise it will not buffer - and which the wall TV cannot do
  (`isLowMemWall`; trying is what took the board down). At 40MB this
  **streams**, so the office wifi is in the loop for all five minutes. That is
  the weaker promise and the only one this set can keep; do not "fix" it by
  pointing it at `armPremiere()`.
  It carries `forceSound`, because the global `sound` switch was off and this
  would otherwise have played silently in front of the team: that switch keeps
  the board quiet through the day, and somebody deliberately pressing play on
  an episode means to hear it. It does not bypass the browser - a refused
  `play()` still falls back to muted with the "tap for sound" badge.
  `bare` drops the caption strip and the bubbles; `guardMax` lifts the stall
  backstop off its 120s sketch ceiling, which would cut five minutes off at
  two. The title card is **shared with the trailer**, so each sets its own
  words through `setTitleCard()` - otherwise whichever played last leaves its
  title behind. `playNow` still answers to the old `'feature'` command as well
  as `'episode'`, so a screen that has not reloaded yet is not left with a
  dead button.
- **The premiere.** `video/premiere.mp4` is the team film - 6m30s, 1280x708,
  90.6MB, the largest asset in the repo by some way - and it is not a cut
  scene, not a sketch and **not on any timer** - it runs only when a manager
  starts it, from the board's own panel or the admin console. It is built
  differently from everything else on this page, for one reason: it runs six
  and a half minutes with the whole team stood in the room, so it must not
  stall and must not be interrupted.
  **It is played from memory, not streamed.** `armPremiere()` pulls the whole
  file down over XHR (for the progress events) and mints a blob URL; the title
  card holds until that is done, showing a percentage, and only then does the
  film roll. Once it has commenced not one further byte is needed from the
  network, which is the only way to actually promise it will not buffer over
  office wifi. "Get every screen ready" arms every screen ahead of time;
  starting it cold still works, the card just waits.
  **It must never sit on a number that does not move.** Some browsers will
  simply not hand back a 90MB blob, and the first version showed "0%" with no
  way to tell a slow network from a dead fetch. So the loader reports
  **bytes**, not just a percent (`premStatusText()`), and a watchdog gives up
  - nothing at all after `PREM_STALL_MS`, or a download that stops moving -
  and falls back to `premStream()`, playing it straight off the network. That
  is the weaker promise (the wifi is in the loop for the whole six and a half
  minutes) but a film that plays beats a title card that never moves. The
  same fallback is a button, "Don't wait - stream it", on the panel and in
  the admin console, and it goes through `boardcontrol` so a tap on a phone
  unsticks the screen on the wall. `premiereReady()` is true for **both**
  `ready` and `stream`. `PREM_WAIT_MAX` remains the long backstop.
  **While it runs, `premiereLock` stands the whole board down**: cut scenes,
  stunts, the view rotation, a manager's play button, the reload command, and
  the champion scene - which normally takes the floor from everything else,
  because nothing on this board matters more. During a premiere something
  does. The champion is not lost: `champScene()` returns false, `pendingChamp`
  holds it, and the 1s backstop gives it its moment when the credits roll.
  The banner and the mug shot QR are hidden too (`body.premiere`); they draw
  above every scene on purpose, but nothing crawls across a premiere.
  **`stuntsBlocked()` reports that lock, so the film has to bypass it** - the
  clip carries `premiere:true` and `videoScene()` tests `busy` and an open
  panel instead. Getting that wrong is not subtle and not obvious: the
  premiere turned away its own film, ended at the card, and every other guard
  then looked broken because the lock had already cleared.
  The film runs `bare` - no caption strip, no bubbles over it - and
  `guardMax` lifts the stall backstop's ceiling, which is 120s for a sketch
  and would otherwise cut a feature off at two minutes. Title and credits are
  the `PREMIERE` constant, in one place.
- **A switch per sketch.** Every clip has its own on/off switch in the admin
  console ("Which sketches play"), keyed `vid_<filename>` via `clipKey()` -
  which exists in **both** `team-board.html` and `admin.html` and must stay
  identical; they are twins by necessity, since the board is deliberately
  self-contained. `boardsettings` already validates any boolean key, so this
  needed no rules change. **Absent means on**, like every other setting.
  `pickClip()` draws only from `playableClips()`, `warmVideo()` only warms
  those, and with every clip switched off the slot simply declines and the
  cut-scene queue moves along rather than breaking. Switching a clip off
  keeps it out of the **automatic** slot only - the play buttons still work,
  so a clip can be dropped from the rotation and still put up on demand.
  The trailer and the premiere are deliberately **not** listed there: they
  are not in `CLIPS` and have their own switches already.
- **The radio.** Background music on the wall display whenever nothing else
  is making a noise - Dan's choice of Kisstory. Three properties it has to
  keep:
  **It plays on the wall only.** Gated on the same 1200px wall layout the QR
  badge uses, because a manager opening the board on a phone must not start a
  radio station in their pocket.
  **It gets out of the way.** `radioDuck(true)` on any clip and on the
  birthday tune, `radioDuck(false)` when they finish - and, critically, in
  `stopScenes()` too. A scene cut short never reaches its own `finish()`, so
  without that the radio stays silenced for good: the same trap as leaving
  `busy` set. Whatever takes the floor next ducks it again itself.
  **A stream URL is not forever.** `RADIO_SOURCES` is an ordered list of
  candidates; a failure moves to the next, and only when all are exhausted
  does it give up. **Kisstory R&B is first** - that is the station Dan asked
  for, and the first version shipped plain Kisstory (old skool) by mistake;
  then the same station on Bauer's other CDN, then old skool, then Kiss
  national. Addresses come from the radio-browser directory, which is where
  real radio players get them.
  **`RADIO_KEY` is not optional and must not be stripped.** Bauer's edge
  answers a bare stream URL with a 500 - every one of them, deterministically
  - so the first version of this list could not have played a note, which is
  exactly what happened. What it wants is an `aw_0_1st.skey`; `direct=true`
  alone is not enough and an invented key is refused. `1602676850` is the key
  Bauer's **own web player** uses, which is what this board is: a browser
  playing Kisstory. (The directory also lists Airable's device key - prefer
  Bauer's own.) The last entry in the list needs no key at all and so cannot
  be revoked, which is why it is there.
  Every entry must be **https**: the site is served over https and a plain
  `http://` stream is blocked as mixed content before the player ever sees
  it. The old list had one.
  **The ladder can only be half-checked from the build sandbox**: the
  headless Chromium here has no AAC decoder (`canPlayType('audio/aac')` is
  empty), and the proxy's CA is not in its trust store, so the streams
  themselves have to be checked with curl - which does show real `audio/aac`
  with ICY headers on these URLs, and nothing at all on the bare ones. That
  is why the manager panel reports the real state in words - playing,
  connecting, or "could not reach Kisstory R&B, the stream address may have
  changed" - rather than leaving a silent wall display with no explanation.
  If it says that, replace the list rather than debugging the player.
  **One `<audio>` element per attempt** (`radioAttach()`/`radioDrop()`), and
  do not put a shared one back. A reused element cannot tell you which source
  an error event is about: pointing it at the next URL while the old load is
  still failing delivers that old failure afterwards, so one dead source was
  counted twice, the good source underneath it was walked straight past, and
  the board sat reading "connecting" for ever while music was playing. The
  handlers compare `a===radioEl` and a stale element is discarded.
  **`radioNext()` drops the failed element before playing the next one, and
  that is load bearing** (13 November 2026, "is the jazz fm stream broke on
  the board?"). `radioPlay()` resumes whatever element is attached while the
  state reads connecting, which is right after a scene and wrong after a
  failure: it replayed the address that had just failed, so one bad first
  address left the wall silent on "connecting" for ever and no fallback was
  ever tried. The Jazz FM stream was healthy throughout; it was reproduced in
  a browser by failing Jazz FM's first address. Dropping first also stops the
  error event and the refused `play()` counting one failure twice. A hung
  address (no play, no error) gets `RADIO_CONNECT_MS` (25s) from the
  keep-alive, which otherwise leaves connecting alone, before the next is
  tried. Checked: healthy stays on the first address, a failed or hung first
  address plays the second, both Jazz addresses down falls through to the
  default list and keeps playing.
  **A refused `play()` is two different things.** `NotAllowedError` is the
  autoplay policy on a screen nobody has touched - the source is fine, so it
  waits for a tap and resets to the top of the list. Anything else means that
  URL is no good and walks on. Treating every rejection as final stopped the
  ladder dead on the first source and declared the whole station unreachable
  with three working fallbacks underneath it.
  Dan has confirmed the dealership holds a music licence covering this.
  **Four stations, chosen by a number.** `RADIO_STATIONS` is keyed 1 to 4:
  1 Kisstory R&B, 2 Kisstory, 3 Jazz FM, 4 Country (Dan, 23 October), and
  **Kisstory is the default** (`RADIO_DEFAULT_STATION = 2`, Dan, 1 December
  2026). It was Country from 27 October and Kisstory R&B from 11 November.
  `boardsettings/station` holds the id, and it is a **number
  rather than a station name because the rules take nothing else**:
  `database.rules.json` validates every `boardsettings` value as
  `isBoolean()` or a number, so a string would be refused by Firebase
  silently and the wall would carry on playing whatever it already had.
  `radioWantedStation()` treats an unknown, absent, or stale value as
  `RADIO_DEFAULT_STATION`, so there is
  no second default to keep in step, and changing station is the one settings
  change that deliberately restarts a healthy stream, because the ladder it
  is part way down belongs to the old station.
  **A stored station still wins, but only for the current generation.**
  A manager's tap has to stick, or the console would be lying about what it
  does. That tap writes both `boardsettings/station` and
  `boardsettings/stationGen` (a number, `RADIO_STATION_GEN` in
  `team-board.html` and `admin.html`, which must stay in step).
  `radioWantedStation()` honours the stored station only when `stationGen`
  matches. Bump `RADIO_STATION_GEN` when a new built-in default should apply
  once, including on walls that already held an older station; later taps
  then stick again. There is no `localStorage` station key (only
  `dsRadioMuted` for a pause on this screen). The board itself does not
  auto-write the new default; walls just ignore a stale gen until somebody
  taps. On 27 October, before this gen existed, the database read 3 (Jazz FM)
  and went on playing Jazz FM until somebody tapped Country.
  **Every station ends with the default list.** Each one's own sources are
  concatenated in front of `RADIO_DEFAULT_SOURCES`, so a station whose edge
  is down drops back to Kisstory rather than leaving the wall silent. It does
  mean a country request can end up playing soul if Global's edge is out;
  that is the accepted trade and it is the same for Jazz FM.
  **Country is not a Bauer edge**, so the first two carry no `RADIO_KEY`:
  Smooth Country's own MP3 needs no key at all, which also means it has no
  skey to rot. Absolute Radio Country is Bauer and does take the key. MP3
  first, as everywhere else here, because AAC stammered on the LG.
  **The station list exists in three places and they are twins by
  necessity**: `RADIO_STATIONS` and the `data-station` buttons in
  `team-board.html`, and `STATIONS` in `admin.html`. The board is
  deliberately self contained and loads nothing from the console, so adding
  a station means editing all three and keeping the ids identical.
  Switches: `radio` (absent means on, like everything else) and `radiovol`,
  a 0-100 number, default 45. Pausing from the manager panel writes the
  shared setting, so it pauses every screen rather than just the one in
  somebody's hand. Autoplay is refused on a screen nobody has touched, same
  as the clips, and the first tap starts it.
  **It starts at boot, not when the settings arrive.** Absent means on, so
  there is nothing to wait for, and the first version only called `radioPlay()`
  from `applySettings()` - which made a board whose Firebase was slow or
  blocked come up silent for no reason, on a page that is otherwise built to
  render before the backend. A 30s keep-alive then picks it back up after a
  dropped stream or a refused autoplay, and stands off while a clip has ducked
  it.
- **The seasonal backdrop.** Dan, 27 October: "a warming spooky one for
  October then move to Christmas festive fire next month". A photograph sits
  behind the whole board, fixed at **z-index -1** so nothing on the board had
  to move for it and every cut scene still paints clean over the top. The
  pictures are in **`season/`**, with their sources and licences in
  `season/README.md`: Pexels and Unsplash, both of which allow commercial use
  with no attribution, which is the only reason a public repository can carry
  them. Do not add one without recording where it came from.
  **Which picture shows is a function of the clock and nothing else**, the way
  the mug shot week and the birthday card's midnight are: `seasonKey()` reads
  the date against `SEASON_WHEN`, `seasonShot()` picks from that season's list
  by the four minute slot the clock is in, so two screens on one wall cannot
  disagree, nothing is stored, and 1 December needs nobody to press anything.
  Christmas starts on **15 November**, because that is when the showroom does.
  **One picture is fetched at a time**, only when it is about to be shown, and
  the layer that fades out is emptied afterwards, so at most two frames are
  ever decoded. That is the `warmVideo()` lesson spent rather than relearned:
  about 70MB of prefetched sketches is what filled the LG's memory and left
  the board dead on the wall. The whole folder is 2.7MB, each picture
  1920x1080 and about a quarter of a megabyte.
  **It does not animate.** A slow drift would look better for the thirty
  seconds somebody watches it and would then keep a full screen layer
  composited all day on that television. The 1.6s cross fade on a change is
  the whole of the motion.
  **Judge a new picture under the scrim, not on its own.** The board's panels
  are opaque so the figures were never at risk, but the title, the month tabs
  and the mascots' names sit straight on the backdrop; they carry a shadow
  while one is up (`body.hasseason`). The first scrim was so heavy the season
  was invisible, which is the other way to get this wrong.
  **Failure is quiet**: a file that will not load leaves whatever is up alone,
  and with `season/` missing the board is exactly what it was before. Switch
  is `seasons` in the admin console, absent means on like everything else.
  **The lists live above the boot sequence on purpose.** `var` hoists as
  undefined, so with `SEASON_WHEN` declared further down the page the boot
  call to `seasonPaint()` threw, `dsBootOK` was never set, and the watchdog
  reloaded the screen in a loop. Found by booting the page in a browser, not
  by reading it.
- **Manager control of the sketches.** The manager panel has a "Sketches"
  section: a toggle for the automatic slot and a play button per clip. Both go
  through `boardcontrol` in the database rather than staying local, because the
  manager is usually on their phone while the board is on the wall - a tap
  plays on every screen showing the board. `dsOnControl()` ignores the play
  command in the **first** snapshot it receives (that one is history - a screen
  switched on later must not replay it) and anything older than two minutes;
  anything else goes straight to `playNow()`, which **takes the floor**: it
  cuts short whatever scene is up and closes an open panel rather than queueing
  the clip behind them, because a manager pressing play expects it on the wall
  there and then. The toggle stops the automatic slot only: a manager pressing
  play still works with sketches switched off.
- **Cutting a scene short.** Every cut scene clears `busy` from its own timer,
  so a scene that is interrupted must not have that timer free the flag out
  from under whatever took the floor next. Scenes take a token from
  `sceneStart()` and hand it back to `sceneEnd(g)`; `stopScenes()` bumps the
  generation and hides every overlay, so a stale timer's `sceneEnd` is a no-op.
  Never write `busy = false` directly in a new scene - use the pair. If `boardcontrol` is
  unreadable - the usual cause is the rules not being published - the panel
  says so and the buttons fall back to playing on that screen alone, rather
  than leaving the manager tapping something that silently does nothing.
- **Month-on-month cut scene.** One slot in `SCENES`, so roughly every 40
  minutes. `statsScene()` reads this
  month and last month in one go (`backend.read()`, a one-off `get`) and shows
  three stat tiles plus a cumulative-profit line chart. The comparison is
  deliberately **like for like** - this month to date against last month to the
  *same day*, not against a whole finished month, which would flatter or damn
  the current month for no reason. Deal timestamps place each deal on a day;
  one banked before its month began counts on day one.
  Chart colours were validated with the dataviz skill's checker against the
  panel surface (`node scripts/validate_palette.js "#2f7bf0,#b8862c" --mode dark
  --surface "#141b26"` - all checks pass). Do not swap them for the brighter
  `--gold`: it sits outside the dark lightness band and fails. The stat figures
  use the body sans with proportional figures, not Clash Display - a display
  face on a stat value reads as decoration.
- **Leader cut scene.** Every 4.5-6.5 minutes `leaderDance()` dims the board and
  the current leader breakdances centre stage - toprock, a headspin, then a
  freeze - over their name, total and a rotating tagline. It is skipped on an
  empty board (nothing to celebrate) and, like the other stunts, whenever a
  modal is open, so it never interrupts a manager mid-entry (`stuntsBlocked()`).
- **The £15k target** is the `TARGET` constant. Past it the track extends itself
  in 5k steps (20k, 25k, 30k…), mirroring the strip Dan taped to the bottom of
  the paper board, and the £15,000 line stays marked as "Target".
- **Pace, not distance.** "£13,800 to go" says nothing on the 5th and frightens
  everyone on the 25th, so on the **live** month each standings row is measured
  against a straight line to the target instead (`paceOf()`, `paceNote()`):
  "£3,600 ahead of pace" in gold, or "£620 a day to hit it" when short. One
  clause, never two - this is small type on a wall. Nothing is shown before day
  `PACE_FROM` (5), nor on a finished or future month; both fall back to the
  distance. The team's own figure, against `TARGET * TEAM.length`, replaces the
  Average tile while it applies.
  **Do not go back to extrapolating the run rate.** That is what this did first
  (`total / days elapsed * days in month`) and profit does not arrive evenly:
  one big-profit car in the first week read "on pace for £85,000" on a board
  whose target is £15,000, and Dan rightly called it nonsense. Comparing
  against the line is a statement about today, not a forecast, and cannot run
  away with itself.
- **Deal of the month.** The single biggest deal banked (`bestDeal()`) appears
  under the leader in the breakdance cut scene and nowhere else - Dan's call:
  it turns up with the dance and goes with it, rather than sitting on the board
  permanently. (It was briefly a fifth tile in the totals row; if it ever comes
  back it must be a tile, not a strip - the wall layout places its grid rows
  explicitly, and an unplaced element lands in an implicit row at the bottom,
  250px wide, and pushes the board off one screen.)
- **Crossing £15,000** gets its own scene (`champScene()`): the face, the name,
  HAS DONE IT, the figure and confetti, for ten seconds. It fires on the
  crossing only, once per person per month (`champSeen`), never off the first
  snapshot - that is history, not a moment - and it waits while a manager has
  the panel open, since they are usually the one entering the deal that caused
  it. Otherwise it takes the floor from whatever is up, because nothing else on
  this board matters more.
- **The 8-unit target** is `UNIT_TARGET`. Each standings row reads "3 / 8
  deals" and turns gold on 8, and the team's Deals tile reads against
  `UNIT_TARGET * TEAM.length`. Profit and units are separate targets - somebody
  can be past £15,000 on six deals, or on eight and short of it.
- **Happy birthday.** A button in the manager panel (optional name) puts a
  birthday scene and the tune on every screen, and the card then stays in the
  view rotation **until midnight that day** (`birthdays/<pushId>` =
  `{name, ts, clip?}`, `bdayEndsAt()`, `liveBirthdays()`). It used to run for
  a week, and Dan rightly called that out: the board was wishing somebody
  happy birthday most of the following week, which stops it meaning anything.
  `bdayEndsAt()` is midnight at the end of the day the card was put up, by
  each screen's own clock - every client derives the same answer
  independently, so no two screens disagree about when it comes down. Each
  live birthday is its own view, so two or three at once is simply two or
  three slots; they age out on their timestamp with nothing to reset, and the
  manager panel lists them with a bin to take one down early.
  Note the panel does **not** require a name, so an accidental tap puts a
  nameless card up; with the week-long window that meant seven days of the
  board congratulating nobody in particular. The rotating card is **silent** - the tune belongs to
  the moment it goes up, not to every thirty seconds for seven days.
  Somebody's own clip lives in `BDAY_CLIPS` - a file in `video/` plus the
  first name(s) it answers to. Matching is on the **whole first name**, not a
  prefix: `indexOf(match)===0` handed Monica the video made for Mon. The panel
  says as you type whether that name has one. It follows the
  card when it is first put up, and after that rides the rotation at most once
  an hour (`BDAY_CLIP_GAP`) - the same ten seconds every two minutes for a week
  would be a punishment, not a present. `videoScene()` therefore takes an
  ad-hoc `{src, ar, cap}` object as well as a `CLIPS` src. The tune is **synthesised with
  the Web Audio API** (`BDAY`, `playBirthdayTune()`), not played from a file:
  the melody is out of copyright (the Hill sisters' tune - the US claim was
  struck down in 2016 and UK protection expired at the end of that year) and
  generating it avoids any separate recording copyright, and any megabyte of
  audio. The one-off "play it now" rides the existing `boardcontrol/play`
  command as `tune:birthday:<name>`; the week-long card is separate state under
  `birthdays`. Same audio rule as the sketches: a wall display that nobody has
  touched cannot make sound, so the scene says "tap this screen once to hear
  it" and still plays silently rather than not at all.
- **Keeping the wall awake.** The LG blanks to its own screen saver after a
  couple of minutes, and an animating board does not stop it - webOS keys the
  screen saver off remote-control input, not off the pixels. **The TV's own
  setting is the real fix and a web page cannot override it**; there is no API
  for that outside LG's signage SDK, so do not go looking for one.
  `keepAwake()` holds a Screen Wake Lock where the browser has one (webOS 23+
  / Chromium 94+, and every desktop browser), which on a new enough set is the
  whole fix. Wall only, on the same 1200px layout the radio and the QR badge
  use - a manager opening the board on a phone must not have their handset
  held awake in their pocket. The browser releases the lock whenever the
  document is hidden and never takes it back on its own, so every path back to
  visible asks again, and a slow retry covers the builds that release
  silently. The manager panel reports the real state in words - holding,
  refused, or "this browser cannot" - because a wall that blanks anyway should
  say which of the two it is rather than leaving somebody to guess.
  **The wake lock is not what actually holds a television awake - media
  playback is.** webOS will not blank the screen while something is playing,
  and until the radio was switched off the board had audio playing all day, so
  the screen saver was never a problem and nobody knew why. It became one the
  same afternoon the radio went off, with `sound` off and `scenemins` at 60 on
  top of it: the board played nothing at all. `keepAwakeAudio()` therefore
  keeps one loop playing that nobody can hear - **audio, not video**, because
  audio is what was demonstrably working and a video element would hold one of
  the TV's few hardware decoders open permanently and could stop the sketches
  playing. The samples are **not digital silence**: one LSB of a 20Hz wobble,
  about -90dBFS, inaudible but real, and the element is **never muted** -
  muted playback is exactly what a platform discounts when deciding whether
  anything is playing. Wall only, and the panel says when the loop is not
  running, because that is the thing doing the work.
- **The boot watchdog - the board heals itself.** A wall display must not sit
  there dead, and it did: the static markup drew (title, board frame, the two
  of them on their rails), the main script did not finish, and the board read
  "Loading..." for hours with nobody in the room able to tell it was broken
  rather than slow. Nothing noticed and nothing recovered it.
  The watchdog is deliberately its **own script block, before the main one,
  sharing nothing with it** - a watchdog inside the thing it is watching is not
  a watchdog. Plain ES5, one block, no dependencies, so it still runs when the
  main block fails to parse. Do not fold it into the page script to tidy up.
  `window.dsBootOK=true` is the **last statement of the boot sequence** on
  purpose: it means "all of the above ran", not "the script started". If it has
  not been set within `BOOT_MS` (25s) the screen reloads, at most `BOOT_TRIES`
  (3) times, counted in `sessionStorage` so the count survives the reload and
  dies with the tab. After that it stops and puts an honest line where the
  month label goes - a screen that cannot boot at all must be left alone with
  a message somebody can act on, because a reload loop looks identical to a
  broken screen from across the office and hammers the network while it does
  it.
  Verified against the real failure modes rather than assumed: a main script
  that throws partway, and one that will not parse at all. A healthy board is
  never reloaded.
  **The rotation itself does not leak** - a soak of 60 full rounds (every view,
  the bubbles, the paper ball, Nathan, the dance, the fire, the forecourt,
  a re-render each time) with four megabyte-class images loaded held the JS
  heap flat at about 3MB. The LG's crash was `warmVideo()`, not accumulation,
  so do not go hunting for a leak that measurement says is not there.
- **Reloading every screen.** Shipping a change to a board on a wall used to
  mean walking over to refresh it. "Reload every screen" in the manager panel
  writes `boardcontrol/reload`, and each screen reloads on a timestamp newer
  than its own load (never off the first snapshot, never one older than two
  minutes). Every screen also reloads itself at 4am if it has been up two hours
  and no panel is open, so a change made during the day is live by morning.
- **The team list is checked in CI.** `scripts/check-board-team.js` compares the
  `TEAM` array against the `exec` pattern in `database.rules.json` and fails the
  build if they disagree (`.github/workflows/board-check.yml`). Out of step
  there is no visible error: the board renders the new person fine and Firebase
  silently rejects every deal entered for them.
- **Pasting a list of deals.** Will sends the month's deals as one email,
  registration, who sold it, the total, and typing eleven of those into the
  form on a phone is the kind of job that gets put off until the board is a
  fortnight behind. "Paste a list" in the manager panel takes the email whole
  (`bulkParse`, `bulkCheck`, `bulkAdd`).
  It reads the text as a **stream of words, not as columns**, because the same
  list arrives three ways: three columns from Outlook, one field a line when it
  is copied on a phone, and tab separated out of a spreadsheet. A registration
  starts a row, the words after it are the name, the first number ends it, so
  the header and the signature fall out without being special cased. Checked
  against Will's own list in all four arrangements, with and without pound
  signs and with a space in the registration: 11 of 11 every time.
  **Nothing is written until it has been read back.** Check the list draws
  every row it found, every line it could not read and every car already on the
  board, and only then does Add them light up; editing the paste clears it
  again. A silent importer that guesses at a name is how somebody else's deal
  ends up against your figure.
  **A name is only matched when the answer is not in doubt.** The email says
  Tomiwa Adelaja and Daniel Cane where `TEAM` says Tomi and Dan, so a surname
  plus a first name that is a prefix of the other counts, and so do initials;
  anything matching two people or none is shown as unread rather than guessed.
  A figure outside the rules' own +/-100,000 is refused the same way.
  **A car already on the month is shown and skipped**, compared on letters and
  digits alone so "LX75 FZS" and "LX75FZS" are one car: pasting the same email
  twice must not double somebody's figure. Deals are written one at a time, so
  a failure names the car it belongs to and the rest still land.
  **Nothing can write these figures but a person.** `profitchallenge` needs a
  staff Google sign in, so an agent cannot add deals to the board at all; this
  is the nearest thing to doing it for him. Do not commit a list of profit
  figures to this repo to save a paste: margin per car is confidential and this
  repository is public.
- **The manager panel** leads with the day-to-day half - add a deal, then this
  month's deals - and folds everything about what the wall is showing (board
  picker, sketches, screenshot, reload) into a closed `<details>` underneath.
  The deal list is what gets used every day, on a phone, and it was four
  sections down.
- **Watches re-subscribe.** Firebase *cancels* a listener that errors - it
  never comes back on its own, which is why publishing a rule used to leave
  every open board blind to the new path until somebody refreshed it. The
  module wraps every watch (deals, `newcar/current`, both `extra` slots,
  `boardcontrol`) in a retry with a 2s-to-30s backoff that resets on the first
  good value; `newcar.html` carries the same helper. Keep it: this page is
  meant to sit on a wall unattended, and a rules change should not need a lap
  of the building with a keyboard.
- The board renders from a **plain non-module script** and only then lets the
  Firebase module feed it, so a slow or blocked CDN shows an honest "offline"
  board rather than a blank screen. The webfont is loaded non-render-blocking
  for the same reason. Keep both properties if you refactor — this page is
  meant to sit on a wall display unattended.

The EV landing page lives only at `ev.html`. The old uppercase path was
removed so Windows servers can pull the repo. 404.html sends those old
uppercase links to `ev.html`, keeping the query and hash.

### nurburgring-posts.html and the carousel generator

`automation/nurburgring-post.py` builds the ten-slide Instagram carousel for
BMW M's **100 Jahre Nürburgring Edition** at 1080x1350 (4:5, the tallest frame
a feed carousel carries), plus the caption. They land in `nurburgring-posts/`
and are read by `nurburgring-posts.html` - noindex, out of `sitemap.xml`,
linked only from the Today section of `links.html`.

Unlike the finance cards this is a **one-off campaign, not a daily job**: it is
not on the morning routine, and re-running it simply rebuilds the same ten
slides. Edit the `SLIDES` list and run it again.

Three things it has to keep:

- **No bikes in the copy, and therefore no build number.** The edition also
  covers three BMW Motorrad models and the slides never mention them. The one
  exception is the lineup photograph on slide 5, which has them parked down the
  grid - Dan asked for that shot by name. Their 100-units-worldwide cap was the
  only published limit in the edition, so with them out of the copy there is no
  figure to quote: BMW give no production cap for the six cars.
  Slide 10 builds urgency on allocation and the order dates instead. Do not
  invent a production figure to make the post land harder - it is the first
  thing a customer checks.
- **The photography is BMW's, fetched at build time and never committed.**
  `automation/bmw-image-fetch.py` pulls the edition assets into
  `automation/.image-cache/` (gitignored) and they are inlined into each slide,
  so the only BMW pixels in the repo are the ones baked into a finished card.
  That fetcher exists because curl cannot reach BMW's asset host from here and
  a local `<img>` taints the canvas under CORS; it loads the image URL *as the
  page* and screenshots chromium's own viewer. The viewer letterboxes, and
  where it puts the picture is not predictable - the headless virtual screen
  caps window height, so a 1920px-tall asset gets silently shrunk and comes
  back with a black border baked in, which showed up as bars down the side of
  the hero slide. The crop is therefore measured: the bounding box of
  everything that is not the viewer's flat backdrop colour.
- **The window is made taller than the frame on purpose.** Headless chromium
  reserves window chrome, so `--window-size=1080,1350` lays out in a 1263px
  viewport; the background still reaches the bottom of the capture but content
  below the fold is never drawn, which silently lost the footer off every slide
  on the first run. `viewport_deficit()` measures the shortfall from the browser
  itself rather than hard-coding it, the window is grown by that much, and the
  JPEG pass sizes its canvas to the frame so the surplus is cropped back off.

## Full protection and Ask Will to value (11 October 2026)

- `PROTECTION_COST = 2500` in fmb-match.js. It is paid out of the deposit, so every match is rechecked with the deposit £2,500 lower: used cars on the lender ladder at the lower deposit, or the quote plus £2,500 spread over the payments at the quote's APR when the ladder does not reach; new cars on the £24 per £1,000 rule from £4,500; cash buyers need price plus £2,500 inside the budget. A car that still fits gets "You could have our full protection with this car." linking to current-opportunities.html#protection, on public results, Present and desk. It is a soft tie break (+3 score), never a filter. The customer never sees a figure; desk shows "estimate, for Dan only", and so do the email and the A4 profile.
- Desk section 3 has "Ask Will to value" next to Valuation £. It opens a mailto to Will.potter@hedinautomotive.co.uk in Dan's own mail app (nothing sends by itself): PX reg, car, year, mileage, settlement, PX notes, a one or two sentence customer story, and the exact line "This car has been uploaded to the appraisal system, please value." No customer contact details. Hidden until there is a reg or a car.

## Homepage (index.html), live from 11 October 2026

Rebuilt on the Elevate-style layout (branch home-elevate-draft, approved by Dan: "Put it live with hero"). Order, top to bottom:

1. **Hero** (`.hq-hero`, styles in home-quick.css). Dan's photo and label, headline "Your inside BMW guy.", subline "Friendly, easygoing and genuinely in love with cars. I know the BMWs and the people at Hedin Ruxley, and I'll help you find the right one.", tick list, the Chloe review, WhatsApp button. The hero video (vid-dan.mp4, poster vid-dan-poster.jpg) sits behind it as an absolutely positioned layer with a dark scrim, so it never takes layout space or pushes the copy or form down. It is poster first (`preload="none"`), starts playing after window load, stays on the poster under prefers-reduced-motion, and keeps the Pause/Play toggle bottom right.
2. **Quick form** (`#quick`, home-quick.js): first name, mobile, email, what you're looking for (used / new / not sure), part exchange yes/no. One Formspree submission tagged with a lead ref, `generate_lead` in GA. Success screen offers Find my BMW; details go over in sessionStorage so the funnel skips its gate, starts at the model question and sends at most one more submission under the same lead ref. People who go straight to Find my BMW still hit the hard gate.
3. How it works (three steps, a team led by Dan), then the existing content blocks moved lower, then FAQs (the finance FAQ stays here, with the full representative example rules as usual).

### Copy rulings for the homepage (Dan, October 2026)
- **No one-person claims.** Reviews mention Dan and Chloe, so never write "one person, start to finish", "just me", "I do everything myself" or similar. The angle is "your inside BMW guy": Dan is the customer's person on the inside, who knows the cars and the people and brings the right ones in (Chloe, the business manager, the valuation team). Keep claims provable: "I often hear about cars before they're listed", not "first to see every car".
- **Lead with Dan's friendly nature and genuine love of cars, not numbers.** Nothing about figures, numbers or finance in the hero, the meta/og/twitter descriptions or the How it works intro. Finance belongs in the FAQ and the funnels further down.

## Part exchange reg lookup (px-lookup.js, 11 October 2026)

- **Where:** homepage quick form (Reg and Approx mileage appear only after Yes or Maybe; required for Yes, optional for Maybe), Find my BMW's px1 reg step, and desk mode (desk.js has its own `lookupReg`, now also fired on blur of `#pxReg`, same endpoint).
- **Worker only:** every lookup goes to `vehicleproxy.danielcane1992.workers.dev?target=vehicle-lookup&reg=` (DVLA plus MOT history). Never call DVLA or the MOT API from the browser, and don't loosen the worker's origin lock. Test locally by mocking the worker.
- **What it shows:** a card with reg, year, make and model, colour, fuel, MOT expiry and last MOT mileage, then "Is this your car?" with Yes / Change. The last MOT mileage is suggested in the mileage box, but the customer confirms or edits it.
- **Handoff:** the quick form saves `pxReg`, `pxMiles` and `pxCar` (looked up details plus `confirmed`) inside sessionStorage `dsQuick`. Find my BMW's `pxFirst()` fills them in and starts the part exchange questions at px3 (or px2 if no mileage), showing "Already got these".
- **Single submission:** reg, mileage and `px_lookup` ride in the one quick form Formspree submission. No extra submission for the lookup. Find my BMW adds `px_lookup` to its own part exchange email.
- **Failure:** quiet. A calm note, no card, and they can still send with just the reg and mileage (`px_lookup` then says "Lookup not available, check the reg"). 9 second timeout.
- **Very new cars** have had no MOT, so there is no MOT mileage to suggest; the customer types it.
- Tests: /workspace/site-review/elevate/px_test.py (mocked ok, failed and Maybe paths).
- **Mileage estimate (Dan's formula):** `dsPxLookup.estimate()` takes the last two passed MOTs (km converted, same day retests collapsed), miles a month = difference / real months between them, plus that rate times fractional months since the last MOT, rounded to 100. One MOT: average since first registration if the data has it (the worker doesn't currently return a registration date, so in practice the last reading as is). No MOT: blank. Falling reading or over 5,000 a month: last reading. Customer sees "About 48,600 miles, estimated from your MOT history. Please check and update."; desk shows the working ("Last MOT 41,234 (10 Mar 2026), about 1,050 a month, 7 months since, estimate 48,600") and it goes in Will's email and the PX rows, labelled estimated. Unit tests: /workspace/site-review/elevate/px_estimate_test.js.

## Team home lights, the app install card and Secret Santa (9 November 2026)

- **Status lights** (`team-status.js`, drawn by `team-home.js`): every system tile on `team.html` has a real Up / Down light; tap it for the reasons. Checks: `.info/connected`; the `lockup-emails` Action judged on the age of its last *successful* run (under 40 minutes inside its Monday to Saturday 06:00 to 19:59 UTC window, otherwise it must have run well near the end of the last window), so one run GitHub fails without starting never turns it red; this week's lockup rota; today's showroom cover plan after 07:45 on open days; the calendar settings loading; the last `board-check` run. GitHub's API is read without a token (the repo is public), cached 5 minutes in `localStorage`.
- **Get the Ruxley Team app** card (`team-install.js`): Install button from `beforeinstallprompt` on Android and desktop Chrome, Share then Add to Home Screen steps on iPhone; hidden when running installed and for 14 days after Not now.
- **Sign up mode**: `team.html?signup=1&email=...` shows Create your Team login (email, PIN twice, **Verify email**). The verification email links back to `team.html?verified=1` (falls back to Firebase's plain email if the domain is not authorised), and the Check your email screen reloads the account every 5 seconds so it carries on by itself.
- **Secret Santa** (`santa/`, its own manifest and scope, so it installs as its own app). Members are keyed by email (lower case, `.` as `,`), which the rules compute from the verified sign in, so `santa/assign/<me>`, `santa/notes/<me>` and the giftee's `santa/wish/<k>` are personal reads enforced by the server. The **draw runs on the server** (`scripts/santa-draw.js`, called from every `lockup-mail.js` run; an organiser writes `santa/drawRequest`), so no browser holds the whole list. `santa/sealed` is readable only by an admin after `santa/uncovered/<drawId>` is written, which is permanent and shown to everyone; `santa/audit` is append only. The member list is frozen while a draw exists (so nobody can repoint an email to read someone else's). `santaTest/` is the practice copy (`?practice=1`). Tests: `node scripts/test-santa-draw.js`, `scripts/test-santa-rules.mjs` in the emulator (setup as `test-shifts-rules.mjs`). Image credits in `santa/CREDITS.md` (all CC0).
- **Secret Santa timing (second round, 9 November 2026).** `santa/settings`: `budget`, `exchange` (date), `announce` (London `YYYY-MM-DDTHH:MM`) with `announceTs` (ms), `live`, `reminders`; only Dan (admin) writes them, any verified sign in reads them. **Coming soon** until `live` (staff see the Coming soon screen; organisers still reach Elf HQ; the team home button carries a Coming soon ribbon). **Launch** (Dan, Elf HQ, `santa/launchRequest`): the server draws the names if they are not drawn, sets `live`, writes `santa/launched` and queues one email per person (`santa_launch_<id>` in the notify queue), once only. The rules refuse everyone's pairing (and wishlist or note probing) until `live` and `announceTs`; a "names are out" email follows at the first run after `announceTs` if the launch was earlier. Weekly reminder Mondays from 10:00 London, an eve email on the last Monday to Saturday before the exchange, none on or after it, switch `reminders`. Marks in `santa/mail/*` and never overwriting a queued id keep every email to once. No email on the public queue names a giftee (since 14 November the private launch email does, see below). Cancel is refused after launch, a redraw after the names are out. `santaTest` sends one sample of each email to Dan only. Tests: `node scripts/test-santa-draw.js [runs]` (fuzz, sizes 2 to 60, plus the server timeline), `scripts/test-santa-ui.js` (Playwright, stubs), `scripts/test-santa-rules.mjs` (emulator).
- **Secret Santa reveal (10 November 2026).** Names come out only when Dan presses Go in Elf HQ, after checking the entries list and the Are you sure? pop up. `settings/live` is the reveal gate. `announceTs` is not used to release names, and Elf HQ no longer asks for a launch or announcement date. Opt in closes on Saturday 14 November. Exchange day and budget for the 2026 run: Saturday 5 December, £20.
- **Secret Santa opt in (10 November 2026).** One tap email, no sign in: `santa/optin.html?t=<token>&c=in|out`. Tokens live at `santa/optins/<token>` (unguessable, not listable, even by Dan). The page writes only `choice` / `choiceTs` / a guest wishlist, and only until launch (Dan presses Go) or `settings/optInUntil` (14 November). Elf HQ reads `santa/replies` (name, email, in/out/pending, no tokens). `scripts/santa-draw.js` `syncOptins` adds opted in people to the nice list (extras if they are not on the Team list), takes opted out people off, copies a guest wishlist to `santa/wish/<k>`, and after Dan presses Go (settings/live) writes that person's pairing only to `santa/guestGift/<token>`. Names are never revealed by an announce clock. The same link is how extras (Tina, Lisa, Elvinas, Faith, Fleur and anyone else without a Team login) see who they have. Emails are built by `scripts/santa-optin-mail.js` and are not queued until Dan says. Tests: `scripts/test-santa-optin-ui.js`, plus additions in the draw, rules and santa UI suites. Service worker `team-v11`. Exchange is at the team meal on Saturday 5 December: if you are not coming, pop your gift in the bag and presents are given out before you leave that day.


## BMW 1 Series configurator (`configurator/1-series/`)

Added 11 November 2026 at Dan's request: an independent BMW 1 Series (F70)
configurator (model, colour, wheels, upholstery, trim, packages, options,
accessories, summary) with indicative BMW UK prices from November 2026.
Static, self-contained, no backend: the build lives in the query string (share
link), and "Send this build to Dan" opens WhatsApp or email on the visitor's
device. All prices and rules are in `configurator/1-series/data.js`; items not
confirmed on BMW UK carry `unverified` and show as TBC (list in its README).
Car visuals are stylised SVG drawn in `car.js`, no BMW imagery. **Hidden for
now** (Dan: "Host it but no index for now"): `noindex, nofollow` meta,
`Disallow: /configurator/` in `robots.txt`, out of `sitemap.xml`, not linked
from any nav or page. The monthly figure is an illustrative calculation, not
a lender's representative example; `financeExample.show` in data.js turns it off.
- **Secret Santa: personal links for everyone, and organisers win (14 November 2026, launch day).** Dan: "it shouldn't be necessary to log in, the links should be personal to each person". At Go, `ensureLinks()` in `scripts/santa-draw.js` gives every drawn person a personal opt in link: an existing link is kept (switched to `in` if Elf HQ kept them in or they never replied), anyone without one (an Elf HQ extra, a team member who never replied) gets a new 32 character token. The launch, weekly and eve emails then carry that link and say "no sign in needed"; the guest page already shows the pairing, the giftee's wishlist and their own wishlist box. **Those emails go on `lockupPrivate/notify`, never `lockup/notify`**: the whole `lockup` tree is world readable and a token there is anyone's pairing. `lockup-mail.js` never prints the text of a private item, even in a dry run (Actions logs are public). In lockup test mode nothing carries a link. **An organiser's change made after someone's reply wins**: `syncOptins` used to take anyone who said not this year off the list on every run until opt in closed, so adding them in Elf HQ (Danny, 14 November) was undone before the draw, silently; and someone who said I'm in was put back however often they were removed. The server now keeps `santa/optinAdded/<k>` (when it added them from a reply, server only), a member written after both the reply and that time stays in, and a removal after it stays off; a fresh tap on the link afterwards still counts. `replies/<k>.elves` marks those, shown as "(Elf HQ)". The Check the entries pop up now lists the nice list itself first, since that is what is drawn. **The launch email names the giftee** (Dan, same day: "The launch email doesn't say who everyone has got???"), with their wishlist so far, and the weekly and eve emails use the name too; only ever on the private queue and only once `live`. **A sent Santa email keeps nothing but its marker**: `scrubSanta()` in `lockup-mail.js` nulls `html` and `text` on every sent `santa*` item on every run, public or private, and the send itself does the same. That was found the same day: the 17 opt in emails of 10 November had been queued whole on the public `lockup/notify`, every personal link readable by anyone, and they were scrubbed by the first run after this. Test: `scripts/test-santa-scrub.js`. Tests: the launch day rehearsal block in `scripts/test-santa-draw.js` (fails on the old code at Danny's case); the e2e and draw tests read both queues.
- **Secret Santa launch, 14 November 2026: the false start.** Dan pressed Go at 09:59; 17 drawn, 17 launch emails with personal links. **Every link then showed "names will be revealed"**: `optin.js` decided the names were out from `santa/settings/live`, and `settings` is only readable with a verified sign in, which a guest on a link never has, so it never arrived. The UI stubs enforced no rules, which is why every test passed. `namesOut()` now also counts the gift itself: `guestGift/<token>` is readable only once `live` is true, so a successful read is the signal, and the page asks again every minute while it is open. The stub now takes `data.__deny` (regex paths the real rules refuse) and the opt in and e2e suites model a guest with it; both fail on the old page. **No sitting out from 14 November** (Dan): the link page has no Not this year or change of mind button, an old `?c=out` link does nothing, and `save()` only ever writes `in`. **One "False start! Here's who you've got" email each** (`kind: 'restart'`, private queue, giftee and wishlist, the same link) goes on the run after the launch, only on the real list and only for a launch at or before `RESTART_FOR_LAUNCH_BY` (10:00 UTC that day), marked `mail/restart` so it never repeats and never fires for a later year.
- **The Christmas rota and Patryk (14 November 2026).** Dan sent the managers' Christmas rota as a picture (21 December to 1 January). The same day he and Tomi swapped: Dan in on Christmas Eve and off New Year's Eve, Tomi the other way round (the table, not the picture, is now the truth). **Updated 18 November** from Dan's latest picture: Clive and Karis swapped the 29th and 30th (Clive off Tuesday 29, in Wednesday 30; Karis the reverse); every other cell and the managers line were unchanged. It lives in code as `FIXED_ROTAS` in `lockup-rota.js` (`rotaDay(date)`, `rotaClosed(date)`), not as seeded absences: forty odd seeds would each have queued a manager email, and a table is one place to read and change. **Off on the rota is away everywhere** because `absentOn` adds it (kind `rota`), and every system already reads that: the calendar, lockup re-pairing (`applyAbsences`), showroom cover, the forecourt check and the Monday email. **In on the rota** puts someone on the calendar and showroom cover even on their usual day off (`personDay` why `rota-in`, and it decides a bank holiday too, so the 28th needs no `shifts/bh` record) but never makes them a lockup candidate, so Chloe's weekday never-lockup stands. A real absence still wins over the rota. Closed: 25, 26 December and 1 January (27th is a Sunday). A fixed day's minimum is the rota itself, so Christmas Eve and New Year's Eve (4 and 5 sales) are not flagged short unless somebody on them books time off. Rota days off are left out of the "away" lists in the Monday email. The day panel says the rota, the note (bank holiday hours 10am to 4pm on the 28th) and the manager on. **`STARTS`** (same file) makes a new starter away everywhere before their first day (kind `notstarted`), so they can be added to the team early: Patryk joins the sales team on Monday 30 November 2026. He is in the rota table as `patryk`, which only takes effect once he is on `lockup/config/team` with that id (Team admin makes the id from the first name). **Updated 1 December 2026:** his usual day off is Thursday (`off: 'thu'` on the member record, never lockup or showroom that day). Showroom cover is staggered: `COVER_STARTS.patryk` is Monday 7 December 2026, so he can do lockup at once and only joins the showroom rota from that date (`coverReady`). The Christmas table still has him in on Thursday 31 December (New Year's Eve), which a fixed rota is allowed to do; flag that with Dan if it should change now his day off is known. The lockup rota still treats every bank holiday as closed, the 28th included. Test: `scripts/test-christmas-rota.js` (317 checks, the picture cell by cell, then the calendar, minimums, lockup, cover and the Monday email); two `test-shifts.js` examples that used 25 December as a made up bank holiday now use a Friday in May.
- **Team login verification backup (11 November 2026).** Firebase's own verification email (from noreply@forecourt-1b6bc.firebaseapp.com) can be quarantined by Hedin's Outlook, which left Sergio (and Danny and Molly) stuck on "Check your work email". Now `team-backend.js` also writes `authHelp/verifyReq/<uid>` (own email, server time, any Firebase error as `clientErr`) on every sign up and Send it again. `scripts/auth-help.js`, run from `lockup-mail.js` on every lockup-emails run, emails a fresh Firebase verify link (Admin SDK `generateEmailVerificationLink`) from our own mailer as "Ruxley Team" if still unverified 2 minutes later (at once if Firebase errored), at most every 10 minutes and 4 a day. It also sweeps unverified password accounts on the team or manager list made in the last 14 days, once each. Team admin has a "Waiting to verify" card (admins only): Verify writes `authHelp/approve/<uid>` and the next run sets emailVerified. Everything is logged at `authHelp/log/<uid>` and `authHelp/sent/<uid>`. Tests: `scripts/test-auth-help.js`, `scripts/test-authhelp-rules.mjs`, additions in `test-team-ui.js`. Service worker `team-v12`.
- **Showroom cover follows the team calendar all day (13 November 2026).** `scripts/reception-mail.js` plans a day once and only re-planned when a shift was empty, so an absence recorded after the plan never reached the rota: Danny was put on the 09:00 shift at 09:28, marked away on the calendar at 09:33, and stayed on cover. Step 1c now frees, on every run, any shift that has not ended whose person has an **absence record** for the day (`LockupRota.awayOn`: a holiday or absence, not cancelled; not "can't lock up"). **Never key it off someone missing from `ShiftRota.staffOn`**: that list is also empty when a read fails or a bank holiday rota has not loaded, and the first version did exactly that, so one bad read would have stripped the whole day's cover, emailed the managers about every shift, and (since a freed person is marked declined) kept the right people off it afterwards. A failed absences read is `{}` and frees nobody. A freed shift is logged as `absent` with reason "Off on the team calendar", the person added to that shift's `declined` (so the refill counts as a reallocation and is emailed now, not held), `offCalendar: {personId, ts}` on the shift, and one note to the managers (`rc_*_off_<date>_<shift>_<person>`). A shift that has ended is history and is left alone, and so is a person a manager picked for the shift, who volunteered to take it, or who is a one-off booked in for the day. Tests: the last block of `scripts/test-reception-job.js`, which fails on the original code with the same result as the real morning, and on the first version of the fix with the empty staff list case.
- **Dropping out after the names are out (16 November 2026).** Ruby withdrew. The draw is never run again once people have seen who they have, so `withdraw()` in `scripts/santa-draw.js` takes them out of the chain: the person who had them takes over whoever they had, and every other pairing stays exactly as it was. Their member, pairing (`assign`, `sealed/pairs`), wishlist, notes, `guestGift` and link (choice `out`) go, `draw/count` drops, and `santa/withdrawn/<k>` makes it once only. No email is sent; the next weekly reminder simply names the new person. It refuses and changes nothing if the two had each other or the result would not be a valid draw, and logs name nobody. To withdraw someone else, add their email to `WITHDRAWN` (real list only; tests pass `withdrawn: []`). Test: the last block of `scripts/test-santa-draw.js`. Note: the Santa UI suites (`test-santa-optin-ui.js`, `test-santa-e2e.js`, two checks in `test-santa-ui.js`) read the real clock and fail since opt in closed on 14 November; that is the date, not a fault.
- **Showroom cover is two people a shift (17 November 2026).** Dan: "2 people per shift now please. If someone needs to do a double shift, that's fine, as long as they get a gap between them". Each shift is **two seats with their own id**: `am` and `am2`, `mid` and `mid2`, `pm` and `pm2` (`SEATS` and `seated()` in `reception-rota.js`; the first seat keeps the shift's old id, so days planned before read the same). That is deliberate: every record, email id, decline, take, assign, nudge, walk-in reallocation and history row was already one person per shift id, so all of it works per seat untouched. `planDay` never puts one person in both seats of a shift (`sameTime`) and never back to back (`tooClose`: touching counts, so am then mid is refused and am then pm is fine; Saturday's 12:00 to 14:00 gap makes am and pm fine too). Fewest shifts today still sorts first, so a double only happens when nobody free is on nothing. The job refuses a take or a manager's assign into the other seat of a shift the person already holds (marked handled, nothing changes); a volunteer may still take a shift next to their own, since that is their choice. A seat that has already ended today is skipped (`skip` in `planDay`): never filled, never reported short, which is what kept the afternoon of 17 November, when the second seats arrived, from emailing anyone for the morning. When both seats of a shift are short the managers get **one** note ("either place ... choose two people"), not two. `walkinCoverReallocate` finds whichever seat the taker holds. The cover page labels the Assign list (other place disabled, "no gap", "already on another shift") and hides Take on the other place of your own shift; the wall board's badge and rota and the public `rota.html` show one line a shift with both names and "+ 1 needed". Pages load `reception-rota.js?v=2`. Tests: `scripts/test-reception.js` (plus 3,000 random days that never break the gap rule) and `scripts/test-reception-job.js` (six sales people in its team now, and the mid afternoon upgrade of a one seat day).
- **Showroom cover: personal links and a reminder every 15 minutes (17 November 2026).** Dan: "up the ante ... asking sales executives to confirm whether they are covering or not ... once every 15mins until they say they are covering, make the covering/not covering link not require a login but be a unique link". **Links**: `scripts/reception-mail.js` mints one token per person per seat per day (`crypto.randomBytes(24)`, 32 characters) at `coverLink/<token>` = `{date, shift, personId, name, from, to}` with the server only index `coverLinkIdx/<date>/<seat>_<person>` = `{t, h}`; both are top level because the whole `lockup` tree is world readable. The rules let anyone read a link by its exact token (never list), and write one `answer` `{kind, text?, ts: now}` to it with no sign in; nobody can write the link itself or the index. `cover.html` (+ `cover.js`, noindex, `Disallow`) shows "Hi NAME", the shift, I am covering and I cannot cover with the same reasons as `reception.html` (Other needs words), and kicks the job through the worker's `cover-kick`. **It never answers on load, even from the `a=covering` link**: work email links are opened by link scanners before the person sees them, and a scanner must not tell the managers somebody is covering; one tap does it. Each run reads the index and applies a new answer exactly as a tap on `reception.html` would (covering, or declined with the reason, which step 1 then reallocates in the same run). An answer for a seat the person no longer holds, or a made up token with no index entry, changes nothing. **Every email carrying a link goes on `lockupPrivate/notify`** (`private: true` on the queued record, stripped by `makeQueue`), and `lockup-mail.js` counts both queues when deduping. Links are only made in live mode (`links: !TEST`), never in a dry run; in test mode the emails keep the signed in page. Links are pruned with their day after 14 days. **Reminders**: from the first cover email (10 minutes before the shift, or the moment they were put on if later), every 15 minutes while the seat is `assigned` and the shift has not ended, `rcId('nag', date, seat, person, k)` with k the reminder number (so each goes once whatever the run timing), "Reminder:" then "Still waiting:" from the third, which also sends the managers one note (`nagMgr`). Confirming or declining (on either page) stops them. A seat's `ts` ahead of the run's clock reads as just now. **The rules also had to let the second seats answer**: `reception/$date/$shift` only accepted `am|mid|pm`, so from 17 November nobody in `am2`, `mid2` or `pm2` could tap I am covering on `reception.html`; it is now `(am|mid|pm)2?`. **Both need the rules publishing** (SECURITY-STAFF.md); until then the reminders still go and the link page says it could not open and points to `reception.html`. Tests: `scripts/test-reception-job.js` (links, privacy, answers, reminders, forged and stale links, pruning), `scripts/test-cover-ui.js` (22, the page against the stubs; the database stub's `set` now refuses `__deny` paths too) and `scripts/test-cover-rules.mjs` (40, in the emulator, setup as `test-shifts-rules.mjs`).
- **Showroom cover: start of shift email to the managers, Nudge and I am here by link, reasons required (17 November 2026, evening).** Dan: "it is very important the showroom is covered at all times and if someone cannot cover they need to say why. Send an email to managers at the beginning of each showroom shift showing who should be on shift with a nudge person 1 / nudge person 2 if they aren't in the showroom". **Start of shift** (step 2d in `reception-mail.js`, `RR.startEmail`): once a shift (`rcId('start', date, base)`), from the shift's start until it ends, to `managers`: each place with the name and Confirmed, covering / Not confirmed yet / Nudged, not answered yet / Cannot cover, being replaced / Nobody yet / Nobody free, the subject counting how many have confirmed, and a red Nudge NAME button per person on. **The Nudge is a managers' own link** for that person and seat (`coverLink` with `role: 'manager'`, index key `m-<seat>_<person>`), so it needs no sign in, and the email goes on the private queue when it carries one. A manager's link can only `nudge` and a person's link can never nudge; the job enforces both, whatever the rules allow. A nudge writes the same `absent` record a manager's tap on `reception.html` writes (`by: 'manager email'`), so step 1 logs it and sends Where are you?, which now carries the person's own link: **I am here** (kind `here`: the absent reply goes to the managers and they count as covering) or the cannot cover reasons. **Reasons**: `RR.needsWords()` is `cannot` and `other`, and `RR.answer()` now refuses either without words, on both pages and in the rules (`reception.html` already asked for them); with a customer, not in today and off site name the reason themselves. **Old queued emails**: a cover email queued before links existed and not sent yet is removed from the public queue and queued again with the person's link (step 2b), which is what moved 18 November's six, planned at 17:30 on the old code. Tests: additions in `scripts/test-reception-job.js`, `scripts/test-cover-ui.js` (34) and `scripts/test-cover-rules.mjs` (48). The rules still need publishing for any of the links to work (SECURITY-STAFF.md).
- **Secret Santa on the wall (18 November 2026).** Dan: "a secret Santa page on the rotation, very festive, with a short poem, reminding everyone to update their wishlist and get shopping". A view in the board's rotation (`#santaview`, `kind: 'santa'`), between the forecourt and the birthdays: string lights, falling snow, a six line poem, "N sleeps to go" to the exchange (London calendar days, "Today!" on the day), the £20 budget, Saturday 5 December at the team meal, and two cards: update your wishlist and get shopping, both through the link in their Secret Santa email, no sign in. **It shows no names and no pairings**, and the board has no way to read them. `SANTA.exchange` ('2026-12-05') is the only date: `santaLive()` takes it out of the rotation by itself after that day, so nobody has to switch it off. Switch `santa` in the admin console (absent means on, like every slot), pinnable from both the board's panel and the console (`VIEWPINS` here and in `admin.html`, twins). Cheap for the LG: 26 flakes and 18 bulbs built once, transform and opacity only, and their animations are paused unless the view is showing; under reduced motion there is no snow at all.
- **Welcome to the team, Patryk (1 December 2026).** A view in the board rotation (`#welcomeview`, `kind: 'patrykwelcome'`) for his first week: typography only ("Welcome to the team" and his name). His photo stays on the profit challenge card (`team/ps.jpg`) but is not on this slide. It sits in the first extra slot after the used car board. `welcomeLive()` compares London local time to `WELCOME.until` (`2026-12-08T09:00`) and takes the slot out by itself at 09:00 on Tuesday 8 December 2026, so nobody has to switch it off. Switch `patrykwelcome` in the admin console (absent means on, like every slot), pinnable from both the board's panel and the console (`VIEWPINS` here and in `admin.html`, twins). CSS only: transform and opacity, paused unless the view is showing; under reduced motion it is static. No video and no photo buffer.
- **Sold cars' scrape info is kept for 30 days (18 November 2026).** Dan: "with the scrapes, can we retain ideal file scrape info for 30 days". `car-details.py` and `stock-finance.py` used to delete a sold car's entry on the next full run; they now move it to **`automation/sold-archive.json`** (`automation/sold_archive.py`), one line a car keyed by listing id: `{gone, details, finance, ladder}`, `gone` the London date it was first found missing. An entry goes after 30 days (`KEEP_DAYS`), and at once if the car comes back into stock. **A separate file on purpose**: stock.html, compare, Find my BMW, the quiz tables and `stock-images.py` read `car-details.json` and `stock-finance.json` as the cars in stock, so a sold car left in them would be counted, checked for dead photos and offered a payment. Nothing customer facing reads the archive, and a quote in it is never shown. `stock-sold.json` keeps 30 days too (`keep_days` 30), while compare.html still calls a car SOLD for 7 (`show_days`). `daily-refresh.py` commits the archive with parts 2 and 4 (the path must exist or `git add` refuses the whole list, so the file is committed even when empty). Seeded from git on 18 November (`python3 automation/sold_archive.py --seed`, refuses a shallow clone): 158 cars. New cars and `lookup/` already kept 30 days. Test: `scripts/test-sold-archive.py` (board-check).
- **No double shift two working days running (25 November 2026).** Dan: "try and avoid giving people double shifts 2 days in a row. I.e. I did am and pm shift yesterday and have am and pm shift today". `RR.doubledBefore(all, date)` finds who held two or more seats on the most recent earlier day with a plan within three days (so Saturday counts for Monday), and `planDay` takes it as `doubledBefore`. It is **a preference, never a block**: those people go behind everyone else for a second shift today, and for a first shift on a seat that could become half of a double (`pairable`: morning or afternoon), which lands them on midday, the one shift that touches both and so can never be doubled. Fewest shifts today still sorts first, so they always get a shift if there is one, and a seat nobody else can take is still filled. Checked on the real 25 November plan: the old rule gave Dan 9 to 12 and 3 to 6 again; the new one gives him 12 to 3 and the double to Tomi. A day already planned is not re-planned, so it applies from the next plan. Tests: the block in `scripts/test-reception.js`.
- **SwipeToDrive shows Hedin's new car stock deals (26 November 2026, PR, awaiting Dan).** Dan: "the recent new car stock deals, build them into SwipeToDrive including the prices and monthlies" and "Hedin stock offers list, including the 520 deals". `lookup/new-offers.json` is a hand kept list copied from https://hedinautomotive.co.uk/buy-car/latest-offers/bmw/bmw-immediate-delivery-cars and the BMW Financial Services quote each offer links to (personalised-quotes.bmwgroup.com). One entry per car keyed by `order_number`, so it sits on the real `new_stock` card from `lookup/new-stock-lite.json`; a car no longer in stock simply shows no deal. `ctMatch.applyOffers` (match-core.js) runs after `applyLenderQuotes` and replaces the lender quote with the deal only when the entry is `active`, inside `valid_to`, and adds up (customer deposit + contribution + payments x monthly, plus the final payment on PCP, equals total payable); otherwise the car is exactly as before. Card: `NEW • UNREGISTERED` plate, Deal tag, price and `£X/month`, deposit and saving chips, "Finance subject to status. 18+. T&Cs apply." (file `legal`), then the full figures; the Hedin photo goes first with object-fit contain so the whole car shows. Never estimate a figure: copy it from the quote or leave the deal out. Enfield 520i entries are `active: false` because BMW's quote page said Quote Expired on 26 November. Tests: `swipe-drive/tests/offers.test.js`, `swipe-drive/tests/e2e_offers.py`.
- **"I am not in today" is about the day, not the shift (26 November 2026).** Dan: "When Clive said he wasn't in yesterday morning, it removed him from the AM shift but kept him on the pm shift and lockup". On the 25th Clive answered I am not in today on the 9 to 12 at 08:51; at 13:46, when Dan could not cover the 12 to 3, the shift was handed to Clive, because a decline only ever marked that one seat. Now `scripts/reception-mail.js`, handling a decline whose reason is `RR.REASONS.notin`, writes an **absence for the day** to `<lockup root>/absences/rc_notin_<YYYYMMDD>_<person>` (`notInId`; kind `absent`, status `approved`, by Showroom cover, once only), the same record a day's absence on the calendar makes, so everything follows it: step 1c frees every other shift of theirs that has not ended (logged "Said they are not in today"), the plan never picks them again that day (even a `ONE_OFF_IN`), the calendar shows them away, and `lockup-mail.js` re-pairs the lockup night **in the same run** (`saidOut` from `RC.run`, then `applyAbsences`) and queues the usual "off, lockup re-paired" email to the managers when it moved them. A manager can cancel the absence on the calendar if they turn up after all. Test: the last block of `scripts/test-reception-job.js`.
- **No Google sign in, anywhere a person signs in (26 November 2026).** Dan signed in on team.html with his personal Google account and was told it was not a work account; asked to make it an admin, then: "And thought we were removing Google login?" (he asked on 12 November to remove the need for one, and only the deal logging was changed then). The **Sign in with Google** buttons are gone from `team.html`, `team-admin.html`, `shifts.html` and `santa/index.html`: everyone signs in with their work email and PIN. "That isn't a work account" now offers **Sign out and use my work email**, which signs the personal account out and shows the PIN card. **The staff sign in card (`staff-auth.js`) no longer opens Google either**: its button goes to `team.html?next=<this page>`, and `isStaff()` counts Dan's own verified work login (the creator's email) as staff, which every staff rule in `database.rules.json` already accepted alongside `staff/<uid>`. So the admin console and the board's staff controls work on Dan's work email and PIN with no rules change. The personal Google account change made earlier the same day (letting a `staff/<uid>` personal account in as Dan) was reverted rather than kept. A Google session a browser already holds still works until it signs out, and `staff/<uid>` accounts still count as staff on the staff pages. Tests: `scripts/test-team-ui.js` (no Google on the sign in card; the way out of the wrong account screen).
- **SwipeToDrive puts cars without photos at the back (27 November 2026).** Dan: "All the used car photos appear to have dropped out". They had not: every photo address answered 200, and stock.html, today's offers and lookup all showed them. What happened is that Hedin listed seven Ruxley cars that morning (ids 263029 to 263035) **before photographing them** (their own listing pages carried `car_images: []` and no primary image), and SwipeToDrive's deck gives just arrived cars a nudge, so the first five cards a customer saw were all "Photos coming soon". `ctMatch.photoless(c)` (a used or new stock car with no `image` and no `images`; model placeholders, kind `new`, never count) is now the second sort key in `rank()`, after `unconfirmed` and before the score: such a car stays in the deck but goes behind every car that has a picture, and moves forward on its own once Hedin photograph it and the morning job picks the photo up. A deep link (`?reg=`) still puts its car first. `match-core.js?v=48`, sw `sd-v83`. Tests: `swipe-drive/tests/photoless.test.js`; `card-premium.test.js` now accepts any sw version from `sd-v82` up. (`new_stock`, `offers` and `spec` tests read today's stock files and failed on main before this as well.)
- **Patryk's welcome slide has 50 ways to spell his name (1 December 2026).** Dan: "On the welcome to the team Patryk can we have 50 different spellings of his name as a running joke separated by commas". Under the big name on the board's welcome view (`#welcomeview`, on the rotation until 09:00 on 8 December) sits `.welcome-alts`: a small gold "Also known as" and then 50 spellings, comma separated, none of them Patryk, no two the same (checked case blind) and none that only differs by an accent you cannot see from across the room ("Patrìk" read as a second "Patrik" on the wall, so it became "Patrycks"). It fades in after the name, paused unless the view is up, and shows at once under reduced motion. Measured at 1920x1080 (five lines, nothing near the corner badges) and 390x844 (fits one screen).
- **Reload every board screen from a manual run (1 December 2026).** Dan: "Push refresh". `boardcontrol/reload` is staff only, so an agent cannot write it, but the `lockup-emails` Action holds the service account: its manual run now has a `board_reload` switch (`BOARD_RELOAD`), and `lockup-mail.js` writes `Date.now()` there first thing, exactly what the manager panel's "Reload every screen" writes. Not in a dry run. Dispatch with `-F 'inputs[dry_run]=false' -F 'inputs[board_reload]=true'`; the rest of the run is an ordinary 15 minute run.
- **Units leaderboard, and profits added against Sales Docs plates (7 December 2026).** Dan: "Do you have data around how many used car deals everyone has done from the sales doc scrape? ... enabling Will Potter to enter profits against a list of number plates and have the profit challenge rotate between no. of units leader board and profit leaderboard", and when asked where the plates should come from, chose **extend the scrape**. **What the scrape holds today:** `sales-orders/handover.json` (plain; `feed.json` beside it is encrypted) is written by Dan's own Sales Docs scraper, which lives outside this repo. On 7 December it held 151 orders, Ruxley BMW and Corporate, every one a new car (76 plates, BMW commission numbers, not one reg matching a car we have had in used stock), `dealfile_type` null throughout, and no profit figures. So nothing in it could count used deals yet. **The board side is built and waits for the data:** `team-board.html` loads the file (`loadSales()`) and treats an order as a used sale when `dealfile_type` contains "used", or, failing that, when its reg is a car in `lookup/stock.json` or `lookup/recent.json` (not `lookup/_history.json`: no `.nojekyll`, so an underscore file is not published). A sale belongs to the month of its `delivery_date` (else `order_date`), the board's existing rule for a car sold at a month end and collected the next. The exec is matched by `execFromName()`, the paste importer's rule (one exec or nobody, never a guess). **Units count at once:** `counts()` adds this month's used sales whose reg has no deal yet, so the standings' "N / 8 deals", the Deals tile and the new view all include a car sold before its profit is in. **The units leaderboard** is a view (`#unscene`, `kind: 'units'`, `paintUnits()`) placed straight after the profit board in `views()`, so the two alternate: cars sold per exec, a bar to `UNIT_TARGET`, and "N waiting on profit". Switch `unitsboard` in the admin console (absent means on; `units` is already the number setting for the target), pinnable in both `VIEWPINS` (twins in `admin.html`). **Will's list:** the manager panel's "Used cars sold this month" (`renderSales()`) shows each plate still without a profit, with a profit box and Add, which writes an ordinary deal `{exec, profit, reg, ts}` through the existing `backend.add` (manager team login, the same path and rules as the form, so **no rules change**); a plate already on the board is refused, and a sale by someone not on the board is listed but has no box. **What the scraper needs to do** for this to fill up: include used deal files in `handover.json`'s `orders`, with `dealfile_type` set to something containing "Used", plus `reg_no`, `sales_exec`, `order_date` and `delivery_date` (the fields new orders already carry). Checked in a browser with a fixture of four used sales (two matched by stock reg, one by `dealfile_type`, one exec not on the board) and on the real file (empty list, honest message, board boots, nothing off the side at 390px).
- **The used stock scrape stopped on 5 December 2026, fixed 9 December.** Hedin changed `?page=N` to mean page N only (48 cars), so the snapshot's `&page=2` (46 Ruxley cars fit on page 1) and the group and photo jobs' `?page=40` came back empty and refused to write; both files sat on 5 December, 15 sold cars still listed and 10 hero photos dead. `group-stock.py` `list_all(query)` replaces paging: it reads the page's `__NEXT_DATA__` (`page_data()`, the list query with `limit` 48, not the facets-only one ahead of it), and a query over 48 cars is split on a facet whose counts add up to the total (branch, then body style, fuel, gearbox, colour; Enfield's 79 split by body), refusing if the parts fall short. URL values are the facet `text` ("SUV", "Enfield"), not the slug. The old `{"car_` scan also missed cars whose first key is not `car_` (17 of 48 on one page), which is why the list reader no longer uses it. The snapshot asks `car_brand=BMW&car_website_city=Ruxley`, the group and photo jobs `car_brand=BMW` (229 on the day, all five branches).
- **Main's history was rebuilt (noticed 7 December 2026).** origin/main is now a fresh history (61 commits on that day) sharing no commit with the old one; a pull in an old clone starts replaying thousands of commits and conflicts. Abort it, check the work is on the new main, then `git checkout -B <branch> origin/main`.
- **A deal is an order form created that month (8 December 2026).** Dan, with a photo of the paper "Get them out December!" board: "the number of deals should be number of order forms created that month". The paper board logs every form, new (green, commission numbers) and used (pink, reg and surname), per exec per day: about 19 in the first week of December. The board now counts the same way: `saleMonth()` is the **order date** month (it was the delivery month), so the units view's new, used and overall leaderboards, Will's list of used plates to add a profit to, and the "N / 8 deals" on the profit board all go by when the form was created. `counts()` reads, per exec, the higher of that month's Sales Docs forms and the deals on the board, never the two added (a used car with its profit in is a form as well, and the wall cannot match them because the registrations are private). **The scrape is the limit:** the capture of 7 December held 9 December forms against the paper board's 19 (nothing for Danny or Mon, one of Carl's three, one of Tomi's three) and only four statuses (Provisional, Confirmed, Ready for Handover, Assigned to Auditor), so a form that has moved past those, or was never captured, is missing. The fix is in Dan's scraper (every deal file created, whatever its status, with its creation date as `order_date`), not here.
- **Order forms dated by when the signed form went on the file; units view relabelled (9 December 2026).** Dan: "every deal file created this month, whatever its status", "used stock intakes shouldnt be included", "the team board should say order forms created this month by name, new, used, both, to be clear", and, after a photo of the paper board (pink used, yellow new), "Update the leaderboard accordingly with this new found methodology as it appears accurate now". **How `order_date` in `sales-orders/handover.json` is now set** (Dan's scraper, outside this repo): a used deal is a "Used Vehicle PX/PI" file opened when the car came into stock, often months before it sells, so the list's date (the file's creation) is wrong for it; the deal file page's typed Order Date is edited by staff (seen set to future days and to days off). The scraper uses, in order: the earliest **Added** date of the page's **Sales Order Form** document, else the typed Order Date, else the creation date; `order_date_source` says which and `created_date` keeps the creation date. Checked against the paper board for 1 to 7 December: 16 of its 19 forms matched (most on the same day), 3 were not on Sales Docs at all (Danny FJZ, Mon NAD, Carl WSF), 6 more had a form added in December but were not on the paper. New cars keep their creation date (the file is opened at order; it matched the board). Every status counts except **Open Stock** (stock intakes, never listed); other statuses (Manager Review, Cancelled/Deleted, Audited ...) are fetched with the site's own last-status-change filter, so only files that moved this month come back. Deal pages are read only for used deals and cached, re-read when the status changes. **On the board** the units view (`#unscene`) now reads "Order forms created this month", columns **New**, **Used** and **Both**, figures in forms; the admin console and view pin labels match. Counting code is unchanged: it already went by `order_date` month.
- **Product leaderboards from Nathan's sold emails (10 December 2026).** Dan: "this information should be used to form comprehensive leader boards, who sells the most of each product, it should be fun and interactive", and "Don't kill Nathan's app. He is only on a free plan be very conscious of this". **Data:** Nathan's `GET /v1/sold-emails` (every sold email sent in the last 30 days: type, exec initials, reg or AG order, soldAt, and products Ceramic Coating, Extended Warranty, GAP, SMART, Tyre & Alloy, Service Inclusive (new only), financed; no customer details; cancelled deals left out). It needs the office-display secret, so it is read only through our Worker `office-alerts-proxy` at `/sold-emails`, which keeps one copy for **10 minutes** (Nathan asked for 5 to 15, never per viewer) and serves the last good copy on a 429 or error. **Never call Nathan's endpoint from a page, and never poll it faster.** **products.html** is the interactive page (period chips, a podium per product, tap a product for the full table with attach % and maybes to chase, tap a person for their profile and badges; `?demo=1` draws marked sample data). **On the wall** the team board shows `products.html?wall=1` in `#prscene` straight after the units view (setting `productsboard`, view pin `products`); the slot only appears once the Worker answers with sales (`prCheck`, every 10 minutes). Simplified the same day (Dan: "Make this more straight forward i.e. products per unit, service inclusive doesnt count and finance cases are a separate thing"): the **products are only Ceramic coating, Extended warranty, GAP, SMART and Tyre & alloy**; the main board is **products per unit** (those products / units sold, shown to two places); **Service Inclusive is not counted anywhere**; **finance cases** (answer starting "Yes") are their own board and never added to products. A product counts when its answer starts "Yes"; percentages are of units sold. **Units board = orders taken (same day):** Dan: "Use this information to create the order taken leader board, but keep the ideal scrape to highlight descrepencies". The units view (`#unscene`, kicker "Orders taken this month", figures in orders) and the profit board's deal count (`counts()`) now use `orderCounts(mk)`: Nathan's sold emails (`SOLD`, kept from the board's 10-minute `prCheck`, by `soldAtLondon` month, `type`, exec initials) whenever the feed covers that month (`SOLD_FROM`, 30 days back), else the Sales Docs order forms (`scrapeCounts`). The Sales Docs scrape is unchanged and still feeds the 5pm sales check email (Recently Sold v Sales Docs) on Dan's PC.
- **Dead weight off the wall (10 December 2026).** Dan: "Remove any dead weight or non beneficial screens from the team board for now, deactivate them I..e. profit challenge is showing all 0 currently, don't show it until data is input". Both are automatic, not admin switches: the **profit board** (view index 0, `board`) is skipped by the rotation, by the arrow keys and on load while `profitIn()` is false (no profit entered for the month); it stays index 0 so a manager's open panel and a pin still show it. The **new car screenshot** (`newcar`) drops out once its upload is over 21 days old (`STALE_SHOT_MS`), and returns when a fresh one is uploaded. Left on: orders taken, product leaderboards, the Christmas rota screenshot (manager extra, 14 November), mug shot, who's in, forecourt, offers.
- **The Ruxley Way, its own screen (10 December 2026).** Dan: "The new car board is showing the Ruxley process, can we keep this on there as it's own entry and include product introduction at PX review and product presentation when the numbers are delivered also (adapt the uploaded image)", then "Bring product presentation before present the deal". Drawn as SVG in `#rwscene` (view `ruxleyway`, setting `ruxleyway`, after the product leaderboards; Kalam font), so the 21-day screenshot rule never hides it. Order: Meet & Greet, check-in, Qualification, check-in, 5 Point Presentation, Trade-In Appraisal, **Product Introduction (at the PX review)**, check-in, Demonstration Drive, Trial Close, check-in, **Product Presentation (before the numbers)**, Present the Deal, Negotiate & Close, Introduce Handover Team. Product steps are orange (`.pd`, gently pulsing) with their own key entry.
- **CitNOW leaderboard, under construction (10 December 2026).** Dan: "Let's get a CitNow leader board on the screen too, with the intention of including test drive stats on their too, create this in principle, with Under construction across it". `#ctscene` (view `citnow`, setting `citnowboard`, after The Ruxley Way) reads `citnow/daily.json` (the published one; `citnow/feed.json` is only on the PC) every 10 minutes and adds up the last 7 days it holds: execs with at least one video, ranked by videos then watched % (Watched status / videos). The Test drives column says "coming soon" until the Fullpower demo log (staff-stats/demolog.py) is signed in and running; a hazard tape reads Under construction. Hidden when the feed has no videos.
- **CitNOW and test drives, side by side (10 December 2026).** Dan: "make sure this doesnt drop out have two charts, citnow on one side and test drives on the other side". `#ctscene` is now "Filming & driving": CitNOW videos on the left (as above) and test drives on the right from `citnow/testdrives.json`, which `staff-stats/demolog.py --publish` pushes (per day, per exec initials, new and used counts only, no regs; last 60 days). The board adds up the last 7 days it holds and maps initials through `TEAM`; equal figures share a rank. The under-construction tape is gone. The view shows if either side has figures. The "DanSells Demo Log" task runs every 2 hours from 21:20 with `--publish`, which keeps the Fullpower login cookie (about 9 hours, renewed by each run) alive; the 5pm sales check email warns when demo-log.json is more than 6 hours old.
- **Used Car Profit Challenge, estimated profits (10 December 2026).** Dan: "its USED CAR PROFIT CHALLENGE £15k", "lets automate the figures and in wills weekly email invite him the opportunity to update/correct the figures. The leaderboard should say on a red banner profits to be validated, for fun not fact", "dont state the source of data on the page just say estimated", "yes to only doing those will didnt enter", and losses: "if a car loses £2000, dont reduce that sales execs profits by £2k, just treat it as a £0 profit deal". Flow: staff-stats makes `data/used-profit-estimates.json` nightly (regs, so never plain on the site); `staff-stats/publish_estimates.py` encrypts it (AES-256-GCM, key `staff-stats/state/profit-est.key`, the same value as the GitHub secret `PROFIT_EST_KEY`) to `profit-estimates/estimates.json`; `scripts/profit-estimates.js` (in lockup-mail.js, every 15 minutes, skipped without the secret) drops cars Will has entered (reg in profitprivate, this month and either side) and writes `profitchallenge/months/<m>/estimates/<hmac id>` = {exec, profit} (no reg) and `profitprivate/estimates/<m>/<id>` = {reg, exec, estimate, sold, vatq} plus `_meta.unassigned` (no exec: private and emailed, never on the board). No rules change: Admin SDK writes, existing reads. Board: `ESTS`, `allDeals()`, `boardProfit()` (losses £0 in totals and the chart, the deal list still shows the real figure), `splitTotals()` for the green checked / striped amber estimated bar and "N est.", red `#est-banner` and `#est-sum` while any estimate shows. profits.html: "Estimated £X" with Confirm, which saves it as Will's figure. profits-reminder.js: "check and correct these estimates", losses red, no exec amber. Known gap: a board-panel deal saved without a reg cannot cancel its estimate. Tests: `node scripts/test-profit-estimates.js`. **Unpriced cars (11 December 2026):** the estimates now start from Nathan's sold emails (Dan: "sold emails are the source of the information, with the other data to simply check against"), and the file has `unpriced[m]` = [{reg, exec, sold_date, reason}] for sold used cars with no estimate yet. The sync keeps them (minus cars Will entered) at `profitprivate/estimates/<m>/_meta.unpriced`; profits.html lists them with an empty box; Will's email lists each as "NO ESTIMATE: please enter". publish_estimates.py hashes everything but generated_at, so unpriced changes are pushed too.
- **F&I on the profit board (12 December 2026).** Dan: "use the cars sell value to calulcate estimated finance comms estimate for used cars, dont break them down on profit board, just show total profit, although break it down on the emails for will"; "yes include finance comms estimated"; "Publish it". The PC (`staff-stats/fi_estimate.py`, `publish_estimates.py`) adds `fi_products`, `fi_finance` (null: financed, no price yet) and `financed` to each car in the encrypted estimates: products at their report values (ceramic full price/discounted, warranty by length and power), finance by the car's ad APR. `scripts/profit-estimates.js` then (1) makes an estimated car's public `profit` chassis + F&I, (2) writes `profitprivate/fi/<m>/<id>` = {reg, products, finance, financed} for every car, and (3) writes `profitchallenge/fi/<m>/<dealId>` = £ for Will's entered deals: products + his own finance commission (`profitprivate/months/<m>/<dealId>/fin`) or the estimated finance. `team-board.html` adds `d.fi` to a deal (`dealTotal`); the losses-as-£0 rule applies to the total. `profits.html` shows the F&I line under each car and, on a financed deal Will has entered, a Finance commission box (blank = back to the estimate); the board picks it up on the next lockup-emails run. The `fin` field needs `database.rules.json` published (Dan publishes rules in the console). The board never shows the breakdown; Will's emails do.
- **Ruxley used stock screen and board grouping (12 December 2026).** Dan wanted "the best earners" of the cars not sold yet: "use stars 1 star per £1k, show ageing stock too. only do this for ruxley stock, can you use the used car list of available cars from the website then get the profit info?" `staff-stats/stock_profits.py` takes the cars from `automation/hedin-stock-snapshot.json` and reads Coopers read-only (Retail Prepared, Retail Unprepared and Due/SOR, matched by reg; `used_profits.estimate` with the website price as the sold price; days from `dtPurchaseDate`). It publishes `stock-board/top.json` = {earners: [{model, colour, year, stars}], ageing: [{model, colour, year, days}]}, with no regs and no £ (the full figures stay in staff-stats `data/stock-profits.json`). Board: `#stscene` "Cars to push" (view `stock`, setting `stockboard`, `stPaint`/`stCheck`). Grouping: Dan said "all the performance related in order, then used cars then new cars". `views()` keeps the board at index 0, then used cars, new cars and the rest, with performance (units, products, CitNOW, Ruxley Way) last, so the loop reads performance, used, new; `VIEWPINS` is in the same order. Emails and pages never name a data source (Dan: "dont include mention of source data on the email").
- **Products per unit is simply products ÷ units (10 December 2026).** A 3-unit minimum was tried and taken out the same day. Dan: "It's simply no of products/no of units to figure". `MIN_UNITS=1` in products.html, so everyone with a unit ranks on that figure alone. Finance cases count any `financed` answer starting "Yes", so "Yes - Other lender" counts.

### What's The Price? (price-it.html), the guess the price game (started 19 December 2026)

Called "Price It" in the code and file names; the public name is What's The Price? (Dan, 20 December; it was What's It Worth? for a day).
Dan Sells design (premium.css tokens: ink, ivory, Sentient and Satoshi, square edges). Phone first:
a round fits one screen (tab bar hides while playing). Sounds are Web Audio, muted by the header button.
Uploads: per browser 10 minutes, site wide 30 seconds (pi/lastAny), honeypot, must have played a car,
and Dan's stop switch (pi/config/uploads) on the admin page.

Public game: a forecourt car, 30 seconds to type its retail price, then the answer and what
everyone else guessed. People can put their own car up (any make) for the public to value;
Dan approves each one on `price-it-admin.html` (staff sign in). Files: `price-it.html`,
`price-it.js`, `price-it-stock.js` (car data, the daily car, pick of the week),
`plate-blur.js` (on-phone number plate blur), `price-it-admin.html`.

- **Live since 20 December 2026** (rules deployed, `TEST = false`). Test mode, if ever needed again, is `TEST = true` at the top of `price-it.js`: no Firebase at all, made up
  crowd guesses, three sample owner cars, uploads stay on that phone, the email box saves
  nothing. The page is noindex while it is on. Going live: deploy `database.rules.json`
  (the `pi` section; `scripts/test-price-it-rules.mjs` tests it, 71 checks), set TEST false,
  drop the noindex meta, add the page to the sitemap, and commit
  `.github/workflows/price-it-mail.yml` + `scripts/price-it-mail.js` (held back until then).
- **Cars.** `automation/price-it-archive.py` runs in Part 2 of `daily-refresh.py` and writes
  `automation/price-it-cars.json`: every car in stock, the week's 20 starter cars and pick of
  the week (chosen once each Monday), and sold cars only if they were one of a week's 20. Sold
  cars stay playable at the price they were advertised at.
- **Auto approve** (Dan, 21 Dec 2026; `scripts/price-it-approve.mjs`, first step of the
  price-it-mail Action): each waiting car is checked once. Photos: nsfwjs (indecency), COCO-SSD
  (main photo must show a car, no large person in any photo), MobileNet (other photos car-ish);
  words: known make, no swearing, links or numbers, sensible year/miles/price. Pass: published
  exactly like the approvals page (`auto: true` on the card), `pi/auto/<id>` st live, Dan emailed
  with a Take down link. Fail: stays waiting, `pi/auto/<id>` st held with the reasons (shown on
  the approvals page and in Dan's alert). Never rejects. Off switch `pi/config/autoApprove`
  (approvals page button; missing = on). Max 15 a day. Plates and house numbers are not checked:
  the upload's own plate blur is relied on.
- **Emails** (`scripts/price-it-mail.js`, hourly Action): double opt in confirm link, then one
  Monday "new cars to price" email to confirmed addresses only. Used for nothing else; offers
  only by hand to people who ticked the box. Every email deletes the address on unsubscribe.
- Flow: "Ready for the next one" goes straight into the next unplayed car on the list (no
  intro screen). Dan comments on each answer (DAN lines in price-it.js). Points add up on the
  phone (header badge); "Challenge a mate" shares dan-sells.co.uk/price (price/index.html, a
  redirect that tags Instagram or share traffic; /worth is the same, kept from the first name). Owners share their approved car with a story
  sized picture made on the phone (storyImage) and the car's link copied for the link sticker.
- New cars drip in (Dan, 20 December): Monday's first run starts the week with 3 cars
  (MONDAY_EXTRA) and every day's first run adds 1 (extra_car, taking turns M car / high spec /
  older), so 4 on Monday, 10 by Sunday. No car reused within six weeks, no model twice in a
  week, a fresh pick of the week each week. The game lists this week's and last week's cars,
  newest first (rankStarters). Emails stay weekly (Monday catch up). PRICE_IT_TODAY=YYYY-MM-DD
  fakes the date for testing the archive (restore price-it-cars.json afterwards).
- "Can you beat my score?": the last 5 forecourt cars you priced (3 at least) and your points on
  each ride in the link (dan-sells.co.uk/beat/?c=<base64 JSON {n,c,s}>, beat/index.html forwards
  to price-it.html?beat=). The friend plays the same cars and sees who won car by car (s-beat).
  The share picture is drawn on the phone from price-it-cards/<id>.jpg: same-site copies of the
  last two weeks' cars' photos, made and pruned by price-it-archive.py (Hedin's photo site
  blocks other sites drawing its pictures). beat/beat-og.jpg is the link preview.
- Owners can leave an email (upload form, or the box on the Sent screen) at pi/notify/<pending id> {email, uid, ts}; only Dan reads it. The mail job sends "your car is live" (then sets `live`), and the results email a day later (waits for 3 guesses, up to 3 days), then deletes the record. The results link `?car=<key>&share=results&n=<guesses>` opens the owner's share sheet with the "N people have priced my car" picture (never the price). dan-sells.co.uk/mycar opens the upload screen (Dan's "Test the waters" wording).
- The mail workflow also runs on every push to main, because GitHub fires its schedule hours late.
- The hourly mail job also emails Dan (GMAIL_USER) once per car waiting for approval
  (pi/mail/told), pointing at price-it-admin.html.
- Database calls time out after 8 to 10 seconds (within() in price-it.js) so a busy or full
  database never freezes a round.
- Cars still "in preparation" (only Hedin's 4 bannered photos) are never picked: 5+ photos needed.
- Firebase RTDB rules do not accept `\s` in a regex: use a literal space.

## What's The Price? moved to whatstheprice.co.uk (21 Dec 2026)

**Read this first.** Dan: "I want the website to live on its own domain, not redirect to
dansells" and "I don't want the game to overrun my identity and website". The game's code
(`index.html`, `price-it.js`, `price-it-stock.js` copy, `plate-blur.js`, `price-it-spot/`) now
lives in the **DanBMW/whatstheprice** repo (local `C:/dan-server/whatstheprice`), served by
GitHub Pages at whatstheprice.co.uk (DNS at 123-reg). Edit the game there, not here.

- `price-it.html` here is now only a forwarder: it sends every old link, short link
  (`/price`, `/worth`, `/mycar`, `/beat`) and email link to whatstheprice.co.uk, keeping the
  query and #screen, and passes the player's `pi*` localStorage as `?mv=` so points and streaks
  carry over (the game reads it once, only into empty keys).
- Still here: Firebase rules (`pi/`), the approvals page `price-it-admin.html` (it links cars to
  whatstheprice.co.uk/?car=), `price-it-stock.js` (used by the admin page), the emails
  (`scripts/price-it-mail.js`, SITE = whatstheprice.co.uk), and the data the game reads
  cross-origin: `automation/price-it-cars.json`, `hedin-*.json`, `car-details.json`,
  `price-it-cards/`.
- `worker.js` allows whatstheprice.co.uk for "Find my car"; that needs a manual worker deploy.
- Firebase anonymous sign-in is per site, so a player's uid changed with the move (their
  plays and points came across; "My cars" for owners who uploaded before 21 Dec may not).
- Keep links from dan-sells.co.uk to the game subtle (the home strip and one menu link only).

## What's The Price: engagement extras (21 Dec 2026)

- Reveal: "closer than N% of people" headline (only from 10 other guesses; under 20% shows a gentle nudge instead), crowd-bias line ("8 in 10 guessed too low"), titles by points (TITLES in price-it.js; level-up toast once per title, piTitle), a "Your day so far" card with a Wordle-style share (piDay, rank on today's car), streak line and next-car countdown (UK midnight) on home.
- Spot the difference (8 puzzles: M3, white X5, blue X5, M4, red iX2, blue X1, 4 GC, 2 GC): optional bonus round, screen s-spot, photos in price-it-spot/<stock id>-a.jpg / -b.jpg (1280x720), the 5 changes listed in SPOTS in price-it.js as [x, y, r] fractions. Offered on the reveal after 6 cars a day (Dan: "after 6 cars") (Skip hides it for the day), and from a home link. Done/skipped puzzles are kept in piSpot on the phone. To add one: make a b photo with 5 edits, add its entry to SPOTS.
### Which costs more?, Higher or Lower, reactions (21 Dec 2026)
- **Which costs more?** (#more, moreScreen): two forecourt cars, tap the dearer one, 3 strikes, score + 🔥 streak, share text with a ✅❌ grid, 40 pts per right answer. Pairs get closer in price as the score rises (moreGap). Never uses a car still on the player's Cars to price list, today's car, the pick of the week or today's Higher or Lower car. Best in localStorage piMore.
- **Streak time**: after every 5th car priced today (myDay().cars.length % 5), prepareNext turns the next button into "🔥 It's streak time" with a Skip link (piMoreAt marks it seen). Back to the cars returns to the normal queue.
- **Higher or Lower** (#hilo, hiloScreen): one forecourt car a day (hash 'hilo|date|key', same for everyone, not on the starters list), 6 guesses, ⬆️⬇️ hints, within 5% wins, within 15% shows as close, the price range narrows on screen. Points (7 − guesses) × 100. Wordle-style 🟩🟨⬛ share. State piHilo, stats piHiloStats. When nothing is left to price, the next button offers Higher or Lower, then Which costs more?
- **Reactions** on public cars: pi/r/<c-key>/<uid> = b|p|d|w|m (Bargain, Bit punchy, Would daily it, Dream car, Mods are worth it; m only on modded cars). Rules: only someone who guessed that car, own uid, c- cars only, readable per car by signed-in users. Shown on the crowd reveal and to the owner under My cars; the owner's results email lists them (price-it-mail.js reactLine).

