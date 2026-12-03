# P6 — FCA-Safe Finance Wording Templates

**Generated:** 2 December 2026 · **Source:** DanBMW/DanSellsCars `main` (dsfinance.js, disclaimer.js, MBG.html, finder/README.md, lookup/new-offers.json) · **Author:** Claude pre-work

**DRAFT — for Hedin compliance review before use in production**

---

## 1. Sources audited

| File | Finance wording found |
|---|---|
| `dsfinance.js` | `repExample()` (used PCP), `newRep()` (new PCP), `BROKER` constant, `newOk()` validity guard |
| `MBG.html` | Footer legal (short + extended), financial advice disclaimer |
| `finder/README.md` | Reference to `ctMatch.STD_BROKER` |
| `lookup/new-offers.json` | PCH deal structure — fields: `product`, `monthly`, `payments`, `term_months`, `customer_deposit`, `deposit_contribution`, `annual_mileage`, `excess_pence`, `apr` (null for PCH), `total_payable`, `cash_price`, `recommended_otr`, `saving` |
| `disclaimer.js` | Site-not-official disclaimer (not finance wording) |

---

## 2. Existing broker statement

**Source: `dsfinance.js` → `BROKER` constant**

> Finance is arranged by Stephen James (Automotive) Ltd trading as Hedin Automotive (BMW Ruxley), an Appointed Representative of ITC Compliance Limited (FRN 313486), authorised and regulated by the Financial Conduct Authority. A credit broker, not a lender. Guarantees and indemnities may be required.

**Short form** (for tight spaces — `finder/README.md` as `ctMatch.STD_BROKER`):

> Dan is a credit broker, not a lender. Finance subject to status. 18+, UK residents only.

**Usage rules:**
- The long form must appear wherever a monthly payment or APR is shown (CONC 3.7.3)
- The short form may supplement but not replace the long form on a page that shows finance figures
- Both must be on every car detail page that shows a monthly figure

---

## 3. Used car PCP representative example template

**Source: `dsfinance.js → repExample()`**

This is the required content of a financial promotion that quotes a monthly payment. Do not shorten, reorder or omit any sentence.

### Template (using P3 field names from `lookup/stock.json finance.*`)

```
{finance.payments} monthly payments of £{finance.monthly|2dp}. Cash price £{finance.price|0dp}.
Customer deposit £{finance.deposit|2dp}. Total amount of credit £{finance.credit|2dp}.
Optional final payment £{finance.final_payment|2dp}. Total amount payable £{finance.total_payable|2dp}.
Duration {finance.term} months. {finance.annual_mileage|,} miles a year,
{finance.excess_pence}p per excess mile. {finance.apr}% APR representative.
Lender {finance.lender}. Finance subject to status, 18+, UK residents.
```

**Format notes:**
- `|2dp` = format to 2 decimal places (e.g. `£452.66`)
- `|0dp` = round to nearest £ (e.g. `£25,500`)
- `|,` = format with comma thousands separator

**Concrete example (AV72YEK — 2022 BMW iX3 M Sport, cash price £25,500):**

> 47 monthly payments of £452.66. Cash price £25,500. Customer deposit £1,800.00. Total amount of credit £23,700.00. Optional final payment £10,303.83. Total amount payable £33,378.85. Duration 48 months. 8,000 miles a year, 5.93p per excess mile. 11.9% APR representative. Lender BMW Group Financial Services. Finance subject to status, 18+, UK residents.

**Validity check:** Only display this rep example when `finance.valid_to` is in the future. Use `dsfinance.js → live(f)` for this check. If expired, show the "ask for a quote" fallback instead (§7).

---

## 4. New car PCP representative example template

**Source: `dsfinance.js → newRep()`**

New car PCP quotes carry additional fields: `deposit_contribution` and `charge_for_credit`.

### Template (using P3 field names from `lookup/new-stock-quotes.json`)

```
{e.payments} monthly payments of £{e.monthly|2dp}. Cash price £{e.cash_price|2dp}.
Customer deposit £{e.deposit|2dp}.
[If e.deposit_contribution > 0: Deposit contribution £{e.deposit_contribution|2dp}. ]
Total amount of credit £{e.amount_of_credit|2dp}.
Optional final payment £{e.final_payment|2dp}. Total amount payable £{e.total_payable|2dp}.
Total charge for credit £{e.charge_for_credit|2dp}. Duration {e.term_months} months.
{e.annual_mileage|,} miles a year, {e.excess_pence}p per excess mile.
{e.apr}% APR representative. Lender {e.lender}. Finance subject to status, 18+, UK residents.
```

**Key difference from used car:** Includes "Total charge for credit" (required for new PCP under CONC 3.7).

**Validity checks (from `dsfinance.js → newOk()`):**
1. All `NEW_NEED` fields present and numeric
2. `valid_to` in the future
3. Quote file not more than 3 days old (`NEW_MAX_AGE_DAYS = 3`)
4. Cash price ± deposit ± deposit contribution = amount of credit (± £0.02)
5. deposit + payments × monthly + final payment = total payable (± £0.05)
6. total payable − cash price = charge for credit (± £0.05)

If any check fails: show "Ask for a quote" fallback (§7) — do not show the monthly figure at all.

---

## 5. New car PCH (lease) summary template

**Source: `lookup/new-offers.json`**

PCH (Personal Contract Hire) is a lease, not a regulated credit agreement. It does not carry an APR. The FCA regulates how PCH is advertised, but the CONC 3.7 representative example requirements (which assume a credit APR) do not apply to PCH. CONC 2.7 (clear, fair, not misleading) still applies.

### Template

```
{product} · {payments} monthly payments from £{monthly|2dp}
{term_months} month contract, {annual_mileage|,} miles a year
Customer deposit: £{customer_deposit|0dp}
[If deposit_contribution > 0: Plus {deposit_contribution_label}: £{deposit_contribution|0dp}]
Total payable: £{total_payable|2dp}. Excess: {excess_pence}p per mile.
```

**Notes:**
- Do NOT show an APR for PCH (`apr` field is null)
- Show "Personal Contract Hire" (not "PCP" or "lease") — the offer data already carries this in `product`
- The `charge_for_credit` and `amount_of_credit` are both null for PCH — do not attempt to show them
- Validity: check `active === true` and `valid_to` is in the future

**Concrete example (BMW 520i M Sport Pro Touring, order 4220794):**

> Personal Contract Hire · 47 monthly payments from £647.54 · 48 month contract, 10,000 miles a year · Customer deposit: £4,500 · Plus trade in deposit contribution: £1,000 · Total payable: £35,934.38. Excess: 14.1p per mile.

---

## 6. Finance comparison / "from £X/month" copy

Used in social posts, stock page cards, and wherever a headline figure is shown without full context.

**Rule (CONC 3.7):** A monthly payment shown in a financial promotion must be accompanied by the full representative example, unless the promotion is a teaser/image format where the full example appears in the linked destination page. For social posts, the rep example must appear on the landing page — a link to the car page (where the rep example is shown in full) is acceptable if:

1. The social post says "Subject to status" or "Finance subject to status"
2. The landing page shows the full rep example prominently
3. The monthly figure stated is a **representative example**, not a guaranteed rate

### Social post template

```
{year} BMW {series} {trim} in {colour}.
{price} · From £{monthly}/month*

📍 Hedin BMW Sidcup · 👋 Dan
[Link to car page]

*{payments} monthly payments of £{monthly|2dp}, {apr}% APR representative.
Subject to status. 18+, UK residents. Full details at link.
```

**Character count guidance (Twitter/X):**
- Main tweet: aim for ≤ 240 chars including link
- Rep example footnote: include in reply/thread or in the linked page
- Facebook/Instagram: include the footnote directly in the caption

**Example:**

> 2022 BMW iX3 M Sport in Grey.  
> £25,500 · From £452.66/month*  
> 📍 Hedin BMW Sidcup · 👋 Dan  
> dan-sells.co.uk/cars/av72yek/  
>
> *47 monthly payments of £452.66, 11.9% APR representative. Subject to status. 18+, UK residents.

---

## 7. "Ask for a quote" fallback wording

Shown whenever a finance figure cannot be displayed (quote expired, no quote available, validity checks failed).

### Variants

**On car page (inline, below price):**

> Ask Dan for a current finance quote.

Linked to the WhatsApp CTA: `https://wa.me/447827138197?text=Hi+Dan%2C+can+I+get+a+finance+quote+for+the+{year}+BMW+{series}+%28{REG}%29%3F`

**On stock page card (micro):**

> Finance available — ask Dan

**On stock page card (if quote is expired):**

> Quote expired — ask Dan for a current figure

---

## 8. Compliance footer — full page legal

Shown in the footer of every page that mentions finance.

**Version A — short (car pages, one paragraph):**

> Finance and insurance are arranged by Stephen James (Automotive) Ltd trading as Hedin Automotive (BMW Ruxley), an Appointed Representative of ITC Compliance Limited (FRN 313486), authorised and regulated by the Financial Conduct Authority. A credit broker, not a lender. Finance subject to status and individual credit assessment. All offers subject to availability.

**Version B — extended (terms/finance pages, three paragraphs):**

Paragraph 1 — broker statement:
> Hedin Automotive Group acts as a credit broker and not a lender. Finance introductions for new BMW vehicles are made primarily through BMW Financial Services, a trading name of BMW Financial Services (GB) Limited, which is authorised and regulated by the Financial Conduct Authority. For used vehicle financing, a panel of FCA-authorised lenders is available to assist customers across a broad range of credit profiles and personal circumstances. Hedin Automotive Group may receive a commission or other remuneration from lenders in connection with the introduction of finance products; the existence of any such arrangement does not affect the interest rate or terms offered to you. All finance products are offered subject to status, individual credit assessment, and affordability. Finance approval is not guaranteed and is subject to the lending criteria of the relevant lender. Rates and products are subject to change without notice.

Paragraph 2 — financial advice disclaimer:
> Nothing published on this website, and nothing communicated through any associated questionnaire, form, or correspondence, constitutes regulated financial advice, a personal recommendation, or a commitment to provide any particular finance product or arrangement. Dan is not a financial adviser, and no content on this website should be treated as a substitute for independent financial guidance. Any budget figures, estimated monthly payments, deposit amounts, or indicative finance illustrations discussed or gathered through this website are provided for the sole purpose of facilitating a preliminary and informal sales conversation. They are illustrative in nature, are not binding in any form, and are subject to formal credit assessment, individual circumstances, and lender approval. If you are uncertain whether a particular financial product or commitment is appropriate for your personal circumstances, you should seek guidance from an independent financial adviser who is authorised and regulated by the Financial Conduct Authority.

Paragraph 3 — commission disclosure (FG24/1):
> As a credit broker, Hedin Automotive Group may receive commission or other remuneration when introducing customers to a lender. The amount of commission varies and is based on the amount you borrow, the product, or a fixed amount. The existence of such commission does not increase the amount you pay. You have the right to request information about the amount of commission we receive before you enter into a finance agreement.

**Source notes:**
- Paragraphs 1 and 2 are from `MBG.html` footer — verified present in existing site
- Paragraph 3 (commission disclosure) reflects FCA FG24/1 requirements that came into force for motor finance brokers in early 2024; it was not found in the audited files and may need to be added. **Hedin compliance review required.**

---

## 9. FCA references

| Rule / Guidance | Relevance |
|---|---|
| **CONC 3.7** | Financial promotions in consumer credit — representative example requirements, prominence rules, APR prominence |
| **CONC 3.7.2** | The representative APR must be shown if a periodic rate, an amount of credit or the total charge for credit is shown |
| **CONC 3.7.3** | At least as prominent as the most prominent figure in the promotion — the monthly figure cannot be larger than the rep APR |
| **CONC 3.7.5** | Representative example must include: credit amount, duration, rate, APR, total amount payable, monthly payment amount |
| **CONC 2.7** | Financial promotions must be clear, fair and not misleading |
| **FCA FG24/1** | Motor finance commission disclosure — January 2024 guidance; brokers must disclose the existence of commission arrangements proactively |
| **Consumer Duty (PS22/9)** | Applies since July 2023 — fair value, understanding, support; finance terms must be communicated in plain language |

**Key point for Grok Bot:** The `finance.representative_example` field in `lookup/stock.json` is generated by BMW Financial Services' own quote engine and is already FCA-compliant for CONC 3.7. Use it verbatim. Never construct a representative example from individual fields unless using the exact same formula as `dsfinance.js → repExample()`.

---

## 10. Revvy / chatbot finance wording

When Revvy discusses finance in conversation:

**Permitted:**
- "Based on what you've told Dan, here's an example monthly figure — this is indicative only."
- "Subject to status, the monthly payment on that car would be around £X."
- "Finance is arranged through Hedin Automotive — Dan will confirm exact figures."

**Not permitted:**
- Stating a specific APR or final payment without showing the full representative example
- Saying "you will pay £X/month" (too definitive — must be "representative example")
- Giving any financial advice on whether a finance product is suitable
- Collecting credit assessment information (income, credit score, etc.) — this is a regulated activity

---

## 11. Open questions for Hedin compliance

1. **FG24/1 commission disclosure paragraph:** Is the wording in §8 Paragraph 3 already reviewed and approved by Hedin's compliance team, or does a new version need to go through the ITC Compliance approval process?

2. **PCH rep example requirement:** The FCA position on PCH advertising has evolved. Should the PCH template (§5) include any additional disclosure beyond "Subject to status" (e.g. a minimum income requirement line)?

3. **Revvy chatbot FCA status:** If Revvy collects budget information from a customer and matches it to a finance offer, does that activity constitute a financial promotion? Should it carry a disclaimer at the start of every finance conversation?

4. **Social media posts:** Does Hedin's compliance process require social posts containing finance figures to be pre-approved before posting?

---

*Sources: `dsfinance.js`, `MBG.html` (footer legal text), `finder/README.md`, `lookup/new-offers.json`. FCA CONC 3.7 and FG24/1 cited from public FCA Handbook (last accessed Dec 2026).*
