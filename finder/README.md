# Dan Sells Finder (PREVIEW)

Proposed URL: https://dan-sells.co.uk/finder/ . Not live. `config.js` has `PREVIEW: true`, so nothing a visitor types
leaves their browser: no Formspree post, no funnel-lead call, no alert, no profile. Saved searches live in localStorage only.

## What it is
The SwipeToDrive matching engine and Revvy, rebuilt as a premium stock finder and tracker under the Dan Sells brand.
1. Requirements: budget (monthly or cash, or flexible), shape, fuel, model or series, must have spec (tap once to prefer,
   twice to insist), newest year, maximum mileage, new or used, postcode and travel range (distance to Sidcup; it never
   filters cars because Dan hands every car over in Sidcup and can deliver).
2. Ranked matches with a match % ring and "why it matches" chips, sort options, and a per car breakdown table.
3. Car detail: gallery, price, monthly only with the lender's full representative example (else "Ask for a quote"),
   WhatsApp Dan first, then Book a call (WhatsApp with a prefilled call request ending "Best time: "), then Send an enquiry. FCA broker line from `ctMatch.STD_BROKER`.
4. Revvy: guided set up, free text ("hybrid SUV under £500 a month with heated seats"), explains any match's score,
   hands off to Dan. Reuses `swipe-drive/chat/persona.js` small talk and `swipe-drive/revvy-character.js`.
5. Tracker: "Track this search" stores the search with the cars already seen; return visits mark new matches. With a
   mobile and consent, live it becomes a lead plus an alert request (see TRACKER-BACKEND.md).

## Same data, same rules
Loads exactly what SwipeToDrive loads: `lookup/std-stock.json` (fallback `lookup/stock.json`), `lookup/new-stock-lite.json`,
`lookup/new-stock-quotes.json`, `lookup/new-offers.json`, `automation/car-details.json`, `automation/stock-arrivals.json`,
`automation/car-descriptions.json`; and the shared code `stock-core.js`, `dsfinance.js`, `swipe-drive/match-core.js`,
`swipe-drive/std-brand.js` (cleans dealer names from the feed). `DATA_BASE` in config can point at https://dan-sells.co.uk
(its JSON is served with `Access-Control-Allow-Origin: *`).

## Scoring (finder-score.js)
Hard filters remove a car: wrong condition (new or used), more than 10% over a cash budget or a quoted monthly, a monthly
budget with no quote where the hidden rough estimate is more than 15% over, a must fuel, shape or model it is not, a must
spec its own data says it lacks, over the mileage cap, older than the year set. Unknown is never a no.
Soft score: weights only for what the customer set. Budget 25, model 20, shape 15, fuel 15, spec 20 (shared equally
between ticked specs; confirmed full share, unknown half), mileage 10 (0.6 to 1.0 of the weight, lower is better),
age 10. Match % = points earned / points available. Order: match %, confirmed specs first, cars with photos, Dan's
forecourt, then price. One ranking (`dsFinder.rank()`, cached per search) feeds the results, the car sheet and Revvy, so a car shows the same match % everywhere; when Revvy changes the search the results re-rank. Saved searches are named most specific first (`searchLabel`: 'Hybrid X3 under £550/m').
Tests: `node finder/tests/score.test.js`, `node finder/tests/label.test.js`, `python3 finder/tests/e2e_consistency.py`.

## Files
index.html, finder.css, config.js, finder-score.js, finder.js, finder-revvy.js, privacy.html, terms.html,
TRACKER-BACKEND.md, FOLLOWUP-INVENTORY.md, ARCHIVE-PLAN.md, go-live/*.patch, tests/score.test.js
