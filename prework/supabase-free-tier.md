# P11 — Supabase Free-Tier Keep-Alive

**Generated:** 2 December 2026 · **Source:** DanBMW/DanSellsCars `main` (swipe-drive/backend/supabase/schema.sql, Edge Functions) · **Author:** Claude pre-work

---

## 1. What's on the Supabase free tier

The project uses Supabase (PostgreSQL + Edge Functions) for the SwipeToDrive backend.

### Database tables (from `schema.sql`)

| Table | Purpose |
|---|---|
| `profiles` | User accounts (Dan, staff, customers) — linked to Supabase Auth |
| `staff_invites` | Pending staff invitations |
| `customers` | Lead data: budget, specs, preferences, PX valuations |
| `customer_claims` | Email-based claim tokens for customers |
| `swipes` | Per-customer car like/dislike history |
| `push_subscriptions` | Web push notification endpoints |
| `purchases` | "I bought a car" records with PCP/HP renewal reminders |

### Edge Functions deployed

| Function | Purpose |
|---|---|
| `funnel-lead` | Saves a new Finder lead to `customers` |
| `guest-deck` | Serves a guest deck to an invited customer |
| `guest-link` | Generates a guest link |
| `match-alerts` | Sends push/email notifications for new stock matches |
| `notify-buy-request` | Notifies Dan of a buy request |
| `purchase-progress` | Updates purchase journey |
| `referral-lead` | Saves a referral lead |
| `send-latest-stock` | Emails a customer their latest matched stock |
| `stock-reply` | Handles reply emails |
| `unsubscribe` | Handles unsubscribe links |

### Existing activity sources

The following activity occurs on the Supabase project today:

| Source | Type | Frequency |
|---|---|---|
| Finder form submissions | Write to `customers` table via `funnel-lead` Edge Function | On each enquiry |
| Guest deck requests | Read via `guest-deck` Edge Function | On each customer visit |
| Match alerts | Triggered by stock changes (via GitHub Actions?) | Daily when stock refreshes |
| `pg_cron` | Unknown — not visible without dashboard access | Unknown |
| Staff board (swipe-drive) | Reads/writes customers, swipes | During working hours |

**Usage figures (UNKNOWN):** Dashboard access is required to see active connections, storage usage, Edge Function invocations, and DB row count. Grok Bot or Dan must check the Supabase dashboard before the One World launch.

---

## 2. Supabase free tier pause policy

**Reference:** https://supabase.com/docs/guides/platform/project-status

> "Free tier projects are paused after **7 days of inactivity** (no API calls, no Edge Function invocations). A paused project does not serve requests until manually resumed in the Supabase dashboard."

**What counts as activity:** Any authenticated or anonymous API call to the project URL (`https://{project-ref}.supabase.co`), including REST API, GraphQL, Edge Functions, or the Realtime service.

**Risk assessment:**  
- During normal operation (Finder enquiries, staff board use, match alerts): project is very unlikely to pause — activity is daily.
- **Risk period:** If Dan takes a holiday, Finder traffic drops to zero, and no automated jobs run, 7 days could pass with no activity. This is a real risk on a low-traffic personal site.

---

## 3. Proposed keep-alive: GitHub Actions read-only ping

Add a scheduled GitHub Action that makes a lightweight read-only call to the Supabase REST API every 5 days. A 5-day interval is well within the 7-day pause window.

### Why read-only?

The brief prohibits writing to Supabase from Claude. The keep-alive call will be read-only (a `SELECT 1` equivalent via the Supabase REST API, which requires only the anon key — no service role key).

### Proposed workflow: `.github/workflows/supabase-keepalive.yml`

**Note:** This file is in `.github/workflows/` which is in the do-not-touch list for this pre-work phase. Grok Bot adds this file during One World.

```yaml
name: Supabase keep-alive

on:
  schedule:
    # Every 5 days at 07:30 UTC (Mon, Sat — avoids weekends of inactivity)
    - cron: '30 7 */5 * *'
  workflow_dispatch:   # Allow manual trigger

jobs:
  ping:
    runs-on: ubuntu-latest
    steps:
      - name: Ping Supabase (read-only)
        run: |
          curl -f -s -o /dev/null \
            -H "apikey: ${{ secrets.SUPABASE_ANON_KEY }}" \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_ANON_KEY }}" \
            "${{ secrets.SUPABASE_URL }}/rest/v1/profiles?select=id&limit=1"
          echo "Supabase ping: OK"
```

**GitHub Secrets required:**

| Secret name | Value | Who sets it |
|---|---|---|
| `SUPABASE_ANON_KEY` | The project's `anon` public key (safe to store in GitHub secrets — it is a public key restricted by Row Level Security) | Dan adds in GitHub repo Settings → Secrets |
| `SUPABASE_URL` | `https://{project-ref}.supabase.co` | Dan adds |

**Dan finds these in:** Supabase Dashboard → Project Settings → API → `anon public` key and `URL`.

The `anon` key is a JWT that is already exposed in the client-side SwipeToDrive JavaScript — storing it as a GitHub secret is appropriate and does not widen access beyond what is already public.

### Why not use the service role key?

The service role key bypasses Row Level Security and can read all data. The keep-alive does not need it. Never store the service role key in GitHub (it would be in every git clone).

### Alternative: simple `fetch` in an existing workflow

If adding a new workflow file is not desired, the same curl call can be added as an extra step to an existing daily workflow (e.g. `daily-lookup.yml`). This is simpler but tightly couples unrelated jobs. Recommendation: a dedicated `supabase-keepalive.yml` is cleaner.

---

## 4. Upgrade path (if the project grows)

If Supabase usage approaches free tier limits:

| Limit | Free tier | Pro ($25/month) |
|---|---|---|
| DB storage | 500 MB | 8 GB |
| DB rows | No hard limit | No hard limit |
| Edge Function invocations | 500K/month | 2M/month |
| Bandwidth | 5 GB/month | 250 GB/month |

The site's £0 running cost target is met by the free tier. Pro tier is £25/month — outside budget unless Dan explicitly approves.

**Usage to watch for (check monthly in dashboard):**
- DB storage approaching 400 MB → consider archiving old swipes/leads
- Edge Function invocations approaching 400K/month → consider batching match-alerts

---

## 5. Open questions for Dan

1. **Current usage figures:** How much DB storage and how many Edge Function invocations per month? (Needs dashboard access — cannot be checked without credentials.)

2. **pg_cron jobs:** Are any `pg_cron` jobs configured in the Supabase database (e.g. a nightly cleanup)? If so, they already provide natural activity and the keep-alive workflow may be redundant.

3. **Project ref:** What is the Supabase project reference ID (the subdomain, e.g. `abcdefghijkl.supabase.co`)? Needed for the SUPABASE_URL secret.

---

*Sources: `swipe-drive/backend/supabase/schema.sql`, Supabase docs (pausing policy, REST API). No Supabase calls were made in producing this document.*
