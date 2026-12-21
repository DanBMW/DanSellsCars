# P10 — Nameserver Move Runbook: GoDaddy → Cloudflare

**Generated:** 2 December 2026 · **Author:** Claude pre-work

**IMPORTANT:** This runbook moves the live domain `dan-sells.co.uk` from GoDaddy DNS to Cloudflare DNS. During the nameserver propagation window (typically 10 minutes to 24 hours, usually < 1 hour for most visitors), some visitors will see the old GitHub Pages site and some will see the new Cloudflare Workers site. Plan this for a low-traffic window (early morning, weekday).

---

## Pre-flight checklist (before starting)

- [ ] One World site is deployed to Cloudflare Workers and confirmed working at a `*.workers.dev` URL
- [ ] The `/cars/{REG}/` pages are live and tested on `*.workers.dev`
- [ ] Smoke-test checklist (`prework/smoke-test-checklist.md`) passed on the `*.workers.dev` URL
- [ ] DNS snapshot (`prework/dns-snapshot.md`) reviewed — all records noted
- [ ] A backup of the GitHub Pages site is in place (repo tag + `git bundle`)
- [ ] Hedin / Dan notified of the planned switch time
- [ ] TTL on key DNS records already reduced (if possible — requires GoDaddy access). Reduce A records for `dan-sells.co.uk` to 300 seconds (5 min) at least 2 hours before the switch.

---

## Step 1 — Add domain to Cloudflare

**Who:** Grok Bot (via Cloudflare dashboard) or Dan

1. Log in to Cloudflare at `dash.cloudflare.com`
2. Click **Add a Site**
3. Enter `dan-sells.co.uk` → click **Begin scan**
4. Wait for scan to complete (20–30 seconds)
5. Select the **Free** plan
6. Review the imported DNS records. Verify these are present:
   - `A dan-sells.co.uk → 185.199.108.153` (and the other 3 GitHub Pages IPs)
   - `CNAME www → danbmw.github.io.`
   - `TXT google-site-verification=…`
   - `TXT v=spf1 -all`
   - `TXT _dmarc → v=DMARC1; p=reject; …`
7. If any record is missing, add it manually
8. **Leave A records pointing to GitHub Pages for now** — the Workers custom domain will be added in Step 3
9. Note the two Cloudflare nameservers assigned (they look like `xxx.ns.cloudflare.com` and `yyy.ns.cloudflare.com`)

---

## Step 2 — Update nameservers in GoDaddy

**Who:** Dan (GoDaddy account owner)

1. Log in to GoDaddy account → **My Products** → find `dan-sells.co.uk`
2. Click **DNS** next to the domain
3. Scroll to **Nameservers** section → click **Change**
4. Select **Custom nameservers**
5. Enter Cloudflare's two nameservers from Step 1 (e.g. `xxx.ns.cloudflare.com`, `yyy.ns.cloudflare.com`)
6. Click **Save** → Confirm the change
7. Wait for Cloudflare to verify the nameserver change — the Cloudflare dashboard will show a banner saying "Checking nameservers..." which typically clears within 10–30 minutes

**Note:** GoDaddy nameservers (`ns01.domaincontrol.com.`, `ns02.domaincontrol.com.`) will stop serving DNS once Cloudflare verifies. GoDaddy DNS records are no longer used after this point.

---

## Step 3 — Add Cloudflare Workers custom domain

**Who:** Grok Bot (via Cloudflare dashboard or `wrangler.toml`)

After nameservers propagate:

**Option A — via dashboard:**
1. Go to Cloudflare Dashboard → **Workers & Pages** → select the `dan-sells-cars` Worker
2. Click **Custom Domains** → **Add Custom Domain**
3. Enter `dan-sells.co.uk` → click **Add Domain**
4. Cloudflare automatically creates the DNS entry (flattened CNAME) and issues a TLS certificate
5. Repeat for `www.dan-sells.co.uk` if `www` should also point to the Worker (or set up a redirect rule)

**Option B — via `wrangler.toml`:**
```toml
[[routes]]
pattern = "dan-sells.co.uk/*"
zone_name = "dan-sells.co.uk"

[[routes]]
pattern = "www.dan-sells.co.uk/*"
zone_name = "dan-sells.co.uk"
```
Then `wrangler deploy` applies the routes.

**Note on www:** The current `www.dan-sells.co.uk` does a 301 → `dan-sells.co.uk` (handled by GitHub Pages). After the move, Cloudflare should serve a 301 from `www` → apex. Set this up as a Cloudflare Redirect Rule:
- Match: `www.dan-sells.co.uk/*`
- Redirect to: `https://dan-sells.co.uk/$1` (301)

---

## Step 4 — Verify

Run the smoke-test checklist against the live site:

```bash
node prework/smoke-test.mjs
```

Specifically verify:
- [ ] `https://dan-sells.co.uk/` returns 200 (served from Cloudflare Workers, not GitHub Pages)
- [ ] `https://www.dan-sells.co.uk/` redirects 301 → `https://dan-sells.co.uk/`
- [ ] `http://dan-sells.co.uk/` redirects 301 → `https://dan-sells.co.uk/`
- [ ] All JSON data files return 200 with `Content-Type: application/json`
- [ ] `Access-Control-Allow-Origin: *` on `lookup/stock.json`
- [ ] A car page `/cars/{REG}/` returns 200
- [ ] The TLS certificate is valid (no browser warning)
- [ ] Google Search Console still shows the site (verify the TXT record is still present)

---

## Rollback — Fast (Cloudflare DNS records only)

If the new site is broken but nameservers are already on Cloudflare:

1. In Cloudflare Dashboard → **DNS** → find `dan-sells.co.uk`
2. Add back the GitHub Pages A records:
   ```
   A  dan-sells.co.uk  185.199.108.153
   A  dan-sells.co.uk  185.199.109.153
   A  dan-sells.co.uk  185.199.110.153
   A  dan-sells.co.uk  185.199.111.153
   ```
3. Set the Worker's custom domain to inactive, or remove the route
4. DNS change propagates in < 5 minutes (Cloudflare's default TTL is 300 seconds for proxied records)

This restores GitHub Pages serving within ~5 minutes without touching GoDaddy.

---

## Rollback — Full (back to GoDaddy nameservers)

Use this only if fast rollback does not work or if Cloudflare is unresponsive:

1. Log in to GoDaddy → **DNS** → **Nameservers** → **Change** → **GoDaddy nameservers** (reverts to `ns01/02.domaincontrol.com.`)
2. Wait for nameserver propagation (up to 24 hours; most resolvers update within 1–2 hours)
3. The GoDaddy zone still holds the original records (they were not deleted, just not served)

**TTL note:** At the time of the move, reduce A record TTL to 300 seconds at GoDaddy before switching. This means after rollback, most visitors see GitHub Pages again within 5 minutes. If TTL was not reduced before the switch, propagation can take up to 48 hours for some ISP resolvers.

---

## TTL considerations

| Record | Current TTL | Recommended TTL before move | After move (Cloudflare) |
|---|---|---|---|
| A `dan-sells.co.uk` | ~1 hour | 300 s (5 min) | 300 s (Cloudflare default) |
| CNAME `www` | ~1 hour | 300 s | 300 s |
| TXT records | ~1 hour | 1 hour (unchanged) | 1 hour |

Cloudflare proxied records always have a 300-second TTL to end-resolvers regardless of what you set. Cloudflare uses anycast, so a proxied record is never cached by ISPs for more than 5 minutes.

---

## Cloudflare references

- Custom domains for Workers: https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
- Adding a site to Cloudflare: https://developers.cloudflare.com/fundamentals/setup/account-setup/add-site/
- Nameserver update (via GoDaddy): https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/
- Redirect Rules: https://developers.cloudflare.com/rules/url-forwarding/

---

*No production changes were made in producing this document.*
