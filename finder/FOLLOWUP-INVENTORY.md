# SwipeToDrive follow up system: inventory, finder hooks, path dependencies

Checked on 1 Dec 2026 from origin/main (4626af2c) by reading the code, plus read only checks against live services:
an HTTP OPTIONS (CORS preflight, no body, writes nothing) to each Supabase function, and GET of public files on
dan-sells.co.uk. No test lead, profile, alert or email was written anywhere.

Live function status from that preflight: deployed = funnel-lead, guest-deck, guest-link, notify-buy-request,
purchase-progress, referral-lead, send-latest-stock (200), match-alerts (401: deployed, needs the cron JWT),
unsubscribe (400 on a bare preflight: deployed). NOT deployed: stock-reply (404).
Whether pg_cron, CUSTOMER_EMAIL_ENABLED and the Resend secrets are set cannot be seen without database access.

Firebase: SwipeToDrive's follow up system uses no Firebase path (`rg -i firebase swipe-drive` finds nothing outside
tests). The Firebase mail queue (lockupPrivate/notify, lockup-emails.yml) is the team app's and is untouched.
No GitHub Actions workflow sends SwipeToDrive follow ups; two workflows feed it data (row 1).

| # | Part | Files and services | Trigger | Finder hook (preview status) | Depends on /swipe-drive/ |
|---|------|--------------------|---------|------------------------------|---------------------------|
| 1 | Stock feed for matching | `.github/workflows/daily-lookup.yml` (cron 08:15 UTC backstop) runs `scripts/build-lookup.mjs` writing `lookup/std-stock.json`; `new-car-quotes.yml` (09:47 UTC) writes `lookup/new-stock-quotes.json` | Daily | Finder reads the same files. WORKS in preview (tunnel serves the worktree copy; config can point at the live site, which allows cross origin) | No |
| 2 | Guest lead capture | `swipe-drive/app.js` askContact and guestLead: Formspree `xqewleog` plus Supabase `funnel-lead` (source `swipetodrive-guest`) creating Dan's `customers` row, `swipes`, `customer_claims` | Guest likes, test drive, WhatsApp, buy, notify | Finder `sendLead` builds the same two payloads (enquiry, tracked search). Preview: built and shown under "Preview: what would be sent", never posted. Needs patch 03 for the finder source and wording | Claim link returned is `/swipe-drive/?claim=...#signin` (kept by the redirect) |
| 3 | Find my BMW funnel record | `find-my-bmw.html`, `fmb.js` STD_URL to `funnel-lead` (toCustomer: profile, alerts, consent CONSENT) | Completed funnel enquiry with the SwipeToDrive box ticked | Not changed. Finder could later be offered instead of "join SwipeToDrive" | "Yes, open my profile" goes to the claim URL `/swipe-drive/?claim=` (kept) |
| 4 | Referrals | `refer.html` to `referral-lead`, `referrals` table, staff `rpc referral_set_paid/status` | Referral form | Not changed | Staff tick paid in `/swipe-drive/#team` (kept) |
| 5 | Stock alerts page | `alerts.html`, `alerts.js`, `swipe-drive/alert-save.js` (CONSENT), localStorage then `customers.desk.alerts` after sign in | Public form | Finder tracker is the new front door for this. alerts.html left as is | Sends people to `/swipe-drive/?alert=1#signin` (kept: `alert` param) |
| 6 | Notify me requests | `alert_requests` table (app.js alertRequest), read by match-alerts | Saved in app when nothing fits | Finder tracked searches become `alert_requests` rows with `criteria.finder` (patch 03). Preview: local only | No |
| 7 | Daily match alerts and reminders | `functions/match-alerts` via pg_cron `swipe-drive-match-alerts` 10:15 UTC: scores customers with `/swipe-drive/match-core.js`, web push (`push_subscriptions`, VAPID), staff digest by Resend, customer email behind CUSTOMER_EMAIL_ENABLED, 33 month "time to change" reminders, health email to Dan, `notifications_sent` dedupe | Daily cron | Finder records join this automatically (they are normal `customers` rows). Patch 03 adds finder scoring for tracked searches. Preview: nothing written | Loads `https://dan-sells.co.uk/swipe-drive/match-core.js` (file must stay). Push URLs `/swipe-drive/#team` and `/swipe-drive/?reg=` (kept, or redirected to `/finder/?car=` for signed out visitors) |
| 8 | Send latest stock (staff) | `functions/send-latest-stock`, `_shared/stock-email.js` (View this car `APP_CAR = /swipe-drive/?reg=`), signed guest link `guest.html#t=`, unsubscribe link | Staff button | Not changed | `/swipe-drive/?reg=` (redirects to the finder car for signed out customers), `/swipe-drive/guest.html#t=` (untouched) |
| 9 | Stock reply buttons | `functions/stock-reply` (NOT deployed today) | Buttons in latest stock email | Not changed | Links staff to `/swipe-drive/#team` (kept) |
| 10 | Guest swipe deck | `guest.html`, `guest.js`, `functions/guest-deck`, `functions/guest-link` | Email or WhatsApp swipe link | Not changed | `/swipe-drive/guest.html#t=` (untouched, not redirected) |
| 11 | Buy requests | `buy_requests`, `functions/notify-buy-request` (Resend email to Dan) | Customer taps Buy this car | Finder equivalent is the enquiry (Formspree plus record) | Email links `/swipe-drive/#buys` (kept) |
| 12 | Purchase progress | `purchase-thankyou.html`, `functions/purchase-progress`, `customers.desk.purchase_progress` | Dan ticks progress in the app | Not changed | Staff side in `/swipe-drive/` (kept) |
| 13 | Unsubscribe and consent | `functions/unsubscribe` (signed tokens, `_shared/unsub.js`), `comms_consent_at/text`, CONSENT texts in `_shared/funnel.js`, `alert-save.js`, app.js CONSENT_GUEST ("reply STOP on WhatsApp, or in SwipeToDrive under Me") | Email footer, STOP replies | Finder records its own wording (enquiry and tracker), recorded word for word once patch 03 is in | Unsubscribe pages link back to `/swipe-drive/#me` and `#matches` (kept). The "in SwipeToDrive under Me" route still works for signed in customers |
| 14 | Follow up tracker (CRM) | `swipe-drive/crm/followups-core.js`, `followups-ui.js`, tables `followups`, `followup_vault` (end to end encrypted with Dan's passphrase); also loaded by `links.html` with `swipe-drive/config.js` | Dan opens the due list; messages composed by mailto and WhatsApp links | Not changed. Finder leads appear as customers Dan can start follow ups for | `/swipe-drive/#followups`, `links.html` loads `swipe-drive/config.js` and `crm/*.js` (files stay) |
| 15 | Team hub and New enquiries | `swipe-drive/crm/hub.js`, `#team`, `desk.html` redirects to `swipe-drive/#team` | Staff | Finder leads land in New enquiries via `desk.enquiry` (source `dan-sells-finder`) | `#team` (kept) |
| 16 | Push and offline | `swipe-drive/sw.js` scope `/swipe-drive/`, notificationclick opens `./#matches` | Push from match-alerts | Finder has no service worker and no push in this version | Scope and handler unchanged; cache bumped to `sd-v84` so installed apps get the redirect aware shell |
| 17 | WhatsApp and booking | DAN_WA 447827138197 everywhere; `rpc customer_whatsapp` for staff; SwipeToDrive public booking is by WhatsApp (TEST_DRIVE_BOOKING_URL is empty); staff email templates outside /finder/ have their own booking links | Clicks | Finder: WhatsApp first, Book a call opens WhatsApp with "Hi Dan, could you give me a call about ...? Best time: ", enquiry third. No booking page link | No |

## How the archive plan keeps all of it working
* Nothing is deleted or moved. `/swipe-drive/` stays a working app for staff and signed in customers; only signed out
  visitors to the bare app URL are sent to `/finder/` (`go-live/01-archive-swipe-drive-redirect.patch`).
* Kept without redirect: `#team #buys #followups #quote #me #matches #signin #chat`, auth callbacks (`#access_token`,
  `error_description`, `code`, `token_hash`), `?claim=`, `?alert=`, `?t=`, `guest.html`, `privacy.html`, `terms.html`,
  `chat/`, and anyone with a Supabase session (`sb-dexqyqrbelmdjdhxaboq-auth-token`).
* `?reg=` from emails and pushes goes to `/finder/?car=<REG>` for signed out visitors, so "View this car" still opens the car.
* All shared files stay at their paths: `swipe-drive/match-core.js` (match-alerts, send-latest-stock, guest-deck,
  alerts.html, the finder), `swipe-drive/config.js` and `crm/*.js` (links.html), `alert-save.js` (alerts.html).
* Tested locally on a scratch copy with headless Chrome: `/swipe-drive/` to `/finder/`; `?reg=av72yek` to
  `/finder/?car=AV72YEK`; `#team`, `#matches`, `?claim=...#signin`, `?alert=1#signin`, `guest.html#t=` and a signed in
  session all stay; `/car-tinder/` to `/finder/`.
