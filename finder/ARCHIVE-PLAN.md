# Archiving SwipeToDrive (do NOT apply until the finder is live and Dan has said yes)

1. Tag the code as it is today (made locally, not pushed):
   `git tag -a swipetodrive-archive-2026-12-01 4626af2c -m "SwipeToDrive as it stood before Dan Sells Finder"`
   Push it when Dan approves: `git push origin swipetodrive-archive-2026-12-01` (with the usual askpass auth).
2. Keep the folder `swipe-drive/` untouched in the repo. It is still the staff CRM and the home of shared code.
3. Go live in this order, each step its own push, after Dan's yes:
   a. Backend: `go-live/03-backend-finder-leads-and-alerts.patch`, then deploy funnel-lead and match-alerts.
   b. Finder live switch: `go-live/02-finder-live-switch.patch` (PREVIEW false, FINDER_SOURCE_READY true, index allowed).
   c. Merge `finder-preview` to main (the finder folder itself).
   d. Redirect: `go-live/01-archive-swipe-drive-redirect.patch` (swipe-drive/index.html public redirect, sw.js
      sd-v84, car-tinder to the finder, finder in sitemap.xml). `/swipe-drive/` stays disallowed in robots.txt.
4. Apply with `git apply finder/go-live/01-archive-swipe-drive-redirect.patch` from the repo root; undo with `git apply -R`.
5. Optional later: point `_shared/stock-email.js` APP_CAR at `/finder/?car=` (needs a send-latest-stock redeploy).
   Not required, the redirect already covers it.
6. Instagram: no link to the disabled @swipetodrive.uk account exists anywhere in the repo today (checked with rg),
   so there is nothing to remove. The finder has none.
