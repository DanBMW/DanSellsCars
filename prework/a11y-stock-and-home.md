# P7 – Accessibility Fix List: stock.html & index.html

**Status:** Pre-work research — static analysis only. Grok to implement fixes.  
**Branch:** `claude/prework-p7-to-p14`  
**Date:** 2026-12-02  
**Analyst:** Claude (static code review; no live Lighthouse/axe-core run — see P8 for Lighthouse)

---

## Scope

| Page | URL | File |
|---|---|---|
| Home | `dansellscars.co.uk/` | `index.html` |
| Stock list | `dansellscars.co.uk/stock.html` | `stock.html` |

Both files are on the `main` branch protected list. All fixes are for Grok to implement during the One World build week. This document is the brief.

---

## Summary Table

| # | Page | Severity | Category | Issue |
|---|---|---|---|---|
| A1 | Both | High | Heading order | Footer h2 → h4 (skips h3), then h3 reversal |
| A2 | Both | Medium | Navigation | No skip-to-content link |
| A3 | Both | Low | Language | `lang="en"` → should be `lang="en-GB"` |
| A4 | stock.html | High | Form | Filter facet groups have no `<fieldset>/<legend>` |
| A5 | index.html | Medium | Live regions | Form success state ("Thanks") has no `aria-live` announcement |
| A6 | index.html | Low | Heading | "Thanks" h2 stays in DOM when hidden — should be `aria-hidden` or removed |

**Severity key:**  
- **High** = WCAG 2.2 AA failure, would fail an automated audit  
- **Medium** = best-practice issue, degrades screen reader UX significantly  
- **Low** = minor, cosmetic or regional preference  

---

## A1 — Footer heading order skip and reversal (Both pages)

**WCAG criterion:** 1.3.1 Info and Relationships (Level A) / 2.4.6 Headings and Labels (Level AA)

### What is wrong

The footer is shared between index.html and stock.html. Its static heading sequence is:

```
h2  "One conversation, whenever you are ready."
  h4  "Find your way"          ← SKIP: jumps from h2 to h4, skipping h3
  h4  "More"
h3  "Send me a message"        ← REVERSAL: steps back up from h4 to h3
h3  "Request a callback"
h3  "Legal & Financial Information"
  h4  "Website Independence"
  h4  "Credit Broking: Important Information"
  h4  "No Financial Advice"
  h4  "Information Collection & Use"
  h4  "General"
```

Two violations:
1. Jump from `h2` to `h4` (level 4 without a level 3 parent) in the footer nav columns.
2. After the h4 nav columns, `h3` appears — heading level goes backwards.

### Fix

Restructure the footer headings so each level is nested correctly:

```
h2  "One conversation, whenever you are ready."
  h3  "Find your way"          ← was h4
  h3  "More"                   ← was h4
h2  [contact section — currently missing a heading]
  h3  "Send me a message"      ← stays h3 (promoted to child of a new h2)
  h3  "Request a callback"
h2  "Legal & Financial Information"  ← was h3; promote to h2 to avoid reversal
  h3  "Website Independence"   ← was h4
  h3  "Credit Broking: Important Information"
  h3  "No Financial Advice"
  h3  "Information Collection & Use"
  h3  "General"
```

Alternatively keep all footer headings visually styled the same (they all look like small caps) and just change the semantic tag. The visual style is in CSS so only the HTML tag needs to change.

**Affects:** The shared footer partial — fix once, applies to both pages (and all other pages that use the same footer).

---

## A2 — No skip-to-content link (Both pages)

**WCAG criterion:** 2.4.1 Bypass Blocks (Level A)

### What is wrong

Neither page has a "skip to main content" link. Keyboard-only and screen reader users must tab through the entire navigation header on every page load before reaching the main content.

stock.html has a skip-related JS function (`rowsFor(skip, …)`) but no skip link in the HTML.

### Fix

Add a visually-hidden, focus-visible skip link as the **first element inside `<body>`** on both pages (and all other pages in the new build):

```html
<a href="#main-content" class="skip-link">Skip to main content</a>
```

The `<main>` element (already present on both pages as a semantic landmark) should have:

```html
<main id="main-content" tabindex="-1">
```

The `tabindex="-1"` is required so programmatic focus (from clicking the skip link) works in Safari.

CSS (add to shared stylesheet):

```css
.skip-link {
  position: absolute;
  transform: translateY(-100%);
  left: 1rem;
  top: 1rem;
  padding: 0.5em 1em;
  background: var(--brand, #000);
  color: #fff;
  border-radius: 4px;
  font-weight: 600;
  z-index: 9999;
  transition: transform 0.1s;
}
.skip-link:focus {
  transform: translateY(0);
}
```

---

## A3 — `lang="en"` should be `lang="en-GB"` (Both pages)

**WCAG criterion:** 3.1.1 Language of Page (Level A) — technically passes with `en`, but `en-GB` is more accurate for screen reader pronunciation and British English spell-check.

### What is wrong

```html
<html lang="en">
```

The site uses British English throughout (£, "colour", "authorised", etc.). Screen readers will apply US English pronunciation rules with `lang="en"`.

### Fix

```html
<html lang="en-GB">
```

Applies to every HTML page in the build, ideally set in the layout template.

---

## A4 — Filter facets not in `<fieldset>/<legend>` (stock.html only)

**WCAG criterion:** 1.3.1 Info and Relationships (Level A)

### What is wrong

The stock list filter panel groups related choices (e.g. body style, fuel type, series, price range) under a visual `<p class="sl-facet-h">` heading, but each group of filter chips is NOT wrapped in a `<fieldset>` with a matching `<legend>`.

Without `<fieldset>/<legend>`, screen readers announce each chip as an isolated button with no group context. A user hears "Coupe" with no indication it means "body style: Coupe".

The filter chips use `aria-pressed="true/false"` correctly for toggle state — the grouping is the missing piece.

### Fix

Wrap each filter group in a `<fieldset>` and replace the `<p class="sl-facet-h">` with a `<legend>`:

**Before (current pattern):**
```html
<div class="sl-facet">
  <p class="sl-facet-h">Body</p>
  <div class="sl-chips">
    <button class="sl-chip" aria-pressed="false">Coupe</button>
    <button class="sl-chip" aria-pressed="false">Estate</button>
    …
  </div>
</div>
```

**After (fix):**
```html
<fieldset class="sl-facet">
  <legend class="sl-facet-h">Body</legend>
  <div class="sl-chips">
    <button class="sl-chip" aria-pressed="false">Coupe</button>
    <button class="sl-chip" aria-pressed="false">Estate</button>
    …
  </div>
</fieldset>
```

CSS: `fieldset { border: none; padding: 0; margin: 0; }` to avoid default browser fieldset styling. The existing `.sl-facet` styles apply normally to the fieldset element.

**Affects:** All filter facets in `stock.html` (body, fuel type, series, transmission, price, mileage, age, colour). The filter panel appears to be generated by `home-quick.js` — the template that renders each facet group needs this change.

**Note:** The sort `<select>` already has a correctly associated `<label for="slSort">` — no change needed there.

---

## A5 — Form success state has no `aria-live` announcement (index.html only)

**WCAG criterion:** 4.1.3 Status Messages (Level AA)

### What is wrong

The homepage enquiry form swaps the form UI for a "Thanks. I'll be in touch shortly." success message via JavaScript (class toggle or display change). The success `<h2>` is in the DOM at page load but hidden; when the form submits successfully it becomes visible.

Screen readers do not automatically announce content that becomes visible via CSS change unless it is inside an `aria-live` region or focus is explicitly moved to it.

### Fix

Option A — wrap the success state in an `aria-live` region:

```html
<div aria-live="polite" aria-atomic="true">
  <h2 class="hq-success" hidden>Thanks. I'll be in touch shortly.</h2>
  <p class="hq-success-sub" hidden>…</p>
</div>
```

Use the HTML `hidden` attribute (not CSS `display:none`) so toggling it via JS triggers the live region. Remove `hidden` on success; JS: `el.removeAttribute('hidden')`.

Option B — move focus to the success heading:

```js
successHeading.removeAttribute('hidden');
successHeading.setAttribute('tabindex', '-1');
successHeading.focus();
```

Option A is simpler and doesn't require JS focus management. Either is WCAG-compliant; Option A is preferred.

---

## A6 — Hidden "Thanks" h2 stays in heading tree when form is visible (index.html only)

**WCAG criterion:** 2.4.6 Headings and Labels (Level AA) — minor

### What is wrong

The success state `<h2>` is in the DOM at all times (hidden via CSS). When the form is showing, this invisible h2 still appears in screen reader heading navigation (jump-to-headings list), creating a phantom heading before "Three easy steps."

### Fix

Add `aria-hidden="true"` to the success state container when it is not active, and remove it when activated:

```js
// On form submit success:
successContainer.removeAttribute('aria-hidden');
successContainer.removeAttribute('hidden');

// On page load / form reset:
successContainer.setAttribute('aria-hidden', 'true');
```

Or use Option B from A5 above (focus management) — moving focus into the success block makes it contextually clear and avoids the phantom heading.

---

## Positive findings — do not change

The following are correctly implemented and should be preserved in the new build:

| Item | Detail |
|---|---|
| Filter chip toggle state | `aria-pressed="true/false"` on all chips — correct |
| Sort dropdown | `<select id="slSort">` paired with `<label for="slSort">` — correct |
| Filter modal | `role="dialog" aria-modal="true"` with 3 internal focus-trap references — correct |
| Stock list live region | `aria-live="polite"` on result count — correct |
| Touch target sizes | 44px min-height on interactive elements — meets WCAG 2.5.5 |
| Images | All `<img>` tags have alt text — no violations |
| Icon buttons | No icon-only buttons without accessible labels found |
| Representative example | Finance rep example present in stock list — FCA compliant position |
| Semantic HTML5 | `<header>`, `<main>`, `<footer>`, `<nav>`, `<section>` used throughout — good |
| `tabindex="-1"` inputs | Used for multi-step form flow (intentional, correct) |

---

## Recommended implementation order for Grok

1. **A3** (lang) — global template, 1-line change, affects every page, do first
2. **A2** (skip link) — add to shared layout/partial, affects every page
3. **A1** (heading order) — fix shared footer partial, affects all pages at once
4. **A4** (fieldset) — stock.html filter panel JS template
5. **A5 + A6** (live region) — homepage form JS and HTML

---

## Notes for Grok

- The footer is shared across all pages. Fix heading levels in the footer partial/template once.
- The filter panel appears to be JS-rendered (home-quick.js). The fix is in the JS template string that generates each facet group, not in static HTML.
- Do NOT use `role="heading" aria-level="N"` as a workaround — use native `<hN>` elements.
- The existing visual styling uses CSS class names for heading appearance, so changing the HTML tag does not break the visual design.
- axe-core rules that will fire against the current code: `heading-order`, `bypass`, `html-has-lang` (passes but GB-specific), `region` (may flag unlabelled sections).

---

*This document was produced by static code analysis of `git show origin/main:stock.html` and `git show origin/main:index.html`. A live axe-core run against the deployed site may surface additional issues. See `prework/performance-baseline.md` (P8) for Lighthouse scores.*
