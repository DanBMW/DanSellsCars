# P12 – Backup Checklist

**Purpose:** Pre-build-week backup of all data and configuration that cannot be regenerated from the repository. Grok to complete before 7 December 2026.  
**Branch:** `claude/prework-p7-to-p14`  
**Date:** 2026-12-02

---

## Why backups matter for this migration

One World build week (7–11 Dec) will touch:
- DNS settings (risk: misconfiguration locks out the site)
- Cloudflare Pages deployment (new platform serving live traffic)
- Supabase schema changes (irreversible without a backup)
- GitHub repository structure (new branches, possibly new files touching protected paths)

A good backup means: if everything breaks, we can be back to today's state within 1 hour.

---

## Checklist

Complete each item before Monday 7 December. Tick off as done.

---

### A. Repository backup

| # | Item | How | Done |
|---|---|---|---|
| A1 | Clone a full copy of the main branch | `git clone https://github.com/DanBMW/DanSellsCars.git DanSellsCars-backup-$(date +%Y%m%d)` | ☐ |
| A2 | Confirm the clone has all history | `cd DanSellsCars-backup-... && git log --oneline -5` | ☐ |
| A3 | Note the current HEAD SHA on main | `git rev-parse origin/main` → record it here: `___________` | ☐ |
| A4 | Archive (zip) the clone to external storage | Compress and copy to a drive or cloud storage outside GitHub | ☐ |

**Why:** GitHub repositories are generally safe, but the CNAME, sitemap.xml, and all car page HTML are only in the repo. A local clone is the fastest rollback path.

---

### B. Supabase database backup

| # | Item | How | Done |
|---|---|---|---|
| B1 | Export full database dump | Supabase Dashboard → Settings → Database → Backups → Download | ☐ |
| B2 | Note the backup timestamp | Record here: `___________` | ☐ |
| B3 | Store the dump file securely | Do NOT commit to any git repo. Store in encrypted storage. | ☐ |
| B4 | Verify dump is not empty | `wc -l <dump>.sql` should show > 1000 lines | ☐ |

**Supabase project:** `dexqyqrbelmdjdhxaboq`  
**Dashboard:** https://supabase.com/dashboard/project/dexqyqrbelmdjdhxaboq/settings/database

**Note:** Supabase free tier includes daily backups for 1 day. Pro tier keeps 7 days. Depending on the plan, the dashboard download is the only reliable backup path.

**What's in the database (from data dictionary):**
- `customers` table: 50+ columns, real customer personal data (GDPR-sensitive — handle the dump securely)
- `swipes`, `purchases`, `alert_requests`: customer interaction history
- `followup_vault`/`followups`: AES-GCM encrypted messages (the encryption keys are in the edge function environment — the dump alone is not enough to read these)
- `stock_emails`, `customer_claims`: live deal pipeline data

---

### C. Supabase storage backup

| # | Item | How | Done |
|---|---|---|---|
| C1 | Export `px` storage bucket | Supabase Dashboard → Storage → px bucket → Download all files | ☐ |
| C2 | Record file count | Note here: `___________` files | ☐ |
| C3 | Store securely | These are customer PX (part-exchange) photos — GDPR-sensitive | ☐ |

**Note:** The `px` bucket is private (no public access). Files are customer-submitted car photos. They cannot be regenerated.

---

### D. Cloudflare Worker configuration backup

| # | Item | How | Done |
|---|---|---|---|
| D1 | Note the vehicleproxy Worker environment variables | Cloudflare Dashboard → Workers → vehicleproxy → Settings → Variables → record names and whether each is a secret | ☐ |
| D2 | DO NOT export secret values to any file | Secret values (DVLA_API_KEY, APIFY_TOKEN, MOT_* keys, GITHUB_TOKEN) must stay in Cloudflare only | ☐ |
| D3 | Save the wrangler.vehicleproxy.toml | Already in the repo — confirm it matches what's deployed: `npx wrangler deploy --dry-run -c wrangler.vehicleproxy.toml` | ☐ |

---

### E. DNS backup

| # | Item | How | Done |
|---|---|---|---|
| E1 | Screenshot / export all DNS records from GoDaddy | GoDaddy → Domain `dan-sells.co.uk` → Manage → DNS → screenshot every record | ☐ |
| E2 | Save the screenshot to secure storage | | ☐ |
| E3 | Record nameservers | Current GoDaddy nameservers: `___________` | ☐ |

This is also the §2 snapshot in `prework/dns-snapshot.md` — both documents need the same information.

---

### F. GitHub Actions secrets backup

| # | Item | How | Done |
|---|---|---|---|
| F1 | List the secrets in the repository | GitHub → repo → Settings → Secrets and variables → Actions | ☐ |
| F2 | Record secret NAMES (not values) | Note names here: `___________` | ☐ |
| F3 | Confirm the secret values are stored securely elsewhere | Secrets in GitHub cannot be exported — the owner must have them stored somewhere | ☐ |

**Known GitHub Actions workflows and their secret needs:**
- `daily-lookup.yml` — rebuilds `lookup/stock.json`, does not use secrets
- `board-check.yml`, `chrome-check.yml` — check status
- `new-car-quotes.yml` — may use API keys
- `lockup-emails.yml` — may use email sending credentials

---

### G. Data files snapshot (committed in repo — verify they're current)

These files live in the repo and are updated by automation. Verify they were committed recently before build week starts:

| File | Acceptable age | How to check |
|---|---|---|
| `lookup/stock.json` | < 24 hours | `git log -1 --format="%ar" -- lookup/stock.json` |
| `automation/car-details.json` | < 7 days | `git log -1 --format="%ar" -- automation/car-details.json` |
| `automation/car-descriptions.json` | < 30 days | `git log -1 --format="%ar" -- automation/car-descriptions.json` |
| `automation/stock-arrivals.json` | < 24 hours | `git log -1 --format="%ar" -- automation/stock-arrivals.json` |
| `automation/sold-archive.json` | < 7 days | `git log -1 --format="%ar" -- automation/sold-archive.json` |

---

## Roll-back playbook (if something goes catastrophically wrong)

| Scenario | Action | Time |
|---|---|---|
| DNS misconfigured — site unreachable | Revert GoDaddy nameservers to saved values (§E3) | ~10 min |
| Cloudflare Pages serving wrong content | Roll back Pages deployment in Cloudflare dashboard | ~2 min |
| Supabase data corruption | Restore from backup dump (§B1) via Supabase SQL Editor import | ~30 min |
| Repository history corrupted | Restore from local clone (§A1) — push to new branch, open PR | ~15 min |
| GitHub Actions secrets lost | Restore from secure storage (§F3) | ~10 min |

---

## Sensitive data reminder

The following backup artefacts contain personal data subject to GDPR:
- Supabase database dump (§B) — customer names, emails, phone numbers, deal history
- Supabase storage dump (§C) — customer car photos with VIN associations

**Do not** commit these to any git repository. Store on encrypted local storage or a trusted private cloud with access control. Delete after the migration is confirmed stable (suggest: 30 days).
