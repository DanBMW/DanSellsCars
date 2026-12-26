# Per-car page examples — One World pre-work (P5)

_Annotated HTML examples for Grok to use as a reference template._  
_Data is real (from `std-stock.json` + `car-details.json`), rendered for illustration. No production files modified._

---

## Example 1: Live used car with finance

**Car:** 2022 BMW iX3 M Sport, Grey, 35,326 miles  
**Reg:** AV72YEK  
**Price:** £25,500  
**Finance:** £452.66/mo, 11.9% APR, BMW Select (PCP), 48 months

---

```html
<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>

<!-- SEO -->
<title>2022 BMW iX3 M Sport – Grey – 35,326 miles – Dan Sells</title>
<meta name="description" content="2022 BMW iX3 M Sport in Grey with 35,326 miles. Priced at £25,500. Representative example: £452.66 a month on PCP. Available from Dan Sells BMW, Sidcup."/>
<link rel="canonical" href="https://dan-sells.co.uk/cars/AV72YEK/"/>

<!-- Open Graph -->
<meta property="og:title" content="2022 BMW iX3 M Sport – Grey – 35,326 miles – Dan Sells"/>
<meta property="og:description" content="2022 BMW iX3 M Sport in Grey with 35,326 miles. £25,500 or from £452.66/mo. Available from Dan Sells BMW, Sidcup."/>
<meta property="og:image" content="https://cdne-cdn-prod-polaris-prod.azureedge.net/[UUID]/1.jpg"/>
<meta property="og:url" content="https://dan-sells.co.uk/cars/AV72YEK/"/>
<meta property="og:type" content="product"/>

<!-- Performance -->
<link rel="preload" as="image" href="https://cdne-cdn-prod-polaris-prod.azureedge.net/[UUID]/1.jpg"/>
<link rel="icon" type="image/svg+xml" href="../../favicon.svg"/>

<!-- Shared CSS (from main site, not per-car) -->
<link rel="stylesheet" href="../../assets/main.css"/>

<!-- Schema.org JSON-LD -->
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Vehicle",
  "name": "2022 BMW iX3 M Sport",
  "description": "This 2022 BMW iX3 M Sport in Grey is a premium electric SUV with just 35,326 miles...",
  "vehicleModelDate": "2022",
  "mileageFromOdometer": {"@type": "QuantitativeValue", "value": 35326, "unitCode": "SMI"},
  "fuelType": "Electric",
  "color": "Grey",
  "bodyType": "SUV",
  "numberOfDoors": 5,
  "offers": {
    "@type": "Offer",
    "price": "25500",
    "priceCurrency": "GBP",
    "availability": "https://schema.org/InStock",
    "url": "https://dan-sells.co.uk/cars/AV72YEK/"
  },
  "image": "https://cdne-cdn-prod-polaris-prod.azureedge.net/[UUID]/1.jpg",
  "brand": {"@type": "Brand", "name": "BMW"},
  "seller": {
    "@type": "AutoDealer",
    "name": "Dan Sells BMW",
    "address": {"@type": "PostalAddress", "addressLocality": "Sidcup", "addressCountry": "GB"}
  }
}
</script>
</head>

<body>
<!-- partials/header.html injected by build.js -->
<!--#include file="../../partials/header.html"-->

<nav aria-label="Breadcrumb" class="breadcrumb">
  <ol>
    <li><a href="/">Dan Sells</a></li>
    <li><a href="/finder/">Used BMWs</a></li>
    <li><a href="/finder/?series=X3">X3</a></li>
    <li aria-current="page">iX3 M Sport, 2022</li>
  </ol>
</nav>

<main>

  <!-- === GALLERY === -->
  <section class="car-gallery" aria-label="Photos of this car">
    <ul role="list" class="gallery-list">
      <!-- First image: eager load -->
      <li role="listitem">
        <img src="https://cdne-cdn-prod-polaris-prod.azureedge.net/[UUID]/1.jpg"
             alt="2022 BMW iX3 M Sport photo 1"
             fetchpriority="high"
             width="800" height="600"/>
      </li>
      <!-- Subsequent images: lazy -->
      <li role="listitem">
        <img src="https://cdne-cdn-prod-polaris-prod.azureedge.net/[UUID]/2.jpg"
             alt="2022 BMW iX3 M Sport photo 2"
             loading="lazy" decoding="async"
             width="800" height="600"/>
      </li>
      <!-- … up to 12 images … -->
    </ul>
  </section>

  <!-- === HEADLINE === -->
  <section class="car-headline">
    <h1>2022 BMW iX3 M Sport</h1>
    <p class="car-meta">Grey · 35,326 miles · Automatic · Electric</p>

    <div class="car-price">
      <strong class="price-main">£25,500</strong>
      <span class="price-monthly">
        or from <strong>£452.66</strong> a month
        <small>(PCP, subject to status — <a href="#finance-example">see representative example</a>)</small>
      </span>
    </div>

    <div class="car-ctas">
      <a class="btn btn-primary"
         href="https://wa.me/447827138197?text=Hi+Dan%2C+I%27m+interested+in+the+iX3+M+Sport+%28AV72YEK%29"
         target="_blank" rel="noopener">
        WhatsApp Dan
      </a>
      <a class="btn btn-secondary" href="tel:+447827138197">Book a call</a>
      <a class="btn btn-ghost" href="/finder/?series=X3">More X3 cars</a>
    </div>
  </section>

  <!-- === KEY FACTS === -->
  <section class="car-facts">
    <h2>Key facts</h2>
    <dl class="facts-grid">
      <div><dt>Year</dt><dd>2022</dd></div>
      <div><dt>Mileage</dt><dd>35,326 miles</dd></div>
      <div><dt>Fuel</dt><dd>Electric</dd></div>
      <div><dt>Electric range</dt><dd>62 miles (WLTP)</dd></div>
      <div><dt>Gearbox</dt><dd>Automatic</dd></div>
      <div><dt>Body style</dt><dd>SUV</dd></div>
      <div><dt>Colour</dt><dd>Grey</dd></div>
      <div><dt>Power</dt><dd>190bhp</dd></div>
      <div><dt>Seats</dt><dd>5</dd></div>
      <div><dt>Drive</dt><dd>Rear-wheel drive</dd></div>
      <div><dt>Boot</dt><dd>583 litres</dd></div>
      <div><dt>Weight</dt><dd>1,960 kg</dd></div>
      <div><dt>First registered</dt><dd>December 2025</dd></div>
      <div><dt>Trim</dt><dd>M Sport</dd></div>
      <div><dt>Doors</dt><dd>5</dd></div>
      <!-- CO₂ omitted — this is a pure EV -->
    </dl>
  </section>

  <!-- === AI DESCRIPTION === -->
  <section class="car-description">
    <h2>About this car</h2>
    <p>This 2022 BMW iX3 M Sport is a remarkable find, boasting an incredibly low mileage
       and having been meticulously maintained. With its striking Grey exterior and premium
       M Sport specification, this electric SUV offers a thrilling yet refined driving
       experience. The iX3's smooth, instant torque delivery makes it effortless around
       town and relaxed on longer runs.</p>
    <!-- Source: automation/car-descriptions.json[listing_id].text -->
  </section>

  <!-- === EQUIPMENT === -->
  <section class="car-equipment">
    <h2>Standard equipment and options</h2>
    <ul class="equipment-grid" aria-label="Equipment list">
      <li>21&quot; 741 M Y-spoke Bi-colour Alloy Wheels</li>
      <li>AC Fast Charge preparation</li>
      <li>Active Guard Plus</li>
      <li>Adaptive LED headlights</li>
      <li>Comfort Access</li>
      <li>Driving Assistant Professional</li>
      <li>Harman Kardon surround sound</li>
      <li>Heated front seats</li>
      <li>Live Cockpit Professional</li>
      <li>M Sport brakes</li>
      <li>Parking Assistant Professional</li>
      <li>Reversing camera</li>
      <!-- Full list from car-details.equipment[] — no truncation -->
    </ul>
  </section>

  <!-- === FINANCE REPRESENTATIVE EXAMPLE === -->
  <!-- REQUIRED by FCA whenever a monthly figure is shown. -->
  <section class="finance-example" id="finance-example" aria-label="Finance representative example">
    <h2>Finance representative example</h2>
    <!-- field: std-stock.json[reg].finance.representative_example -->
    <p class="finance-rep-example">
      47 monthly payments of £452.66. Cash price £25,500. Customer deposit £1,800.00.
      Total amount of credit £23,700.00. Optional final payment £10,303.83.
      Total amount payable £33,378.85. Duration 48 months. 8,000 miles a year,
      5.93p per excess mile. 11.9% APR representative.
      Lender BMW Group Financial Services. Finance subject to status, 18+, UK residents.
    </p>
    <!-- field: std-stock.json[reg].finance.legal -->
    <details class="finance-legal">
      <summary>Full finance terms</summary>
      <p>Finance quote is for a BMW Select agreement for the iX3 M Sport shown, with a
         mileage of 35,326 miles and a contract mileage of 32,000 miles and excess mileage
         charge of 5.93p per mile. Applies to a vehicle purchased between 01/12/2026 and
         14/12/2026 (subject to availability). Optional final payment not payable if you
         opt to return the vehicle at the end of the agreement (vehicle condition, excess
         mileage and other charges may be payable). Quote is valid for 30 days or until
         the end of the campaign period whichever comes first and may be amended or
         withdrawn by us at any time. All finance is subject to applicant status and is
         available to UK residents 18 or over. Your retailer introduces customers to a
         small number of lenders, including BMW Financial Services.</p>
    </details>
  </section>

  <!-- === SIMILAR CARS CTA === -->
  <section class="similar-cars">
    <h2>More X3 cars</h2>
    <p>See other X3 models in Dan's current stock, ranked to match your requirements.</p>
    <a class="btn btn-primary" href="/finder/?series=X3">Browse X3 cars on Finder →</a>
  </section>

  <!-- === BOTTOM CTA === -->
  <section class="contact-footer">
    <h2>Interested in this car?</h2>
    <div class="car-ctas">
      <a class="btn btn-primary"
         href="https://wa.me/447827138197?text=Hi+Dan%2C+I%27m+interested+in+the+iX3+M+Sport+%28AV72YEK%29"
         target="_blank" rel="noopener">
        WhatsApp Dan
      </a>
      <a class="btn btn-secondary" href="tel:+447827138197">Book a call</a>
    </div>
    <address class="dealer-address">
      Dan Sells BMW · Sidcup, London DA14 ·
      <a href="tel:+447827138197">07827 138197</a> ·
      Authorised and regulated by the Financial Conduct Authority
    </address>
  </section>

</main>

<!-- partials/footer.html injected by build.js -->
<!--#include file="../../partials/footer.html"-->

</body>
</html>
```

---

## Example 2: Sold car (within 90 days)

**Car:** A previously listed car that has sold.  
**Difference from live page:** Sold banner, no price, no CTAs, SEO kept for 90 days.

```html
<!-- Only the changed sections shown -->

<head>
<!-- No noindex here — page stays indexable for 90 days -->
<title>2022 BMW iX3 M Sport – Grey – Sold – Dan Sells</title>
<meta name="description" content="This 2022 BMW iX3 M Sport in Grey has sold. Browse similar X3 cars available now from Dan Sells BMW, Sidcup."/>
<!-- canonical, og: tags stay -->
</head>

<body>

<!-- === SOLD BANNER (replaces gallery headline) === -->
<div class="sold-banner" role="alert">
  <strong>This car has sold.</strong>
  We may have similar cars available —
  <a href="/finder/?series=X3">see all X3 cars</a>
</div>

<!-- Gallery: shown but greyed out / overlaid with "SOLD" -->
<section class="car-gallery car-gallery--sold" aria-label="Photos of this car (sold)">
  <!-- Same gallery markup, with CSS overlay showing SOLD -->
</section>

<!-- Headline: replace price -->
<section class="car-headline">
  <h1>2022 BMW iX3 M Sport <span class="sold-label">Sold</span></h1>
  <p class="car-meta">Grey · 35,326 miles · Automatic · Electric</p>
  <!-- No price, no monthly payment, no CTAs -->
  <a class="btn btn-primary" href="/finder/?series=X3">Browse X3 cars →</a>
</section>

<!-- Key facts, description, equipment: shown as-was (from sold-archive.json) -->
<!-- Finance section: OMIT entirely on sold pages -->
<!-- Similar cars CTA: shown -->
```

---

## Example 3: Sold car (beyond 90 days — noindex + redirect)

```html
<head>
<!-- Noindex after 90 days -->
<meta name="robots" content="noindex, nofollow"/>
<!-- Redirect to Finder filtered for the same series -->
<meta http-equiv="refresh" content="5; url=/finder/?series=X3"/>
<title>BMW iX3 – Dan Sells</title>
</head>

<body>
<p>This car is no longer available. Redirecting to available X3 cars in 5 seconds…</p>
<a href="/finder/?series=X3">Click here if you are not redirected</a>
</body>
```

---

## Notes on image URLs

Gallery images in `automation/car-details.json[listing_id].images[]` are UUID strings.  
The full URL pattern to use:

```
https://cdne-cdn-prod-polaris-prod.azureedge.net/{UUID}/1.jpg
```

**Dan needs to confirm this is stable** (Q-P5-3 in `car-page-content-pack.md`).  
The `car.image` field in `std-stock.json` already has a full URL and can be used as a fallback.

---

## Notes on the `drive` field humanisation

The `drive` field in `std-stock.json` has camelCase values. Humanise as follows:

| Raw value | Display |
|-----------|---------|
| `RearWheel` | `Rear-wheel drive` |
| `FrontWheel` | `Front-wheel drive` |
| `AWD` | `All-wheel drive` |
| `xDrive` | `All-wheel drive (xDrive)` |
| `4WD` | `Four-wheel drive` |

---

_Last updated: 2 December 2026 by Claude (pre-work P5). No files in section 2.2 of the brief were modified._
