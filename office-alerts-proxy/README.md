# Office alerts proxy

Holds `OFFICE_DISPLAY_SECRET` and forwards `GET /alerts` to the Hedin office-display API so GitHub Pages / LG wall boards never see the secret.

## Setup

1. Set the real upstream in `wrangler.toml` → `UPSTREAM_ALERTS_URL`
2. `npx wrangler secret put OFFICE_DISPLAY_SECRET`
3. `npx wrangler deploy`
4. Point `OFFICE_ALERTS_URL` in `team-board.html` at `https://<this-worker>.workers.dev/alerts`

## Test

```bash
curl -sS "https://<this-worker>.workers.dev/alerts" | jq .
```

## Sold emails (10 December 2026)

`GET /sold-emails` forwards Nathan's `GET /v1/sold-emails` (same host, same secret) for
products.html and the team board's product leaderboards. Nathan's app is on a free plan, so the
Worker keeps one copy for 10 minutes and asks him again only after that, however many screens
are open; on a 429 or an error it serves the last good copy and waits 5 minutes. No customer
details are in the feed.

```bash
curl -sSI "https://dansells-office-alerts.danielcane1992.workers.dev/sold-emails"   # x-fetched-at
```
