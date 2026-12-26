# Data Dictionary — One World pre-work (P3)

_Produced by Claude, 2 December 2026. All files read from `origin/main` via `git show`; none were modified._

---

## Overview

The site uses a layered data model:

| Layer | Key | Purpose |
|-------|-----|---------|
| `lookup/stock.json` | reg (VRM) | Live used-car forecourt |
| `lookup/std-stock.json` | reg (VRM) | Same, without dealer-linkable fields (public) |
| `lookup/recent.json` | reg (VRM) | Removed cars — last 30 days |
| `lookup/new-stock-lite.json` | order_number | New/order cars |
| `lookup/new-stock-quotes.json` | VIN | Finance quotes for new cars |
| `lookup/new-offers.json` | order_number | Hand-kept headline offers |
| `automation/car-details.json` | listing_id (int string) | Technical spec + equipment + gallery images |
| `automation/car-descriptions.json` | listing_id (int string) | AI-generated description text |
| `automation/stock-arrivals.json` | (top-level metadata) | Per-car first-seen dates for forecourt and group |
| `automation/sold-archive.json` | listing_id (int string) | Sold cars — details, final finance, deposit ladder |
| `stock-support/sheet.json` | (row list) | Staff-only tactical stocklist from Q4 2026 sheet |
| Supabase: `profiles` | uuid | Supabase auth user extended profile |
| Supabase: `customers` | uuid | Customer record — preferences, PX, budget |
| Supabase: `swipes` | (customer_id, reg) | Per-car like/dislike from SwipeToDrive |
| Supabase: `purchases` | uuid | Bought-car record |
| Supabase: `alert_requests` | uuid | "Notify me when one arrives" criteria |
| Supabase: `followups` | text id | Encrypted follow-up notes (admin only) |
| Supabase: `stock_emails` | uuid | Log of "latest stock" emails sent to customers |
| Supabase: other tables | — | Supporting rate-limit and lock tables |

---

## 1. `lookup/stock.json` — Live used-car stock

**Key:** `cars.<reg>` (VRM, e.g. `HV24UZP`)  
**Top-level fields:**

| Field | Type | Description |
|-------|------|-------------|
| `generated_at` | string (ISO 8601) | When this file was last generated |
| `count` | int | Total cars in `cars` |
| `counts.forecourt` | int | Cars from the forecourt source |
| `counts.group` | int | Cars from the group source |
| `cars` | object | Map of `reg → car-object` |

**Per-car fields (`cars.<reg>`):**

| Field | Type | Description |
|-------|------|-------------|
| `reg` | string | VRM (matches the key) |
| `model` | string | Display model name, e.g. `"BMW X3 xDrive20i M Sport"` |
| `series` | string | Series slug, e.g. `"3 Series"`, `"X3"` |
| `year` | int | Registration year |
| `mileage` | string | Display mileage with commas, e.g. `"1,234 miles"` |
| `mileage_miles` | int | Mileage as plain integer |
| `colour` | string | Colour name, e.g. `"Alpine White"` |
| `fuel` | string | One of: `petrol`, `diesel`, `mhev-petrol`, `mhev-diesel`, `phev`, `electric` |
| `body` | string | One of: `suv`, `suv-coupe`, `saloon`, `estate`, `hatch`, `mpv`, `coupe`, `gran-coupe`, `convertible` |
| `gearbox` | string | e.g. `"Automatic"` |
| `drive` | string | e.g. `"AWD"`, `"RWD"` |
| `seats` | int | Number of seats |
| `doors` | int | Number of doors |
| `power` | string | Power string, e.g. `"190bhp"` |
| `trim` | string | Trim/specification level |
| `price` | string | Display price with £ and commas, e.g. `"£32,500"` |
| `price_gbp` | int | Price in pounds |
| `image` | string | URL to primary listing image |
| `images` | array\|null | List of additional image URLs; null if unavailable |
| `listing_url` | string | URL to full dealer listing page |
| `listing_id` | int | Numeric listing ID (links to `car-details.json` and `car-descriptions.json`) |
| `source` | string | Data source identifier |
| `status` | string | `"active"` for a live car |
| `removed_at` | string\|null | ISO 8601 date-time when removed; null while active |
| `available_until` | string\|null | Optional expiry date |
| `finance` | object\|null | Finance quote sub-object (see §1.1 below), or null |

### 1.1 Finance sub-object (`finance`)

| Field | Type | Description |
|-------|------|-------------|
| `annual_mileage` | int | Annual mileage allowance for the quote |
| `apr` | float | APR percentage |
| `charges` | float | Total charges for credit (£) |
| `contract_mileage` | int | Total contract mileage |
| `credit` | float | Amount of credit (£) |
| `deposit` | float | Customer deposit (£) |
| `excess_pence` | float | Excess mileage charge in pence per mile |
| `final_payment` | float | Optional final payment / balloon (£) |
| `legal` | string | FCA-required legal disclosure text |
| `lender` | string | Lender name, e.g. `"BMW Group Financial Services"` |
| `monthly` | float | Monthly payment (£) |
| `payments` | int | Number of monthly payments |
| `price` | int | Cash price used for the quote (£) |
| `product` | string | Finance product name, e.g. `"BMW Select (PCP)"` |
| `quoted_at` | string (ISO 8601) | When this quote was fetched |
| `reg` | string | VRM (duplicates the car key) |
| `term` | int | Term in months (payments + 1 for the final payment month) |
| `total_payable` | float | Total amount payable (£) |
| `valid_to` | string (ISO 8601) | Quote expiry date |
| `representative_example` | string | FCA representative example text (present on some but not all cars) |

---

## 2. `lookup/std-stock.json` — Public stock (no dealer links)

Identical structure to `stock.json` except **`listing_url` is omitted** from every car object. This is the version served to the public site. Dealer names are also cleaned.

---

## 3. `lookup/recent.json` — Removed cars (last 30 days)

**Key:** `cars.<reg>`  
**Top-level fields:** same as `stock.json` plus `keep_days: 30`.  
Per-car fields are identical to `stock.json` except:
- `status` is always `"removed"`
- `removed_at` is always set (non-null ISO 8601 date-time)
- `available_until` may be set (the car was visible until this date)
- `finance` may be null (quote may have expired before the car was removed)

---

## 4. `lookup/new-stock-lite.json` — New / order cars

**Key:** `cars[n]` (array; each item has `order_number`)  
**Top-level fields:**

| Field | Type | Description |
|-------|------|-------------|
| `generated_at` | string (ISO 8601) | When generated |
| `count` | int | Number of cars |
| `retailers` | array | `[{retailer_id, retailer_name, count, ok}]` — retailer stats |
| `finance_terms` | null | Reserved; not currently populated |
| `seeded_on` | string (date) | Date this data was first seeded |

**Per-car fields:**

| Field | Type | Description |
|-------|------|-------------|
| `order_number` | string | Order reference number (primary key) |
| `retailer_id` | string | Retailer identifier |
| `retailer_name` | string | Display retailer name |
| `series` | string | Series, e.g. `"5 Series"` |
| `range` | string | Range descriptor |
| `description` | string | Model description text |
| `fuel` | string | Fuel type (same values as used cars) |
| `transmission` | string | e.g. `"Automatic"` |
| `colour` | string | Exterior colour |
| `price_gbp` | int | On-the-road price in pounds |
| `monthly_gbp` | float | Monthly PCP payment (£) |
| `apr` | float | APR for the monthly figure |
| `image` | string | URL to primary image |
| `first_seen` | string (date) | Date first seen in this dataset |
| `on_hold` | bool | Whether the car is currently on hold |
| `lead_time_weeks_min` | int\|null | Min lead time in weeks |
| `lead_time_weeks_max` | int\|null | Max lead time in weeks |

---

## 5. `lookup/new-stock-quotes.json` — Finance quotes for new cars

**Key:** `quotes.<VIN>`  
**Top-level fields:** `generated_at`, `source`, `count`

**Per-quote fields:**

| Field | Type | Description |
|-------|------|-------------|
| `vin` | string | VIN (matches key) |
| `product` | string | Finance product name |
| `lender` | string | Lender name |
| `monthly` | float | Monthly payment (£) |
| `payments` | int | Number of payments |
| `term_months` | int | Total term in months |
| `cash_price` | float | OTR cash price (£) |
| `deposit` | int | Deposit (£) |
| `deposit_contribution` | int | Manufacturer deposit contribution (£) |
| `amount_of_credit` | float | Amount financed (£) |
| `final_payment` | float | Optional final / balloon payment (£) |
| `total_payable` | float | Total amount payable (£) |
| `charge_for_credit` | float | Total interest + fees (£) |
| `annual_mileage` | int | Annual mileage allowance |
| `excess_pence` | float | Excess mileage charge (pence per mile) |
| `apr` | float | APR |
| `valid_to` | string (ISO 8601) | Quote expiry |
| `quoted_at` | string (ISO 8601) | When fetched |
| `fetched_at` | string (ISO 8601) | When stored locally |

---

## 6. `lookup/new-offers.json` — Hand-kept headline offers

**Key:** `offers[n].order_number` (array)  
**Top-level fields:** `_readme` (notes), `updated_at`, `checked_against`, `legal`

**Per-offer fields:**

| Field | Type | Description |
|-------|------|-------------|
| `order_number` | string | Order reference (links to `new-stock-lite.json`) |
| `active` | bool | Whether this offer is currently active |
| `model` | string | Display model name |
| `colour` | string | Exterior colour |
| `location` | string | Retailer location |
| `badge` | string\|null | Promotional badge text |
| `label` | string\|null | Label text for the card |
| `product` | string | Finance product |
| `monthly` | float | Monthly payment (£) |
| `payments` | int | Number of payments |
| `term_months` | int | Term in months |
| `customer_deposit` | float | Customer deposit (£) |
| `deposit_contribution` | float | Manufacturer deposit contribution (£) |
| `deposit_contribution_label` | string | Display label for the contribution |
| `cash_price` | float | Cash price (£) |
| `recommended_otr` | float | Recommended OTR price (£) |
| `saving` | float | Saving vs. recommended OTR (£) |
| `retailer_contribution` | float | Retailer contribution to price (£) |
| `annual_mileage` | int | Annual mileage allowance |
| `excess_pence` | float | Excess mileage charge (pence per mile) |
| `apr` | float\|null | APR |
| `total_payable` | float | Total amount payable (£) |
| `amount_of_credit` | float\|null | Amount of credit (£) |
| `final_payment` | float\|null | Final / balloon payment (£) |
| `charge_for_credit` | float\|null | Total cost of credit (£) |
| `image` | string | URL to primary image |
| `image_alt` | string | Alt text for the image |
| `valid_to` | string (ISO 8601) | Offer expiry date |
| `quote_url` | string | URL to personalised quote |
| `source_url` | string | Source page URL |
| `note` | string\|null | Optional editorial note |

---

## 7. `automation/car-details.json` — Technical spec and equipment

**Key:** `<listing_id>` (integer as string, e.g. `"215171"`)  
Links to `stock.json`/`recent.json` via `car.listing_id`.

**Per-car fields:**

| Field | Type | Description |
|-------|------|-------------|
| `boot_l` | int | Boot capacity in litres |
| `co2_gkm` | int | CO₂ emissions in g/km (WLTP combined) |
| `doors` | int | Number of doors |
| `equipment` | array | List of option/equipment name strings |
| `ev_miles` | int | _(EVs / PHEVs only)_ Electric range in miles (WLTP) |
| `first_reg` | string (date) | First registration date |
| `images` | array | List of UUID strings referencing gallery images |
| `power_hp` | int | Power in horsepower |
| `seats` | int | Number of seats |
| `version` | string | Specification level / variant name, e.g. `"M Sport"` |
| `weight_kg` | int | Kerb weight in kg |

_Note: `co2_gkm` is absent from pure EVs (EV range instead uses `ev_miles`). Both `ev_miles` and `co2_gkm` may be present on PHEVs._  
_Total cars in this file: 240 (as at 2 Dec 2026)._

---

## 8. `automation/car-descriptions.json` — AI-generated descriptions

**Key:** `<listing_id>` (integer as string)  
Links to `car-details.json` and `stock.json` via `listing_id`.

**Per-car fields:**

| Field | Type | Description |
|-------|------|-------------|
| `fetched` | string (date) | Date the description was generated |
| `text` | string | AI-generated description paragraph for the car |

---

## 9. `automation/stock-arrivals.json` — First-seen history

**Top-level fields:**

| Field | Type | Description |
|-------|------|-------------|
| `generated_at` | string (ISO 8601) | When generated |
| `today` | string (date) | Date the file was generated |
| `note` | string | Human-readable note about this file |
| `lists` | object | Arrival lists per data source (see below) |

**`lists.forecourt` and `lists.group`:**

| Field | Type | Description |
|-------|------|-------------|
| `history_from` | string (date) | Earliest date in the history window |
| `days_of_history` | int | Number of days covered |
| `cars` | object | `{<listing_id>: <first_seen_date>}` — when each car was first seen |

_Key is `listing_id` (integer string). The `forecourt` list covers approximately 84 days; `group` approximately 59 days._

---

## 10. `automation/sold-archive.json` — Sold cars archive

**Key:** `<listing_id>` (integer as string)  
_Total archived cars: 145 (as at 2 Dec 2026)._

**Per-car top-level fields:**

| Field | Type | Description |
|-------|------|-------------|
| `details` | object | Same fields as `car-details.json` (see §7) |
| `finance` | object | Finance quote at time of sale — same fields as `stock.json` finance sub-object (see §1.1) |
| `gone` | string (date) | Date the car was marked as sold/removed |
| `ladder` | object | Deposit ladder (see §10.1 below) |

### 10.1 Deposit ladder sub-object (`ladder`)

| Field | Type | Description |
|-------|------|-------------|
| `maxdep` | float | Maximum deposit for the ladder (£) |
| `price` | int | Selling price (£) |
| `reg` | string | VRM |
| `valid_to` | string (ISO 8601) | When the ladder data expires |
| `steps` | array | List of step objects — each step is `{apr, c (cash), ch (charges), d (deposit), f (final), m (monthly), term}` |

---

## 11. `stock-support/sheet.json` — Staff tactical stocklist

**Source:** `Q4 2026 Stock Support stocklist tactical update, 20 Nov 2026`  
**Top-level fields:** `source` (string), `rows` (array)  
_Total rows: 127 (as at 2 Dec 2026)._

**Per-row fields:**

| Field | Type | Description |
|-------|------|-------------|
| `vin_suffix` | string | Last 7 digits of VIN (not the full VIN) |
| `model_header` | string | BMW internal model code + variant, e.g. `"G05 x50eMLCI"` |
| `monthly` | int | Suggested monthly payment (£) |
| `deposit` | int | Required deposit (£) |
| `mileage` | int | Annual mileage allowance |
| `options_value` | int | Total options value (£) |
| `qref` | string | BMW personalised quote reference code |
| `link` | string | URL to BMW personalised quote |
| `notes` | array | List of note strings (may be empty) |
| `unavailable` | bool | True if this car is currently unavailable |

_This file is used by `stock-support.html` (staff-only, noindex). It is not part of the public customer-facing data._

---

## 12. Supabase tables (SwipeToDrive backend)

**Project URL:** `https://dexqyqrbelmdjdhxaboq.supabase.co`  
**Auth:** Supabase Auth (email/password). Three roles: `admin` (Dan), `staff`, `customer`.  
**RLS:** Enabled on all tables.

### 12.1 `profiles`

Extended user profile. One row per auth user. Created by `handle_new_user()` trigger on `auth.users`.

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid PK | References `auth.users(id)` |
| `email` | text | User's email |
| `role` | text | `admin`, `staff`, or `customer` |
| `name` | text | Display name |
| `whatsapp` | text | Staff WhatsApp number (digits only, e.g. `447700900000`) |
| `notify_push` | bool | Receive push notifications (default true) |
| `notify_email` | bool | Receive email notifications (default false) |
| `unsubscribe_token` | uuid | One-click email unsubscribe token |
| `created_at` | timestamptz | Row creation time |

### 12.2 `staff_invites`

Pending or accepted staff invitations. Admin-only table.

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid PK | Invite ID |
| `email` | text | Invited email (unique) |
| `name` | text | Invited person's name |
| `whatsapp` | text | Their WhatsApp number |
| `invited_by` | uuid | Profiles FK |
| `approved` | bool | Admin can revoke before first login |
| `accepted_at` | timestamptz | Null until invite is used |
| `created_at` | timestamptz | Row creation time |

### 12.3 `customers`

The core CRM record. One row per customer. Can be created by staff (with `owner_staff_id`) or by the customer themselves.

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid PK | Customer ID |
| `owner_staff_id` | uuid | Staff member who owns this customer (null = Dan's direct) |
| `user_id` | uuid | Links to `profiles.id` once the customer claims their record |
| `name`, `phone`, `email`, `postcode` | text | Contact details |
| `budget_type` | text | `cash` or `monthly` |
| `cash_gbp` | int | Cash budget (£) |
| `monthly_gbp` | int | Monthly budget (£) |
| `deposit_gbp` | int | Deposit budget (£) |
| `annual_mileage` | int | Required annual mileage |
| `fuel` | text | `petrol`, `diesel`, `hybrid`, `electric`, or `open` |
| `body` | text | Body style preference |
| `models` | text[] | Preferred BMW model names |
| `models_must` | text[] | Models that are a must-have |
| `colours` | text[] | Preferred colour families |
| `colours_must` | text[] | Must-have colours |
| `specs` | text[] | Spec preference keys |
| `specs_must` | text[] | Must-have spec keys |
| `mileage_bands` | text[] | Preferred mileage bands |
| `new_used` | text | `new`, `used`, or `both` |
| `year_from` | int | Minimum registration year (added Nov 2026) |
| `body_must` | bool | Whether body style is a hard filter (added Nov 2026) |
| `px` | jsonb | Part-exchange details `{reg, mileage, condition, finance_outstanding, photos}` |
| `px_valuation_gbp` | int | Dan's PX valuation (£) |
| `px_valued_on` | date | When Dan valued the PX |
| `px_valuation_set_by` | text | `customer` or `staff` |
| `px_valuation_set_by_user` | uuid | Who set the valuation |
| `px_settlement_gbp` | int | Outstanding finance settlement (£) |
| `px_settlement_valid_until` | date | Settlement validity date |
| `px_condition_ratings` | jsonb | Condition ratings object — keys: `overall`, `bodywork`, `paintwork`, `wheels_tyres`, `interior`, `mechanical`, `electrics`, `service_history`, `mot`; each `{rating: 1–5, notes: ""}` |
| `px_terms_confirmed_at` | timestamptz | When PX terms were confirmed |
| `px_terms_confirmed_by` | text | `customer` or `staff` |
| `px_history` | jsonb array | Previous PX records (archived on reactivation) |
| `desk` | jsonb | Desk consultation questions (usage, timeline, funding, next_steps, notes) |
| `dealt_at` | timestamptz | When the customer was marked as dealt |
| `dealt_purchase_id` | uuid | FK to `purchases.id` |
| `due_to_change_at` | timestamptz | Set at reactivation (33 months after purchase) |
| `closed_at` | timestamptz | When closed/archived |
| `closed_by` | uuid | Who closed |
| `closed_by_name` | text | Display name of closer |
| `email_opt_out` | bool | Unsubscribed from customer emails |
| `stock_reply` | text | Customer reply to latest stock email: `interested`, `keepinformed`, or `offmarket` |
| `stock_reply_at` | timestamptz | When they replied |
| `close_suggested_at` | timestamptz | When "no longer on the market" reply was received |
| `guest_version` | int | Bump to revoke all outstanding guest links |
| `guest_update` | jsonb | Pending contact detail updates from the guest page |
| `created_at` | timestamptz | Row creation time |
| `updated_at` | timestamptz | Auto-updated on every change |

### 12.4 `customer_claims`

Tokenised claim links sent by email to let customers self-claim a staff-created profile.

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid PK | The claim token (included in the email link) |
| `customer_id` | uuid | FK to `customers.id` |
| `email` | text | Expected email (must match claimant) |
| `expires_at` | timestamptz | Claim link expires 14 days after creation |
| `claimed_at` | timestamptz | Null until claimed |
| `created_by` | uuid | Staff member who sent the link |
| `created_at` | timestamptz | Row creation time |

### 12.5 `swipes`

One row per (customer, reg) pair. Composite PK prevents duplicates.

| Column | Type | Description |
|--------|------|-------------|
| `customer_id` | uuid PK | FK to `customers.id` |
| `reg` | text PK | VRM of the car |
| `liked` | bool | True = liked, false = disliked |
| `shortlisted` | bool | True if explicitly shortlisted |
| `by_user` | uuid | Profiles FK — who performed the swipe |
| `source` | text | `guest_link` when swiped from the email link |
| `created_at` | timestamptz | Row creation time |

### 12.6 `purchases`

Records a confirmed purchase. One purchase per bought car.

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid PK | Purchase ID |
| `customer_id` | uuid | FK to `customers.id` |
| `reg` | text | VRM of the purchased car |
| `model` | text | Model display name |
| `purchase_date` | date | Date of purchase |
| `finance_type` | text | `pcp`, `hp`, `lease`, `cash`, or `other` |
| `term_months` | int | Finance term in months |
| `insurances` | jsonb array | Add-on products: `[{type, label, ends_on}]` — types: `gap`, `tyre_alloy`, `cosmetic`, `warranty`, `other` |
| `remind_on` | date (generated) | Auto: `purchase_date + 33 months` — when to invite the customer back |
| `reminder_sent_at` | timestamptz | When the 33-month reminder was sent |
| `cancelled` | bool | True if the purchase was cancelled |
| `created_by` | uuid | Profiles FK |
| `created_at` | timestamptz | Row creation time |

### 12.7 `alert_requests`

Saved search criteria for stock arrival notifications.

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid PK | Alert ID |
| `customer_id` | uuid | FK to `customers.id` |
| `label` | text | Human-readable label |
| `criteria` | jsonb | Saved match criteria (same keys as customer preferences) |
| `active` | bool | Whether this alert is currently active |
| `created_by` | uuid | Profiles FK |
| `created_at` | timestamptz | Row creation time |
| `last_checked_at` | timestamptz | When the match job last checked this alert |

### 12.8 `followup_vault` and `followups`

Encrypted follow-up notes. Admin only. All content is encrypted AES-GCM 256-bit in the browser; the database holds only ciphertext. Without Dan's passphrase, rows cannot be read by anyone.

**`followup_vault`** (one row per admin, write-once):

| Column | Type | Description |
|--------|------|-------------|
| `owner` | uuid PK | Admin user ID |
| `salt`, `iterations` | text, int | PBKDF2 parameters |
| `check_iv`, `check_ct` | text | Encrypted check value to verify the passphrase |

**`followups`** (the actual notes):

| Column | Type | Description |
|--------|------|-------------|
| `id` | text PK | Client-generated ID (8–40 chars) |
| `owner` | uuid | Admin user ID |
| `v` | smallint | Schema version |
| `iv` | text | AES-GCM IV (12–32 chars) |
| `ct` | text | Ciphertext (<20 KB) |
| `created_at`, `updated_at` | timestamptz | Row timestamps |

### 12.9 `stock_emails`

Log of "latest stock" emails sent to customers.

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid PK | Email log ID |
| `customer_id` | uuid | FK to `customers.id` |
| `sent_at` | timestamptz | When sent |
| `sent_by`, `sent_by_name` | uuid, text | Who sent it |
| `to_email` | text | Recipient email |
| `cars` | jsonb array | Cars included: `[{reg, model, price, kind}]` |
| `status` | text | e.g. `sent` |
| `resend_id` | text | Email provider's send ID (for bounce tracking) |
| `reply` | text | Customer's reply choice |
| `replied_at` | timestamptz | When the customer replied |

### 12.10 Supporting tables (service-role only)

| Table | Purpose |
|-------|---------|
| `stock_seen` | Yesterday's regs written by the match job; PK = `reg` |
| `job_locks` | Distributed lock for the `match-alerts` Edge Function (prevents concurrent runs) |
| `push_subscriptions` | Web Push subscriptions; one row per browser |
| `notifications_sent` | Deduplication log — prevents sending the same car to the same person twice |
| `lead_hits` | Per-hour rate-limit counter for FMB / stock-alert submissions |
| `guest_hits` | Per-minute rate-limit counter for guest swipe links |

---

## 13. Cross-reference: how the data connects

```
stock.json (reg) ──listing_id──► car-details.json (listing_id)
                  └──listing_id──► car-descriptions.json (listing_id)
                  └──listing_id──► sold-archive.json (listing_id)
                  └──listing_id──► stock-arrivals.json (lists.*.cars keys)

swipes.reg ────────────────────────────────► stock.json (reg)

customers.id ──► swipes.customer_id
             └──► purchases.customer_id
             └──► alert_requests.customer_id
             └──► stock_emails.customer_id

new-stock-lite.json (order_number) ──► new-stock-quotes.json (VIN, separate key)
new-stock-lite.json (order_number) ──► new-offers.json (order_number)
```

**Key type mismatch to note:** `stock.json` and `recent.json` use `reg` (VRM) as their primary key. `car-details.json`, `car-descriptions.json` and `sold-archive.json` use `listing_id` (integer). These are linked via `stock.json[reg].listing_id`. When building Finder, both keys may be needed.

---

## 14. Known gaps and questions for Dan

| # | Question | Affects |
|---|---|---|
| Q-DD1 | `new-stock-quotes.json` is keyed by VIN, but `new-stock-lite.json` is keyed by `order_number`. Is there a VIN→order_number mapping anywhere? | Joining quotes to new-car cards |
| Q-DD2 | Does `stock-support/sheet.json` need to be served to the customer side, or is it staff-only forever? | Finance compliance — if shown to customers, each monthly figure needs a representative example |
| Q-DD3 | `sold-archive.json` holds 145 cars keyed by `listing_id`. After Grok builds per-car pages (P5), should sold cars get a "this car has sold" page? The archive provides the data for it. | P5 car-page content pack |
| Q-DD4 | `followup_vault` / `followups` — are these tables live and in use, or still pending? The SQL header says "NOT APPLIED". | P11 Supabase keep-alive (if the edge function is live, cron job is the keep-alive) |

---

_Last updated: 2 December 2026 by Claude (pre-work P3). No files in section 2.2 of the brief were modified._
