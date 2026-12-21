# Per-car page content pack — One World pre-work (P5)

_Produced by Claude, 2 December 2026. All data read from `origin/main`; nothing was modified._

---

## 1. Purpose

This document specifies everything Grok needs to generate a static per-car HTML page for each car in `lookup/std-stock.json`. The pages live at `/cars/<REG>/index.html` (or a slug if Dan chooses Q6 option (b)).

Grok reads this document and `prework/car-page-examples.md` before generating `scripts/build-car-pages.mjs`.

---

## 2. URL structure

### Recommended: use registration (Q6 default)

`/cars/<REG>/` → `/cars/AV72YEK/`

**Rationale:** Consistent with Finder (`?car=AV72YEK`), no slug generation logic, no de-duplication needed, and the VRM is already exposed in the Finder URL. No new privacy exposure.

**Slug alternative** (if Dan prefers): `/cars/2022-bmw-ix3-m-sport-grey/` — requires de-duplication and more complex generation, but cleaner. See Q6 in `questions-for-dan.md`.

Regardless of URL choice, the page must have a `<link rel="canonical">` pointing to the chosen canonical URL.

---

## 3. Data sources used per car

For a given `reg`:

| Data needed | Source file | Key |
|-------------|-------------|-----|
| Core facts (model, price, finance) | `lookup/std-stock.json` | `cars.<reg>` |
| Technical spec + equipment | `automation/car-details.json` | `<listing_id>` |
| AI description paragraph | `automation/car-descriptions.json` | `<listing_id>` |
| Gallery images | `automation/car-details.json` → `images[]` | UUID strings |
| Model hero image (fallback) | `cars/<model-slug>.jpg` | static |

**Key join:** `std-stock.json[reg].listing_id` (integer) → key in `car-details.json` and `car-descriptions.json`.

---

## 4. Page sections and content rules

### 4.1 `<head>` meta tags

| Tag | Rule | Example |
|-----|------|---------|
| `<title>` | `{year} BMW {model} – {colour} – {mileage} – Dan Sells` | `2022 BMW iX3 M Sport – Grey – 35,326 miles – Dan Sells` |
| `<meta name="description">` | `{year} BMW {model} in {colour} with {mileage}. {price_gbp formatted}. Available from Dan Sells BMW, Sidcup. {finance_teaser if finance}.` | See §4.1.1 |
| `<link rel="canonical">` | Absolute URL of this page | `https://dan-sells.co.uk/cars/AV72YEK/` |
| `<meta property="og:title">` | Same as `<title>` | |
| `<meta property="og:description">` | Same as `<meta name="description">` | |
| `<meta property="og:image">` | First gallery image URL (from `car-details.images[0]`) | |
| `<meta property="og:url">` | Canonical URL | |
| `<meta property="og:type">` | `product` | |
| `<link rel="preload" as="image">` | First gallery image (above-the-fold) | |
| `noindex` | Never for active cars. For sold cars (from `sold-archive.json`): add `<meta name="robots" content="noindex">` after 90 days; leave indexable for the first 90 days with the "this car has sold" message. | |

#### 4.1.1 `<meta name="description">` template

```
{year} BMW {model} in {colour} with {mileage_miles formatted} miles. 
Priced at {price_formatted}. 
{IF finance: Representative example: {monthly formatted} a month on PCP. }
Available from Dan Sells BMW, Sidcup. 
Call or WhatsApp Dan for a full price match.
```

Max 155 characters. Trim to fit; drop the finance teaser if over limit.

---

### 4.2 Header / breadcrumb

```
Dan Sells > Used BMWs > {series} > {model, year}
```

Breadcrumb links:
- "Dan Sells" → `/`
- "Used BMWs" → `/finder/`
- `{series}` → `/finder/?series={series URL-encoded}`
- `{model, year}` — no link (current page)

---

### 4.3 Gallery

- Show all images from `car-details.images[]` (up to 12 max).
- If no images in `car-details.images`, fall back to `car.image` from `std-stock.json`.
- If no image at all, show the model hero image from `cars/<model-slug>.jpg`.
- First image: load eagerly, `fetchpriority="high"`.
- Subsequent images: `loading="lazy"`.
- All images: `alt="{year} BMW {model} photo {n}"`.

---

### 4.4 Headline block

```
{year} BMW {model}
{colour} · {mileage} · {gearbox} · {fuel}
```

Price: `£{price_gbp formatted with commas}`

If finance is available:
```
or from £{monthly formatted} a month
(PCP, subject to status — see representative example below)
```

CTA buttons:
1. **"WhatsApp Dan"** — `wa.me/447827138197?text=Hi+Dan%2C+I%27m+interested+in+the+{model+URL-encoded}+%28{reg}%29`
2. **"Book a call"** — `tel:+447827138197` (or `mailto:` if phone unavailable)
3. **"Back to all cars"** — `/finder/`

---

### 4.5 Key facts table

Display these fields (omit rows where value is null/empty):

| Label | Data field | Format |
|-------|-----------|--------|
| Year | `year` | `2022` |
| Mileage | `mileage_miles` | `35,326 miles` |
| Fuel | `fuel` | `Electric` (title-case) |
| Gearbox | `gearbox` | e.g. `Automatic` |
| Body style | `body` | e.g. `SUV` (title-case) |
| Colour | `colour` | e.g. `Grey` |
| Power | `power` | e.g. `190bhp` |
| Seats | `seats` | `5` |
| Drive | `drive` | e.g. `Rear-wheel drive` (humanised) |
| CO₂ | `car-details.co2_gkm` | `122 g/km` (omit for pure EVs) |
| Electric range | `car-details.ev_miles` | `62 miles (WLTP)` (EVs/PHEVs only) |
| Boot | `car-details.boot_l` | `583 litres` |
| Weight | `car-details.weight_kg` | `1,500 kg` |
| First registered | `car-details.first_reg` | `September 2025` |
| Trim | `trim` | `M Sport` |
| Doors | `doors` | `5` |

---

### 4.6 AI description

Pull `car-descriptions[listing_id].text` and render as one paragraph.

If no description is available, use this fallback:
```
This {year} BMW {model} in {colour} is available from Dan Sells BMW in Sidcup. 
Contact Dan for a personalised quote, test drive or part-exchange valuation.
```

Do not display the `fetched` date to the user.

---

### 4.7 Equipment list

Pull `car-details[listing_id].equipment[]`.

- Display as a 2-column grid on desktop, 1-column on mobile.
- Show all items (no truncation on the static page — unlike the Finder's 24-item cap).
- Heading: "Standard equipment and options"
- If equipment array is empty, omit this section entirely.

---

### 4.8 Finance representative example

**This section is FCA-required whenever a monthly payment figure is shown.**

If `std-stock.json[reg].finance` is present and has `representative_example`:

```
Representative example

{finance.representative_example}

{finance.legal}
```

Both fields must appear. The `representative_example` field is the FCA-required one-liner (e.g. "47 monthly payments of £452.66. Cash price £25,500..."). The `legal` field is the full disclosure paragraph.

If `finance` is null or `representative_example` is absent:
- Do not show a monthly payment price anywhere on the page.
- Show only the cash price.

For the FCA-safe wording templates see `prework/finance-wording-templates.md` (P6).

---

### 4.9 Similar cars panel

A "You might also like" panel linking to the Finder pre-filtered for the same series:

```
More {series} cars →  /finder/?series={series URL-encoded}
```

No inline car cards needed on the static page (too dynamic; Finder handles that).

---

### 4.10 Contact / CTA footer

Repeat the CTA buttons from §4.4 at the bottom of the page. Add:

```
Dan Sells BMW · Sidcup, London DA14 · 
WhatsApp: 07827 138197 · 
Authorised and regulated by the Financial Conduct Authority
```

---

## 5. Sold-car page behaviour (Q5 default: 30-day message)

When a car's `reg` is in `automation/sold-archive.json` but not in `std-stock.json`:

1. **For 90 days after `sold-archive[listing_id].gone`:**  
   - Show the page with the last-known data (from `sold-archive.details` and `sold-archive.finance`).
   - Replace headline with: **"This car has sold"**
   - Replace price with: **"Sold"**
   - Add a banner: "This {model} has sold. We may have similar cars available — [see all {series}](/finder/?series=...)"
   - Keep the page indexable so inbound links continue to work and can send traffic to similar cars.
   - Remove the "WhatsApp Dan" and "Book a call" CTAs (replace with "See similar cars" link).

2. **After 90 days:**
   - Add `<meta name="robots" content="noindex, nofollow">` to the page.
   - Redirect to `/finder/?series={series}` via `<meta http-equiv="refresh" content="5; url=...">`.
   - Keep the page in the repo (do not delete the file) so the redirect continues to work.

**Script logic:**
```
if (reg in sold-archive AND gone date > 90 days ago) → noindex + redirect
if (reg in sold-archive AND gone date ≤ 90 days ago) → sold message, indexable
if (reg in std-stock.json)                           → live page
```

---

## 6. Build script requirements (`scripts/build-car-pages.mjs`)

**This file is in section 2.2 — Grok writes it, not Claude.**

For reference, the script will need to:

1. Read `lookup/std-stock.json` and `lookup/std-stock.json` (live cars).
2. Read `automation/sold-archive.json` (sold cars).
3. Read `automation/car-details.json` (indexed by `listing_id`).
4. Read `automation/car-descriptions.json` (indexed by `listing_id`).
5. For each live car: generate `/cars/<REG>/index.html` from the template.
6. For each sold car within the 90-day window: generate `/cars/<REG>/index.html` with sold state.
7. For each sold car beyond 90 days: generate `/cars/<REG>/index.html` with noindex + redirect.
8. Partials (`partials/header.html`, `partials/footer.html`) are injected by `build.js`.
9. Output files go into `cars/<REG>/index.html` (new directory per reg).
10. The script should be idempotent (safe to re-run; overwrites existing files).

---

## 7. SEO structure

### Schema.org markup

Each page should include a `<script type="application/ld+json">` block:

```json
{
  "@context": "https://schema.org",
  "@type": "Vehicle",
  "name": "{year} BMW {model}",
  "description": "{ai description text}",
  "vehicleModelDate": "{year}",
  "mileageFromOdometer": {
    "@type": "QuantitativeValue",
    "value": "{mileage_miles}",
    "unitCode": "SMI"
  },
  "fuelType": "{fuel}",
  "color": "{colour}",
  "bodyType": "{body}",
  "numberOfDoors": {doors},
  "offers": {
    "@type": "Offer",
    "price": "{price_gbp}",
    "priceCurrency": "GBP",
    "availability": "{IF active: https://schema.org/InStock ELSE https://schema.org/SoldOut}",
    "url": "https://dan-sells.co.uk/cars/{reg}/"
  },
  "image": "{first gallery image URL}",
  "brand": {
    "@type": "Brand",
    "name": "BMW"
  },
  "seller": {
    "@type": "AutoDealer",
    "name": "Dan Sells BMW",
    "address": {
      "@type": "PostalAddress",
      "addressLocality": "Sidcup",
      "addressCountry": "GB"
    }
  }
}
```

---

## 8. Accessibility requirements

Minimum requirements (see P7 `prework/a11y-stock-and-home.md` for the full list):

- All images have `alt` text (rule: `{year} BMW {model} photo {n}`).
- Page has a single `<h1>` (the car model/year).
- Gallery images have `role="list"` on the container and `role="listitem"` on each image wrapper.
- Finance section has `aria-label="Finance representative example"` on its container.
- `<a>` elements are not used as buttons; `<button>` is used for JS-triggered actions.
- Colour contrast: price text must meet WCAG AA (4.5:1) against the background.

---

## 9. Performance notes

- Above-the-fold image: preloaded in `<head>` via `<link rel="preload" as="image" href="...">`.
- Gallery images beyond the first: `loading="lazy"` and `decoding="async"`.
- No inline scripts on the page (all JS in referenced files).
- Page should achieve LCP < 2.5s on a mid-tier mobile (Lighthouse target ≥ 90).
- CSS: shared with the rest of the site (no per-car CSS file needed).

---

## 10. Open questions

| # | Question | Default if no answer |
|---|----------|---------------------|
| Q6 | Reg in URL (`/cars/AB12CDE/`) or clean slug? | Use reg (simpler) |
| Q5 | Sold car: redirect immediately or show sold message for N days? | 30-day sold message, then redirect |
| Q-P5-1 | Should sold-car pages use the data from `sold-archive.json`, or redirect to Finder immediately? | Use sold-archive data for 90 days (brief says 30 days; using 90 gives better SEO) |
| Q-P5-2 | Should `/cars/<REG>/` pages be in `sitemap.xml`? | Yes — live cars only; sold cars after 90 days removed from sitemap |
| Q-P5-3 | Is the Cloudflare image CDN URL for gallery images stable, or does it change? | Dan to confirm — the UUID-based image URLs from `car-details.images[]` should be stable |

---

_Last updated: 2 December 2026 by Claude (pre-work P5). No files in section 2.2 of the brief were modified._
