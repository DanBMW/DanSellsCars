# Tracker and leads: what the backend needs before go live

The preview writes nothing. Live, the finder reuses SwipeToDrive's plumbing in the same Supabase project
(dexqyqrbelmdjdhxaboq). Exact code: `go-live/03-backend-finder-leads-and-alerts.patch` (tested on a scratch copy:
`node swipe-drive/tests/funnel.test.mjs` 18/18, `deno test --no-check swipe-drive/tests/funnel_lead.test.ts` 16/16).

## How a finder lead travels (live)
1. Enquiry form, or Track this search with a mobile and the box ticked.
2. `finder.js sendLead` posts at the same time, like SwipeToDrive's guestLead:
   * Formspree (`https://formspree.io/f/xqewleog`, same form as SwipeToDrive): Dan gets an email with the car, match %,
     requirements, message and consent wording.
   * funnel-lead `{ source: 'dan-sells-finder', name, phone, alert_consent, answers, likes, finder }`. This creates or
     updates Dan's customer record: New enquiries on the team screen (`desk.enquiry`), consent stamped
     (`comms_consent_at`, `comms_consent_text`), the profile columns the daily match job reads, the asked about car as a
     liked swipe, and for a tracked search an `alert_requests` row.
3. Every morning (pg_cron `swipe-drive-match-alerts`, 10:15 UTC) match-alerts:
   * scores every customer profile on new arrivals (unchanged), pushes Dan and adds the car to his digest email;
   * checks every active `alert_requests` row. Rows with `criteria.finder` are scored by `finder/finder-score.js`,
     exactly as the customer saw them, and only cars at or above their chosen match % (70, 80 or 90) count.
     Dan gets a push "New match for <name>: <label>" and messages the customer on WhatsApp (they gave consent).
   * `notifications_sent` stops repeats, as today.

## Changes needed (all in the patch)
1. `functions/_shared/funnel.js`: accept source `dan-sells-finder` as a guest, store the finder's exact consent wording
   (alert or enquiry), carry models, specs, must specs, must fuels and year into the profile columns that already exist
   (`models`, `models_must`, `specs`, `specs_must`, `fuel_must`, `year_from`), and turn `finder` into an alert request.
2. `functions/_shared/funnel-lead.ts`: route the finder source to the guest path and insert the `alert_requests` row.
3. `functions/match-alerts/index.ts`: load `/finder/finder-score.js` and score `criteria.finder` rows with it.
4. Deploy: `supabase functions deploy funnel-lead` and `supabase functions deploy match-alerts` (Dan approves first).
   No SQL is needed: `alert_requests`, `fuel_must`, `year_from` already exist (update-2026-11-03-alerts.sql,
   update-2026-11-04-fuel-want-must.sql).
5. Then set `FINDER_SOURCE_READY: true` and `PREVIEW: false` in `finder/config.js` (`go-live/02-finder-live-switch.patch`).
   If the finder goes live before the backend patch, leave FINDER_SOURCE_READY false: leads then use the existing
   `swipetodrive-guest` path and still reach Dan, but the record stores SwipeToDrive's guest consent wording, which is
   not what the customer ticked. Do not go live that way without Dan agreeing.

## Customer facing alerts
Guests have no account, so there is no customer push. Alerts go to Dan, who WhatsApps the customer (the same as
SwipeToDrive's "notify me" for guests). A customer email alert would need CUSTOMER_EMAIL_ENABLED, an email field on the
tracker and the signed unsubscribe link, which is a separate decision for Dan.
On the device, the tracker also works without the backend: return visits mark new matches against the cars already seen.

## Deep links
* Alert links: `https://dan-sells.co.uk/finder/?car=<REG>` opens the car; `?s=<base64 search>` restores a search.
* Old SwipeToDrive emails (`/swipe-drive/?reg=`) redirect to `/finder/?car=` under the archive plan.
