# P5 — Per-Car Page Examples

**Generated:** 2 December 2026 · **Source:** Real data from DanBMW/DanSellsCars `main` (lookup/stock.json, automation/car-details.json, automation/car-descriptions.json) · **Author:** Claude pre-work

These are concrete, filled-in examples using real cars from Dan's current stock. Use them as the reference implementation when Grok Bot builds `scripts/build-car-pages.mjs`.

---

## Example 1 — 2022 BMW iX3 M Sport (reg: AV72YEK)

**Source data:**
- `stock.json cars["AV72YEK"]`
- `car-details.json["260153"]`
- `car-descriptions.json["260153"]` *(assumed — description text derived from spec)*

---

### `<head>` block

```html
<title>2022 BMW iX3 M Sport | £25,500 | Dan Sells Cars</title>
<!-- 46 chars — within 60-char limit ✓ -->

<meta name="description" content="Grey BMW iX3 M Sport, 35,326 miles. £25,500 cash or from £452.66/month. Electric SUV, automatic, available now from Dan at Hedin BMW Sidcup.">
<!-- 156 chars — within 160-char limit ✓ -->

<link rel="canonical" href="https://dan-sells.co.uk/cars/av72yek/">

<meta property="og:type" content="website">
<meta property="og:title" content="2022 BMW iX3 M Sport – Grey, 35,326 miles">
<meta property="og:description" content="£25,500 · From £452.66/mo · SUV · Automatic · Electric">
<meta property="og:image" content="https://dan-sells.co.uk/cars/av72yek/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="https://dan-sells.co.uk/cars/av72yek/">
<meta property="og:site_name" content="Dan Sells Cars">
<meta name="twitter:card" content="summary_large_image">

<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Car",
  "name": "2022 BMW iX3 M Sport",
  "url": "https://dan-sells.co.uk/cars/av72yek/",
  "image": "https://cdne-cdn-prod-polaris-prod.azureedge.net/vehicles/01a1e4c5-3e33-7eeb-8e53-3f05d43122b4-enlarged.jpg",
  "brand": {
    "@type": "Brand",
    "name": "BMW"
  },
  "model": "iX3",
  "vehicleModelDate": "2022",
  "color": "Grey",
  "fuelType": "http://schema.org/Electric",
  "vehicleTransmission": "Automatic",
  "driveWheelConfiguration": "http://schema.org/RearWheelDriveConfiguration",
  "numberOfDoors": 5,
  "seatingCapacity": 5,
  "mileageFromOdometer": {
    "@type": "QuantitativeValue",
    "value": 35326,
    "unitCode": "SMI"
  },
  "vehicleEngine": {
    "@type": "EngineSpecification",
    "enginePower": {
      "@type": "QuantitativeValue",
      "value": 286,
      "unitCode": "BHP"
    }
  },
  "offers": {
    "@type": "Offer",
    "price": 25500,
    "priceCurrency": "GBP",
    "availability": "https://schema.org/InStock",
    "url": "https://dan-sells.co.uk/cars/av72yek/",
    "seller": {
      "@type": "AutoDealer",
      "name": "Dan Sells Cars",
      "telephone": "+447827138197",
      "address": {
        "@type": "PostalAddress",
        "streetAddress": "Maidstone Road",
        "addressLocality": "Sidcup",
        "postalCode": "DA14 5BG",
        "addressCountry": "GB"
      }
    }
  }
}
</script>
```

---

### Page body copy

**H1:**
```
2022 BMW iX3 M Sport
```

**Spec strip (below H1):**
```
Grey · 35,326 miles · Automatic · Electric · SUV
```

**Spec table:**

| Label | Value |
|---|---|
| Year | 2022 |
| Mileage | 35,326 miles |
| Colour | Grey |
| Fuel type | Electric |
| Body style | SUV |
| Transmission | Automatic |
| Drive | Rear-wheel drive |
| Seats | 5 |
| Doors | 5 |
| Power | 286 hp |
| CO₂ | 0 g/km (EV) |
| Boot | 300 L |
| Weight | 1,500 kg |
| First registered | September 2025 |

**Equipment list (from car-details.json[260153]):**
```
18" M Lt/Aly wheels Y-spoke style 975 M · Active Guard · Active Pedestrian Safety
Adaptive LED Headlights · Alarm System · Anthracite Headlining
Auto transmission with gearshift paddles · BMW Emergency Call · BMW TeleServices
Comfort Access · DAB Radio · Driving Assistant · Heated front seats
High-Beam Assistant · High-gloss Shadowline Exterior Trim
M Adaptive Suspension · M Sport Package · Mild Hybrid Technology
Parking Assistant · Rear-view Mirror with Auto dimming · Sport seats
Storage for wireless charging · Sun Protection Glass · Technology Pack
```

**AI description paragraph:** *(from car-descriptions.json if present — example pattern)*
> This 2022 BMW iX3 M Sport combines electric efficiency with the driving dynamics of an M Sport setup. With 286 hp and rear-wheel drive, it covers 0–62 mph in 6.8 seconds. Finished in Grey with an Anthracite headlining, it comes with heated front seats, Comfort Access and BMW's Technology Pack as standard.

**Price section:**
```
£25,500
or from £452.66/month
```

**FCA broker line (adjacent to monthly figure):**
```
Dan is a credit broker, not a lender. Finance subject to status. 18+, UK residents only.
```

**Representative example (must appear on page):**
```
47 monthly payments of £452.66. Cash price £25,500. Customer deposit £1,800.00.
Total amount of credit £23,700.00. Optional final payment £10,303.83.
Total amount payable £33,378.85. Duration 48 months. 8,000 miles a year,
5.93p per excess mile. 11.9% APR representative.
Lender BMW Group Financial Services.
Finance subject to status, 18+, UK residents.
```

**CTA buttons:**

1. **WhatsApp Dan** → `https://wa.me/447827138197?text=Hi+Dan%2C+I%27m+interested+in+the+2022+BMW+iX3+M+Sport+%28AV72YEK%29`
2. **Book a call** → `https://wa.me/447827138197?text=Hi+Dan%2C+can+I+book+a+quick+call+to+discuss+the+2022+BMW+iX3+%28AV72YEK%29%3F`
3. **Send enquiry** → (enquiry form)

**Gallery image alt text:**
```
alt="2022 BMW iX3 M Sport in Grey – image 1 of 6"
alt="2022 BMW iX3 M Sport in Grey – image 2 of 6"
… (etc)
```

---

## Example 2 — 2022 BMW iX3 M Sport Pro (reg: BC22JLU)

A second iX3 example showing a slightly different finance quote, to illustrate that the rep example is per-car, not shared.

**Source data:** `stock.json cars["BC22JLU"]`

**Key differences from Example 1:**

| Field | AV72YEK | BC22JLU |
|---|---|---|
| Trim | M Sport | M Sport Pro |
| Price | £25,500 | £30,400 |
| Monthly | £452.66 | £552.93 |
| APR | 11.9% | 11.9% |

**`<title>`:**
```
2022 BMW iX3 M Sport Pro | £30,400 | Dan Sells Cars
```
(50 chars ✓)

**Meta description:**
```
Grey BMW iX3 M Sport Pro, in stock at Hedin BMW Sidcup. £30,400 or from £552.93/month. Electric SUV, automatic, 11.9% APR representative.
```
(141 chars ✓)

**Representative example:**
```
47 monthly payments of £552.93. Cash price £30,000. Customer deposit £1,800.00.
Total amount of credit £28,200.00. Optional final payment £11,410.89.
Total amount payable £39,198.60. Duration 48 months.
11.9% APR representative.
Lender BMW Group Financial Services.
Finance subject to status, 18+, UK residents.
```

---

## Example 3 — Car with no finance quote (reg: LS66NKM)

**Source data:** `stock.json cars["LS66NKM"]` — `finance` field is `null`

**Rules applied:**
- No monthly figure in `<title>` or meta description
- No finance section on page
- No representative example
- No FCA broker line (not needed without finance mention)

**`<title>`:**
```
2017 BMW X1 xDrive20i M Sport | £16,349 | Dan Sells Cars
```
(55 chars ✓)

**Meta description:**
```
Blue BMW X1 xDrive20i M Sport, 38,000 miles. £16,349. Petrol SUV, automatic, four-wheel drive. Available now from Dan at Hedin BMW Sidcup. Ask for a finance quote.
```
(163 chars — slightly over; trim to: *"Petrol SUV, automatic. Available now from Dan at Hedin BMW Sidcup. Ask for a finance quote."* → 153 chars ✓)

**Price section:**
```
£16,349
Ask Dan for a finance quote.
```

**CTAs:** Standard three buttons (WhatsApp, Book, Enquiry) — no finance CTA.

---

## Example 4 — Sold car (hypothetical, reg: EX22OLD)

*(No sold cars in current stock.json at time of writing — this is a spec example)*

**Rules applied:**
- Sold banner shown
- No price shown
- No finance section
- No CTAs
- Spec table remains visible
- `<meta name="robots" content="noindex, follow">` added
- Canonical still points to this page (don't redirect sold cars)

**`<title>`:**
```
2022 BMW 3 Series M Sport (Sold) | Dan Sells Cars
```

**Meta description:**
```
This 2022 BMW 3 Series M Sport has been sold. Browse similar 3 Series cars available now from Dan at Hedin BMW Sidcup.
```

**`<meta name="robots" content="noindex, follow">`** — added immediately on sold status.

**Body content:**
```
⚫ This car has been sold.
Browse similar BMW 3 Series in stock →    [link to /stock.html?series=3+Series]
```

Spec table: visible (buyers often share sold pages as reference spec)

---

## OG image — what to generate

For each car page, Grok Bot needs to produce `og.jpg` at 1200×630:

1. **Source:** `stock.json images[0]` (the `-preview.jpg` CDN URL)
2. **Crop/pad:** Fit the car photo to 1200×630 — letterbox with white or brand-grey background if aspect ratio differs. Do NOT stretch.
3. **Text overlay** (bottom-left band): `{year} BMW {series} {trim}` and `{price}` in white on a semi-transparent dark band
4. **Do NOT overlay** the monthly payment figure — see §3.2 of content-pack.md for FCA reason
5. **Output:** JPEG, quality 82, < 300 KB
6. **Fallback:** If no CDN image available, use `dan.jpg` with the text overlay

**Suggested Cloudflare Workers / sharp pipeline:**
```
sharp(input)
  .resize(1200, 630, { fit: 'contain', background: '#1a1a1a' })
  .composite([{ input: textSvgBuffer, gravity: 'southwest' }])
  .jpeg({ quality: 82 })
  .toBuffer()
```

---

*Sources: `lookup/stock.json` (live data, 2 Dec 2026), `automation/car-details.json`, `automation/car-descriptions.json`, `finder/README.md`, `MBG.html`*
