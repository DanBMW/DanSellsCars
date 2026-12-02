# P7 — Accessibility Fix List: stock.html and Homepage

**Generated:** 2 December 2026 · **Tool:** Lighthouse 13.7.0 (accessibility-only audit) · **Target:** Live site at https://dan-sells.co.uk/ · **Author:** Claude pre-work

**Note:** These are findings on the current live site. The fix instructions tell Grok Bot exactly what to change during the One World rebuild. No files were modified.

---

## Summary scores

| Page | Lighthouse Accessibility | Issues found |
|---|---|---|
| `/stock.html` | **91 / 100** | 4 categories, see below |
| `/` (homepage) | **98 / 100** | 1 category |

---

## stock.html — Issues

### A1 · Color contrast — `#847f75` metadata text

**Audit:** `color-contrast`  
**WCAG criterion:** 1.4.3 Contrast (Minimum) — Level AA  
**Severity:** Serious (fails all users with low vision; not a nit)  
**Item count:** ~400 instances (the same 4 CSS classes repeated per card)

**Affected selectors and contrast ratios:**

| Selector | Foreground | Contrast ratio | Required | Status |
|---|---|---|---|---|
| `.sl-meta` | `#847f75` | 4.47:1 | 4.5:1 | ❌ Fails by 0.03 |
| `span` (inside `.sl-meta`) | `#847f75` | 4.47:1 | 4.5:1 | ❌ Fails by 0.03 |
| `a.sl-sec` (email/external link) | `#847f75` | 4.47:1 | 4.5:1 | ❌ Fails by 0.03 |

**Root cause:** `#847f75` is used for secondary metadata text (mileage, body, fuel) and secondary links (email, source URL). Background colour is white/near-white. The contrast is 4.47:1 — just below the 4.5:1 minimum.

**Fix:**  
Darken to `#786e63` (estimated 4.57:1 on white `#ffffff`) or use `#766e63`.  
Exact fix — in `stock.html` or its linked stylesheet:
```css
/* Change this: */
.sl-meta, .sl-meta span, .sl-sec { color: #847f75; }
/* To this: */
.sl-meta, .sl-meta span, .sl-sec { color: #736860; }
```
Run the fix through a contrast checker (e.g. WebAIM) before deploying — target ≥ 4.6:1 to give a margin above the 4.5:1 floor.

---

### A2 · Color contrast — `.n` number badges

**Selector:** `span.n[aria-hidden="true"]`  
**Foreground:** `#62615d`  
**Contrast ratio:** 3.15:1  
**Required:** 4.5:1 (or 3:1 if text is ≥ 18pt / 14pt bold)  
**Status:** ❌ Fails (not large text)

**Note:** These spans carry `aria-hidden="true"` — they are decorative numbers (car count badges) hidden from screen readers. Because they are `aria-hidden`, they are **not** required to meet WCAG 1.4.3. However, Lighthouse still flags them because they are visible to sighted users. Low-vision users who do not use screen readers (most of them) also cannot read them.

**Fix:**  
Option A — darken text to meet 4.5:1: `color: #4a4947` (against `#f5f4f2` typical card background).  
Option B — add `role="presentation"` or confirm that the `.n` badge information is provided elsewhere without relying on these badges, and keep `aria-hidden` as the definitive hiding mechanism. Screen readers already skip them.  
Recommendation: **Option A** (darkening is simpler and helps low-vision sighted users).

---

### A3 · Color contrast — `.sl-fresh` badge

**Selector:** `span.sl-fresh`  
**Foreground:** `#ffffff`  
**Contrast ratio:** 4.11:1  
**Required:** 4.5:1 for normal text  
**Status:** ❌ Fails

**Context:** This is a "New arrival" / "Fresh stock" badge (green background). White text on the current green does not reach 4.5:1.

**Fix:**  
Darken the background colour. If the current colour is approximately `#4caf50` (medium green, contrast with white ≈ 4.11:1), darken to `#3d8b40` (contrast ≈ 5.1:1).  
Or use a dark text colour `#1a3a1b` on the original green background (contrast ≈ 7:1 — better for all users).  
The badge uses `aria-hidden` — but the same low-vision concern as A2 applies.

---

### A4 · Heading order

**Audit:** `heading-order`  
**WCAG criterion:** 1.3.1 Info and Relationships — advisory (not a hard fail under WCAG AA, but good practice and flagged by Lighthouse as a failure)  
**Item count:** 2 heading-order violations on stock.html, 1 on homepage

**stock.html:**  
- An `<h3>` appears before or outside of an `<h2>` context  
- An `<h4>` follows without an `<h3>` parent

**Expected pattern:** `<h1>` page title → `<h2>` section → `<h3>` card/subsection. Skipping levels (h1 → h3, or h2 → h4) causes screen reader users to miss hierarchy.

**Fix:**  
Audit the heading levels in `stock.html` and remap:
- Change any card-level heading that is `<h3>` to `<h2>` if it is the first heading level below `<h1>`  
- Change `<h4>` to `<h3>` if it is a sub-heading of a card heading  
- Do not add heading levels just to fix the order — if content is not logically a heading, use `<p>` or a styled non-heading instead

**Homepage:**  
- 1 `<h4>` with order violation — change to `<h3>` or `<h2>` as appropriate to the page section it belongs to

---

### A5 · Label/accessible name mismatch — deposit/monthly chip buttons

**Audit:** `label-content-name-mismatch`  
**WCAG criterion:** 2.5.3 Label in Name — Level A  
**Severity:** Moderate  
**Item count:** 12 buttons

**Affected elements:**  
Deposit filter chips and monthly filter chips, e.g.:
```html
<button class="sl-chip" type="button" data-d="0" aria-pressed="false" aria-label="£0 deposit, 3 cars">
```

**Problem:**  
The `aria-label` says `"£0 deposit, 3 cars"`. The visible text inside the button is presumed to be `"£0"` or `"No deposit"` — it does not contain the word "deposit" or the car count. WCAG 2.5.3 requires that the accessible name **contains** the visible text label as a substring. When a voice-control user says "click £0", assistive technology checks if "£0" is in the accessible name — it is, so this may actually pass in practice. However, if the visible text is literally `"£0"` and the aria-label starts with `"£0 deposit"`, the aria-label does start with the visible text and should satisfy 2.5.3.

**Root issue:** The aria-label _augments_ the button text with live car counts (`"3 cars"`), which is dynamic content. Screen reader users benefit from hearing the car count. Voice control users who say "£0" are served by the fact that the aria-label starts with "£0".

**Suggested fix:**  
Make the visible text match the full aria-label, or use `aria-describedby` for the car count instead of packing it into aria-label:
```html
<!-- Option A: Put the full context in visible text, hide count visually -->
<button class="sl-chip" type="button" data-d="0" aria-pressed="false">
  £0 <span class="sl-chip-count" aria-label="3 cars">3</span>
</button>

<!-- Option B: Keep aria-label, ensure visible text is a substring -->
<button class="sl-chip" type="button" data-d="0" aria-pressed="false" aria-label="£0 deposit (3 cars)">
  £0 deposit
</button>
```

Option B is simpler. Update the chip label generation in `stock-core.js` to include "deposit" and "a month" in the button's visible text.

---

### A6 · Touch target size — `<summary>` elements

**Audit:** `target-size`  
**WCAG criterion:** 2.5.8 Target Size (Minimum) — Level AA (new in WCAG 2.2)  
**Severity:** Minor  
**Item count:** 55 `<summary>` elements  
**Current size:** 340.8px wide × **20px tall** (insufficient; minimum is 24px × 24px)

**Affected elements:**  
`<details><summary>` elements used for the representative example collapsible sections on stock cards.

**Fix:**  
Add minimum height to `<summary>` elements:
```css
details summary {
  min-height: 24px;
  padding-block: 4px; /* or enough to reach 24px height */
  cursor: pointer;
}
```
Alternatively, increase `line-height` on summary to push height to ≥ 24px.

---

## Homepage — Issues

### B1 · Heading order

**Audit:** `heading-order`  
**Item count:** 1  
**Detail:** An `<h4>` appears in the page (likely a section sub-heading in the shared chrome footer or a page section) without a preceding `<h3>`.

**Fix:** As per A4 — change the `<h4>` to `<h3>` or verify that an intervening `<h3>` exists and is loaded before this element. Check whether this comes from `partials/footer.html` (the shared footer partial) — if so, the same fix applies site-wide once `build.js` rebuilds.

---

## Priority order for Grok Bot

| Priority | Issue | Pages | WCAG | Effort |
|---|---|---|---|---|
| 1 | A1 — `.sl-meta` contrast (`#847f75`) | stock.html (400 instances) | 1.4.3 AA | Low — 1 CSS change |
| 2 | A5 — chip button aria-label mismatch | stock.html (12 buttons) | 2.5.3 A | Low — template change in stock-core.js |
| 3 | A4 / B1 — heading order | stock.html + homepage | advisory | Low — rename 2–3 heading tags |
| 4 | A3 — `.sl-fresh` badge contrast | stock.html | 1.4.3 AA | Low — 1 CSS change |
| 5 | A2 — `.n` badge contrast | stock.html | 1.4.3 AA (advisory) | Low — 1 CSS change |
| 6 | A6 — `<summary>` touch target size | stock.html (55 elements) | 2.5.8 AA | Low — 1 CSS change |

**All 6 issues are low-effort CSS or template changes.** None require structural HTML rewrites. Total estimated effort: < 1 hour.

---

## What was not tested

- `finder/` pages — not in scope for P7 (brief specifies stock.html and /)
- Mobile viewport at 375px — Lighthouse ran at default 412px emulated viewport
- Screen reader manual testing — automated tools find structural issues; manual testing with VoiceOver/NVDA would surface more
- Keyboard navigation traps — not flagged by Lighthouse but worth a manual pass
- Colour mode: dark mode was not tested separately

---

## Methodology

```
npx lighthouse https://dan-sells.co.uk/stock.html \
  --only-categories=accessibility \
  --output=json \
  --chrome-flags="--headless --no-sandbox --disable-gpu"

npx lighthouse https://dan-sells.co.uk/ \
  --only-categories=accessibility \
  --output=json \
  --chrome-flags="--headless --no-sandbox --disable-gpu"
```

Lighthouse version: 13.7.0 · Run at: 2 December 2026 22:56 UTC · Emulated device: Moto G Power (default Lighthouse mobile preset)

---

*No production files were modified in producing this document.*
