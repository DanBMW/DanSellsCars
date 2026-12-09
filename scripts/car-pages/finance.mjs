/* Finance wording for the per-car pages (One World, Wednesday).
 *
 * Our own wording, written to FCA CONC 3.5 (Financial promotions: representative examples) for a credit broker's
 * promotion that shows a monthly payment:
 *   - CONC 3.5.3R / 3.5.5R: any monthly figure comes with a Representative example showing, together:
 *     the rate of interest and whether it is fixed or variable, other charges in the total charge for credit,
 *     the total amount of credit, the representative APR, the cash price and advance payment (deposit),
 *     the duration, the total amount payable and the amount of each repayment.
 *   - CONC 3.5.7R: the APR shown is the representative APR (the rate at least 51% of customers get).
 *   - CONC 3.2.3G / 3.5.5R: the example is headed "Representative example", every item has equal prominence,
 *     and nothing in it is repeated in a bigger headline elsewhere. So the page shows the monthly payment ONLY
 *     inside the example (not in the headline, the meta description, the share card or the JSON-LD).
 *   - CONC 3.3.2R and the credit broker statement: who we are, that we are a broker and not a lender,
 *     and the lender's name.
 * The lender's own quote supplies every number. Nothing is calculated except the fixed interest rate, which is
 * derived from the lender's APR and checked against the lender's own payments (see impliedRate).
 *
 * Fail closed: if a quote is expired, missing, or its figures do not agree with each other, no monthly figure is
 * shown and the page says "Ask Dan for a current finance quote".
 *
 * Dan owns this wording (no separate Hedin sign-off step, confirmed 3 Dec 2026). It is our reading of CONC 3.5,
 * not legal advice: re-read CONC 3.5 and the lender's quote whenever a number or sentence changes.
 */

export const SHOW_INTEREST_RATE = true;   // set false to leave the derived interest-rate row out until checked against a BMW FS quote

const gbp = (n, dp = 2) => '\u00a3' + Number(n).toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const num = (n) => Number(n).toLocaleString('en-GB');
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);

/* The yearly rate whose monthly compounding equals the representative APR (the "rate of interest, fixed"). */
export function nominalRate(apr) { return (Math.pow(1 + apr / 100, 1 / 12) - 1) * 12 * 100; }

/* The APR that the lender's own cash flows imply: credit received now, n monthly payments, the optional final payment
   one month after the last. Used only as a cross-check on the lender's stated APR. */
export function impliedApr(f) {
  const { credit: C, monthly: M, payments: n, final_payment: F } = f;
  const pv = (r) => { let s = 0; for (let k = 1; k <= n; k++) s += M / Math.pow(1 + r, k); return s + F / Math.pow(1 + r, n + 1); };
  let lo = 0, hi = 0.2;
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (pv(mid) > C) lo = mid; else hi = mid; }
  return (Math.pow(1 + lo, 12) - 1) * 100;
}

const NEED = ['price', 'deposit', 'credit', 'monthly', 'payments', 'final_payment', 'total_payable', 'charges', 'apr', 'term', 'annual_mileage', 'excess_pence'];

/* Is this quote safe to show? Returns { ok, reason }. `now` is a Date. */
export function checkQuote(f, now) {
  if (!f || typeof f !== 'object') return { ok: false, reason: 'no quote' };
  for (const k of NEED) if (!isNum(f[k])) return { ok: false, reason: 'missing ' + k };
  if (!f.lender) return { ok: false, reason: 'missing lender' };
  if (f.valid_to) { const v = new Date(f.valid_to); if (!(v > now)) return { ok: false, reason: 'quote expired' }; } else return { ok: false, reason: 'no valid_to' };
  if (f.quoted_at && (now - new Date(f.quoted_at)) > 30 * 864e5) return { ok: false, reason: 'quote older than 30 days' };
  const dc = isNum(f.deposit_contribution) ? f.deposit_contribution : 0;
  if (Math.abs(f.price - f.deposit - dc - f.credit) > 0.02) return { ok: false, reason: 'credit is not price minus deposit' };
  if (Math.abs(f.deposit + dc + f.payments * f.monthly + f.final_payment - f.total_payable) > 0.05) return { ok: false, reason: 'total payable does not add up' };
  if (Math.abs(f.total_payable - f.price - f.charges) > 0.05) return { ok: false, reason: 'charge for credit does not add up' };
  if (Math.abs(impliedApr(f) - f.apr) > 0.05) return { ok: false, reason: 'APR does not match the payments' };
  return { ok: true };
}

/* The rows of the Representative example, in the order of CONC 3.5.5R. Each row is [label, value]. */
export function exampleRows(f) {
  const rows = [
    ['Cash price', gbp(f.price)],
    ['Customer deposit (advance payment)', gbp(f.deposit)],
    ...(f.deposit_contribution > 0 ? [['Deposit contribution', gbp(f.deposit_contribution)]] : []),
    ['Total amount of credit', gbp(f.credit)],
    ['Representative APR', f.apr + '% APR representative'],
  ];
  if (SHOW_INTEREST_RATE) rows.push(['Rate of interest (fixed)', nominalRate(f.apr).toFixed(2) + '% a year']);
  rows.push(
    ['Duration of agreement', f.term + ' months'],
    ['Monthly payments', f.payments + ' monthly payments of ' + gbp(f.monthly)],
    ['Optional final payment', gbp(f.final_payment)],
    ['Total charge for credit', gbp(f.charges)],
    ['Total amount payable', gbp(f.total_payable)],
    ['Mileage allowance', num(f.annual_mileage) + ' miles a year' + (f.contract_mileage ? ' (' + num(f.contract_mileage) + ' over the agreement)' : '') + ', then ' + f.excess_pence + 'p per excess mile'],
    ['Lender', f.lender]);
  return rows;
}

/* The same example as one plain sentence, for text-only places that must carry the whole thing (not used on the page head). */
export function exampleText(f) { return exampleRows(f).map(([k, v]) => k + ' ' + v).join('. ') + '.'; }

export const STATUS_LINE = 'Finance is subject to status, available to UK residents aged 18 or over. Guarantees and indemnities may be required. The optional final payment is only payable if you choose to keep the car. If you return it, vehicle condition, excess mileage and other charges may be payable.';
export const BROKER_SHORT = 'Dan is a credit broker, not a lender.';
export const FIRM_ADDRESS = 'Hedin BMW Ruxley, Maidstone Road, Sidcup, DA14 5BG';
export const FALLBACK_TEXT = 'Ask Dan for a current finance quote.';
export { gbp, num };
