# P11 – Supabase Free-Tier Keep-Alive

**Purpose:** Document the Supabase free-tier pause behaviour, the existing keep-alive mechanism, and what Grok needs to verify/maintain during and after One World build week.  
**Branch:** `claude/prework-p7-to-p14`  
**Date:** 2026-12-02

---

## 1. The problem: Supabase free-tier pauses after 7 days of inactivity

Supabase free-tier projects pause automatically after **7 days with no database activity**. When paused:
- All database connections return an error
- Edge functions return 503
- The site's Swipe Drive, PX lookup, and customer-facing features break silently
- Unpausing takes ~30 seconds after the first connection attempt, so the first user request will fail

This is a live production risk. The keep-alive job below prevents it.

**Project URL:** `https://dexqyqrbelmdjdhxaboq.supabase.co`

---

## 2. Existing keep-alive mechanism

A `pg_cron` job is scheduled to call the `match-alerts` edge function daily at **10:15 UTC**. This generates database activity every day, keeping the project active.

**From `swipe-drive/backend/supabase/schema.sql`:**

```sql
-- select cron.schedule('swipe-drive-match-alerts', '15 10 * * *', $$ select net.http_post(
--   url := 'https://dexqyqrbelmdjdhxaboq.supabase.co/functions/v1/match-alerts',
--   headers := jsonb_build_object('Authorization', 'Bearer ' || 'CRON_SECRET_HERE')) $$);
```

The comment shows this was intended to be run as a setup command (the `--` prefix means it was not committed as live SQL — it must be executed manually in the Supabase SQL editor or confirmed it was run separately).

**What this does:** Every day at 10:15 UTC, `pg_cron` makes an HTTP POST to the `match-alerts` edge function. That function queries the database (looking for stock match alerts), which counts as activity and resets the 7-day inactivity timer.

---

## 3. Verification checklist for Grok

Before build week starts, verify the keep-alive is actually running:

### 3.1 Confirm pg_cron job exists

In the Supabase SQL Editor (project: `dexqyqrbelmdjdhxaboq`), run:

```sql
select jobid, jobname, schedule, command, active, database
from cron.job
where jobname = 'swipe-drive-match-alerts';
```

Expected output: 1 row with `active = true` and `schedule = '15 10 * * *'`.

If 0 rows returned: the job was never created. See §4 to create it.

### 3.2 Confirm it has run recently

```sql
select runid, job_pid, database, username, command, status, return_message, start_time, end_time
from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'swipe-drive-match-alerts')
order by start_time desc
limit 5;
```

Expected: at least one row in the last 7 days with `status = 'succeeded'`.

If `status = 'failed'`: check the `return_message` — the CRON_SECRET_HERE placeholder may still be in the command (the secret was never substituted).

### 3.3 Confirm project is not currently paused

Log into the Supabase dashboard: https://supabase.com/dashboard/project/dexqyqrbelmdjdhxaboq

If the project shows "Paused", click "Restore project" and wait ~30 seconds before proceeding.

---

## 4. If the keep-alive job does not exist — create it

The SQL comment in the schema uses a placeholder `CRON_SECRET_HERE`. This needs to be replaced with the actual `anon` key or a service role key. **Do NOT put the actual key in any file** — set it via the Supabase SQL Editor directly.

### 4.1 Get the required key

From Supabase Dashboard → Project Settings → API:
- **anon key** (public, safe to use in this context) OR
- A dedicated service role key if the edge function requires auth

The `match-alerts` function's Authorization header should use the **anon key** (the function runs server-side and applies its own service-role check internally).

### 4.2 Create the job in Supabase SQL Editor

Replace `YOUR_ANON_KEY_HERE` with the actual key (paste it in the SQL editor — do not save it to any file):

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'swipe-drive-match-alerts',
  '15 10 * * *',
  format(
    $$ select net.http_post(
      url := 'https://dexqyqrbelmdjdhxaboq.supabase.co/functions/v1/match-alerts',
      headers := jsonb_build_object('Authorization', 'Bearer ' || %L)
    ) $$,
    'YOUR_ANON_KEY_HERE'
  )
);
```

After running, verify with the query in §3.1.

### 4.3 Test immediately

```sql
select net.http_post(
  url := 'https://dexqyqrbelmdjdhxaboq.supabase.co/functions/v1/match-alerts',
  headers := jsonb_build_object('Authorization', 'Bearer YOUR_ANON_KEY_HERE')
);
```

Then check the response:
```sql
select * from net._http_response order by id desc limit 1;
```

Expected: `status_code = 200` or `204`.

---

## 5. During One World build week

Build week is 7–11 December 2026. The keep-alive job will fire at 10:15 UTC each day, so the project will not pause during the week.

**Risk:** If the build week involves database migrations or the Supabase project is manually paused for maintenance, re-activate the cron job before leaving it unattended.

**Risk:** If build week causes zero database activity (edge functions disabled during migration), set a manual reminder to do any trivial DB query before the 7-day window expires.

---

## 6. After One World migration

The One World platform will likely increase database activity (more users, Cloudflare Workers calling Supabase). The keep-alive may become redundant, but do NOT remove it — it is harmless and provides a safety net.

If the project is upgraded to a paid Supabase plan, the pause behaviour goes away and the keep-alive is no longer needed (but still harmless).

---

## 7. What breaks when Supabase pauses

| Feature | Impact |
|---|---|
| Swipe Drive app | Completely broken (all DB calls fail) |
| PX (part-exchange) photo upload | Broken (`px` storage bucket inaccessible) |
| Customer alert matching | Broken (`match-alerts` edge function fails) |
| Staff enquiry pipeline | Broken (can't write `swipes`, `purchases`, `customers` tables) |
| `funnel-lead` edge function | Broken |
| Front-end enquiry form (index.html) | Form submits to Supabase — will fail silently if no DB |

The public stock list (`stock.html`, `stock.json`) is served from GitHub Pages/Cloudflare Pages — it does **not** depend on Supabase. It will continue working even if Supabase pauses.

---

## 8. Monitoring

Supabase free tier does not include uptime monitoring. Options for the future:
- **Free:** Set up an UptimeRobot ping to `https://dexqyqrbelmdjdhxaboq.supabase.co/rest/v1/` (returns 401 when up, which is fine — 401 ≠ paused)
- **Built-in:** The daily `match-alerts` cron job is both keep-alive and de facto monitoring — if it starts failing, the Supabase project logs will show it
- **Cloudflare:** After migration, a Cloudflare Worker can hit the Supabase health endpoint on a schedule

---

*Schema analysed from `git show origin/main:swipe-drive/backend/supabase/schema.sql`. Actual cron job status must be verified by Grok in the Supabase SQL Editor — it cannot be queried from this cloud session.*
