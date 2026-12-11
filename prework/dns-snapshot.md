# P10 – DNS Snapshot & Nameserver-Move Runbook

**Purpose:** Record the current DNS configuration and provide a step-by-step runbook for moving nameservers from GoDaddy to Cloudflare during One World build week.  
**Branch:** `claude/prework-p7-to-p14`  
**Date:** 2026-12-02  
**Domain:** `dan-sells.co.uk`

---

## Important: do NOT touch DNS, GoDaddy, Cloudflare or GitHub settings without Dan's explicit sign-off. This document is a brief for Grok, not an instruction to act.

---

## 1. What we know from the repository

### CNAME (GitHub Pages custom domain)

```
dan-sells.co.uk
```

The file `CNAME` in the repo root contains `dan-sells.co.uk` — GitHub Pages serves the site at this domain.

### Current hosting stack (inferred from files)

| Component | Provider | Detail |
|---|---|---|
| DNS / registrar | GoDaddy (stated in brief) | `dan-sells.co.uk` registered there |
| Static site hosting | GitHub Pages (current) | Served from `main` branch |
| Target hosting | Cloudflare Pages + Workers | One World migration destination |
| Cloudflare Worker | `vehicleproxy.danielcane1992.workers.dev` | Vehicle lookup proxy (already on Cloudflare) |
| Supabase | `dexqyqrbelmdjdhxaboq.supabase.co` | Backend database |

### URLs referenced across the codebase

| Use | URL |
|---|---|
| robots.txt Sitemap | `https://dan-sells.co.uk/sitemap.xml` |
| Cloudflare Worker allowed origin | `https://dan-sells.co.uk` |
| Cloudflare Worker allowed origin | `https://www.dan-sells.co.uk` |
| Sitemap entries | `https://dan-sells.co.uk/*` |

---

## 2. DNS records to snapshot before moving nameservers

**Grok: before touching nameservers, export and document all existing DNS records from GoDaddy.** The table below is a template — Dan must fill in the actual values from the GoDaddy DNS Management page.

| Type | Name | Value / Points to | TTL | Notes |
|---|---|---|---|---|
| A | `@` | *(Dan to fill from GoDaddy)* | — | Root domain → GitHub Pages IPs currently |
| CNAME | `www` | *(Dan to fill)* | — | www redirect |
| MX | `@` | *(Dan to fill)* | — | Email — MUST be preserved |
| TXT | `@` | *(Dan to fill)* | — | May include SPF, domain verification |
| TXT | `_dmarc` | *(Dan to fill)* | — | DMARC policy if set |
| TXT | `_domainkey` or `default._domainkey` | *(Dan to fill)* | — | DKIM signing key if set |
| Any | `_github-pages-challenge-*` | *(Dan to fill)* | — | GitHub Pages domain verification |

**How to export from GoDaddy:**
1. Log in → My Domains → `dan-sells.co.uk` → Manage → DNS
2. Screenshot or copy every record into the table above before making changes
3. Pay special attention to MX records (email) — these must be recreated in Cloudflare exactly

---

## 3. Current GitHub Pages IP addresses (reference)

GitHub Pages A records (as of late 2026 — verify at [docs.github.com/pages](https://docs.github.com/en/pages)):

```
185.199.108.153
185.199.109.153
185.199.110.153
185.199.111.153
```

These are the current GoDaddy A records for `@`. After migration these will be replaced by Cloudflare's proxy.

---

## 4. Nameserver-move runbook

### Pre-conditions (must all be true before starting)

- [ ] DNS snapshot complete (§2 filled in)
- [ ] Cloudflare account ready with `dan-sells.co.uk` zone added
- [ ] All DNS records recreated in Cloudflare (see §5)
- [ ] Cloudflare Pages project created and site deployed successfully to a `*.pages.dev` URL
- [ ] Smoke test passed against `*.pages.dev` URL (run `node prework/smoke-test.mjs https://SITE.pages.dev`)
- [ ] Dan has confirmed he's available during the cutover window
- [ ] Email is working and an MX record incident plan is ready

### Step-by-step cutover

**Step 1 — Lower TTL (do 24 hours before cutover)**
- In GoDaddy, reduce TTL on all A/CNAME records to 300 seconds (5 minutes)
- This minimises propagation time during the actual switch

**Step 2 — Verify Cloudflare zone is ready**
- Cloudflare → `dan-sells.co.uk` zone → DNS → confirm all records are present (compare to §2 snapshot)
- Cloudflare → SSL/TLS → mode is "Full (strict)"
- Cloudflare → Pages project → `dan-sells.co.uk` custom domain is attached and "Active"

**Step 3 — Note current nameservers (GoDaddy)**
- GoDaddy DNS Management shows nameservers like `ns1.domaincontrol.com`, `ns2.domaincontrol.com`
- Record these before changing

**Step 4 — Switch nameservers**
- In GoDaddy: Domain Settings → Nameservers → Change to Cloudflare's assigned pair
  (Cloudflare assigns two nameservers per zone, e.g. `ada.ns.cloudflare.com` and `bob.ns.cloudflare.com`)
- Confirm the change — GoDaddy will warn about propagation time

**Step 5 — Monitor propagation**
- Propagation typically takes 5–30 minutes with low TTL, up to 48 hours worst case
- Check from multiple locations: `dig dan-sells.co.uk NS +short` should return Cloudflare's nameservers
- DNS checker: https://dnschecker.org/#NS/dan-sells.co.uk

**Step 6 — Verify site serving from Cloudflare**
- `curl -sI https://dan-sells.co.uk/ | grep -E "server:|cf-ray|x-cloud"`
  - Should see `server: cloudflare` and a `cf-ray:` header
- Run smoke test: `node prework/smoke-test.mjs`
  - All critical checks must pass

**Step 7 — Verify email (MX records)**
- Send a test email to any `@dan-sells.co.uk` address (if email is in use)
- Confirm delivery works both ways

**Step 8 — Remove GitHub Pages DNS records**
- Once Cloudflare is confirmed serving the site, the old GitHub Pages A records in Cloudflare DNS can be replaced with the Cloudflare Pages CNAME/alias record
- Do NOT delete the CNAME file from the GitHub repo — leave it as-is; it won't hurt anything

### Roll-back procedure

If anything goes wrong during cutover:

1. In GoDaddy: change nameservers back to `ns1.domaincontrol.com`, `ns2.domaincontrol.com`
2. With TTL at 300 s, old records should propagate back within 5–10 minutes
3. Site returns to GitHub Pages automatically once A records resolve
4. Investigate the problem before re-attempting

---

## 5. DNS records to recreate in Cloudflare

After the nameserver move, Cloudflare needs these records (Cloudflare will auto-import existing records when the zone is first added — verify they imported correctly):

| Type | Name | Value | Proxy | Notes |
|---|---|---|---|---|
| CNAME | `@` (or A record) | Cloudflare Pages project | ✓ Proxied | Root domain → Pages |
| CNAME | `www` | `dan-sells.co.uk` or Pages URL | ✓ Proxied | www → root |
| MX | `@` | *(from §2 snapshot)* | ✗ DNS only | Email — do NOT proxy |
| TXT | `@` | *(SPF from §2)* | ✗ DNS only | Email auth |
| TXT | `_dmarc` | *(from §2)* | ✗ DNS only | DMARC |
| TXT | DKIM selector | *(from §2)* | ✗ DNS only | DKIM |

**Key rule:** MX, TXT (email auth), and DKIM records must NOT be proxied through Cloudflare. Set them to "DNS only" (grey cloud).

---

## 6. Post-cutover Cloudflare settings

| Setting | Recommended value | Location in Cloudflare |
|---|---|---|
| SSL/TLS mode | Full (strict) | SSL/TLS → Overview |
| Always Use HTTPS | On | SSL/TLS → Edge Certificates |
| HSTS | On, max-age 6 months | SSL/TLS → Edge Certificates → HSTS |
| Minimum TLS | TLS 1.2 | SSL/TLS → Edge Certificates |
| Auto Minify | HTML+CSS+JS off (Cloudflare minification conflicts with version-hashed files) | Speed → Optimization |
| Caching level | Standard | Caching → Configuration |
| Browser cache TTL | Respect Existing Headers | Caching → Configuration |
| Bot Fight Mode | On | Security → Bots |

---

## 7. Worker CORS origins update

After migration, the `vehicleproxy` Cloudflare Worker needs its `ALLOWED_ORIGINS` list updated if the site URL changes. Current origins in `worker.js`:

```js
const ALLOWED_ORIGINS = [
  'https://dan-sells.co.uk',
  'https://www.dan-sells.co.uk',
  ...
];
```

If the domain stays the same (`dan-sells.co.uk`) no change is needed. If a new domain is used for One World, add it to the list and redeploy the Worker: `npx wrangler deploy -c wrangler.vehicleproxy.toml`.

---

## 8. Open questions for Dan

| # | Question |
|---|---|
| Q-DNS1 | Is email active on `@dan-sells.co.uk`? If yes, who is the email provider? (Needed to preserve MX records.) |
| Q-DNS2 | Does GoDaddy currently manage nameservers, or has this already moved elsewhere? |
| Q-DNS3 | Is there a `www.dan-sells.co.uk` redirect in place, and does it need to stay? |
| Q-DNS4 | Will the domain remain `dan-sells.co.uk` after One World, or will `dansellscars.co.uk` (mentioned in some planning docs) become the primary domain? |

---

*DNS records were not directly queried (cloud environment has no outbound DNS lookup access to the domain). Record values in §2 must be filled by Grok from the GoDaddy dashboard before cutover.*
