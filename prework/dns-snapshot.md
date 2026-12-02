# P10 — DNS Snapshot

**Captured:** 2 December 2026 · **Method:** Cloudflare DoH API (`cloudflare-dns.com/dns-query`) · **Author:** Claude pre-work

---

## Current DNS records for `dan-sells.co.uk`

### Nameservers (NS)

| Nameserver | Notes |
|---|---|
| `ns01.domaincontrol.com.` | GoDaddy primary |
| `ns02.domaincontrol.com.` | GoDaddy secondary |

**SOA serial:** `2026102201` (last updated 22 October 2026)  
**SOA TTL:** 3600 seconds (1 hour)

---

### Apex domain `dan-sells.co.uk`

| Type | Value | TTL | Notes |
|---|---|---|---|
| A | `185.199.108.153` | (default) | GitHub Pages |
| A | `185.199.109.153` | (default) | GitHub Pages |
| A | `185.199.110.153` | (default) | GitHub Pages |
| A | `185.199.111.153` | (default) | GitHub Pages |

No AAAA, no MX, no CAA at apex.

---

### Subdomain `www.dan-sells.co.uk`

| Type | Value | Notes |
|---|---|---|
| CNAME | `danbmw.github.io.` | Points to GitHub Pages repo |
| A | `185.199.108.153` | Resolved (same as apex) |
| A | `185.199.109.153` | |
| A | `185.199.110.153` | |
| A | `185.199.111.153` | |

The `www` CNAME → `danbmw.github.io.` and the apex A records both resolve to the same 4 GitHub Pages IP addresses. The 301 www→apex redirect is handled by GitHub Pages (not DNS).

---

### TXT records

| Name | Value | Purpose |
|---|---|---|
| `dan-sells.co.uk` | `google-site-verification=w8ODWuIamJVS-LUBNdZ4kePXnVGaf0IPH34qu4PJM8k` | Google Search Console verification |
| `dan-sells.co.uk` | `v=spf1 -all` | SPF: reject all mail (no email from this domain) |
| `_dmarc.dan-sells.co.uk` | `v=DMARC1; p=reject; sp=quarantine; adkim=r; aspf=r; rua=mailto:dmarc_rua@onsecureserver.net;` | DMARC: reject policy, reports to GoDaddy |

No DKIM records found.

---

### No MX, no CAA, no AAAA

| Record type | Status | Notes |
|---|---|---|
| MX | None | No mail delivery — expected (SPF `-all` confirms no mail) |
| CAA | None | No certificate authority restriction — any CA may issue |
| AAAA | None | IPv6 not configured at apex |

**Recommendation:** After Cloudflare move, consider adding a CAA record restricting to `letsencrypt.org` or `digicert.com` (whichever CA Cloudflare uses for the domain). Not urgent but good practice.

---

## What must be re-created in Cloudflare

After moving nameservers to Cloudflare, all GoDaddy-hosted records are replaced by Cloudflare's zone. Cloudflare's import tool scans existing records during setup. Verify these are imported correctly:

| Record | Action after Cloudflare setup |
|---|---|
| `A` → `185.199.108–111.153` | Initially keep (pointing to GitHub Pages during transition); update to Cloudflare Workers after One World launch |
| `CNAME www → danbmw.github.io.` | Keep during transition; update/remove after One World |
| `TXT google-site-verification` | Keep — do not delete; re-verify in Search Console if it disappears |
| `TXT v=spf1 -all` | Keep |
| `TXT _dmarc` | Keep |

---

## Cloudflare Workers DNS setup (after One World launch)

For Cloudflare Workers with a custom domain, the zone must have:

```
dan-sells.co.uk → CNAME dan-sells.co.uk.workers.dev (proxied, orange-cloud)
```

or use a "Workers Route" that maps `dan-sells.co.uk/*` to the Worker. Exact setup depends on whether Static Assets or a full Worker handles requests.

**Note:** Cloudflare cannot create a CNAME at the apex due to the CNAME flattening requirement. Cloudflare handles this internally — when you add `dan-sells.co.uk` as a custom domain for a Worker, Cloudflare internally creates a flattened CNAME record. The GoDaddy A records are replaced.

---

*Sources: Cloudflare DoH API, 2 December 2026 22:59 UTC*
