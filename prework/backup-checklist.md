# P12 — Backup Checklist

**Generated:** 2 December 2026 · **Author:** Claude pre-work

Run this before the One World launch (7 December 2026). Tick each item. The goal is to be able to restore the full site and backend within 2 hours if the launch goes wrong.

---

## Backup 1 — Git repo tag

**What:** A permanent tag pointing to the last working commit on `main` before One World rewrites begin.

**Who:** Dan or Grok Bot

**Steps:**
1. On the `main` branch, confirm the site is working: open `https://dan-sells.co.uk/` in a browser
2. Run:
   ```bash
   git tag pre-one-world-$(date +%Y%m%d) main
   git push origin pre-one-world-$(date +%Y%m%d)
   ```
   Example tag name: `pre-one-world-20261207`
3. Verify the tag is visible on GitHub: `https://github.com/DanBMW/DanSellsCars/tags`

**Restore:**
```bash
git checkout pre-one-world-20261207
# Or to roll back main:
git checkout main
git reset --hard pre-one-world-20261207
git push --force-with-lease origin main
```

**Note:** The repo currently deploys to GitHub Pages from `main`. After One World, Cloudflare Workers Builds deploys from `main`. Rolling `main` back to the pre-tag restores the GitHub Pages site within minutes (GitHub Pages re-deploys on every push).

---

## Backup 2 — Git bundle (offline copy)

**What:** A self-contained `.bundle` file containing the full repository history. Can be used to restore the repo even if GitHub is unavailable.

**Who:** Dan

**Steps:**
1. On Dan's machine:
   ```bash
   git bundle create ~/Backups/dan-sells-cars-$(date +%Y%m%d).bundle --all
   ```
2. Store the `.bundle` file in at least two locations (e.g. iCloud Drive + an external drive)
3. Verify the bundle:
   ```bash
   git bundle verify ~/Backups/dan-sells-cars-20261207.bundle
   ```

**Restore:**
```bash
git clone ~/Backups/dan-sells-cars-20261207.bundle dan-sells-cars-restore
cd dan-sells-cars-restore
git remote set-url origin https://github.com/DanBMW/DanSellsCars.git
git push --mirror origin   # WARNING: overwrites GitHub — use only in emergency
```

---

## Backup 3 — Supabase schema dump

**What:** A SQL dump of the Supabase database schema (not data — Dan decides if customer data should be backed up separately and complies with GDPR export rules).

**Who:** Dan (needs Supabase dashboard or CLI access)

**Steps (Supabase dashboard):**
1. Log in to `supabase.com` → open the project
2. Go to **Database** → **Backups** → **Download** (Supabase automatically keeps daily backups for 7 days on free tier)
3. Or export the schema only:
   - **SQL Editor** → paste: `\d+` or use the **Schema Visualiser**
   - Or use Supabase CLI: `supabase db dump --schema-only -f schema-backup.sql`
4. Store `schema-backup.sql` in iCloud Drive

**Verify:** Open `schema-backup.sql` and confirm it contains `CREATE TABLE profiles`, `CREATE TABLE customers`, etc.

**Restore:**
```bash
# In Supabase SQL editor or via CLI:
supabase db push schema-backup.sql
# Or restore from Supabase's own automatic backup (dashboard → Database → Backups → Restore)
```

**Note:** Supabase free tier keeps **7 days of automatic daily backups** (point-in-time recovery is Pro only). These backups are managed by Supabase, not by this workflow. The step above adds a manual schema-only snapshot as an additional safety net.

**Data backup:** Customer data is personal data under GDPR. Dan must decide separately whether to export it. If exporting, use:
```bash
supabase db dump --data-only -f data-backup.sql
```
Store securely (encrypted, not in a public repo).

---

## Backup 4 — Firebase rules and data

**What:** Firebase is used by `seed-reception-practice.yml` (staff training). The rules and structure should be noted.

**Who:** Dan

**Steps:**
1. Firebase console → **Realtime Database** (or Firestore) → **Rules** → copy rules to `firebase-rules-backup.json`
2. Firebase console → **Export JSON** (Realtime Database only) for the structure
3. Store both in iCloud Drive

**Who uses Firebase:** `seed-reception-practice.yml` workflow only (staff-side tool, not customer-facing). Low risk if data is lost — it can be re-seeded from `automation/`.

---

## Backup 5 — DNS records

**What:** A snapshot of all DNS records before the nameserver move.

**Status:** ✅ Already done in `prework/dns-snapshot.md` (2 December 2026).

**Restore:** If DNS is lost, manually recreate from `dns-snapshot.md`:
- NS: `ns01.domaincontrol.com.`, `ns02.domaincontrol.com.` (or Cloudflare NS after move)
- A: `185.199.108–111.153` (GitHub Pages) → then update to Cloudflare Workers after move
- CNAME www → `danbmw.github.io.`
- TXT: Google verification + SPF + DMARC

---

## Backup 6 — `worker.js` and `wrangler.toml`

**What:** The Cloudflare Worker config. These files will exist after One World is built.

**Who:** Grok Bot (create as part of One World; backup here is a reminder)

**Steps (after One World build):**
1. Confirm `worker.js` and `wrangler.toml` are committed to `main` (they should be — Cloudflare Workers Builds reads them from the repo)
2. No separate backup needed: the git repo IS the backup for these files
3. Verify: `git show main:worker.js | head -5` — should show Worker code

---

## Backup summary table

| Item | Method | Stored where | Who | Cadence |
|---|---|---|---|---|
| Repo tag | `git tag` + `git push` | GitHub (public) | Grok Bot | Before launch |
| Git bundle | `git bundle` | iCloud Drive + external drive | Dan | Before launch, then monthly |
| Supabase schema | `supabase db dump --schema-only` | iCloud Drive | Dan | Before launch, then after schema changes |
| Supabase auto-backup | Supabase managed (7-day rolling) | Supabase | Automatic | Daily |
| Firebase rules | Firebase console export | iCloud Drive | Dan | Before launch |
| DNS snapshot | `prework/dns-snapshot.md` | GitHub repo | Done ✅ | Before nameserver move |
| `worker.js` / `wrangler.toml` | In git repo | GitHub | Grok Bot | Automatic (via git commits) |

---

## Verify and restore quick reference

| Item | Verify command | Restore command |
|---|---|---|
| Repo tag | `git tag \| grep pre-one-world` | `git reset --hard pre-one-world-20261207` |
| Git bundle | `git bundle verify backup.bundle` | `git clone backup.bundle` |
| Supabase | Dashboard → Backups | Dashboard → Backups → Restore |
| DNS | `curl https://cloudflare-dns.com/dns-query?name=dan-sells.co.uk&type=A -H "Accept: application/dns-json"` | Cloudflare/GoDaddy dashboard |

---

*No production changes were made in producing this document.*
