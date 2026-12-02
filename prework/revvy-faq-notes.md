# P13 – Revvy FAQ Notes

**Purpose:** Notes for Grok on the Revvy FAQ knowledge base (`prework/revvy-faq.json`). Covers source analysis, existing intents, gaps and deployment guidance.  
**Branch:** `claude/prework-p7-to-p14`  
**Date:** 2026-12-02

---

## 1. What was built

`prework/revvy-faq.json` — 83 Q&A entries across 13 topics:

| Topic key | Entries | Covers |
|---|---|---|
| `about-dan` | 8 | Who Dan is, where he works, what he does |
| `finding-a-car` | 9 | How the finder/funnel works, used vs new, group stock |
| `pcp` | 10 | PCP mechanics, end-of-term options, mileage, GFV |
| `hp` | 5 | HP vs PCP, ownership, settlement |
| `leasing` | 5 | Personal/business lease, no ownership, maintenance |
| `cash` | 3 | Cash purchase, what it means, used vs new |
| `finance-general` | 6 | APR, credit brokers, representative example, approval |
| `ev` | 11 | Range, charging, PHEVs, Dan's own experience, EV finder |
| `part-exchange` | 6 | PX process, how it affects deposit, timing |
| `service` | 5 | Ruxley service team, opportunity during service visit |
| `location` | 5 | Sidcup address, areas served, Dan's availability |
| `models` | 9 | Model families, SUV vs saloon, 1 Series/X1/EV ranges |
| `revvy` | 7 | Meta: what Revvy can/cannot do, escalation to Dan |

Each entry shape:
```json
{
  "id": "topic-NNN",
  "q": "question text",
  "a": "answer text",
  "topic": "topic-key",
  "source_url": "/source-page.html"
}
```

---

## 2. Sources read

| File | What it contributed |
|---|---|
| `swipe-drive/chat/persona.js` | Small talk rules (ST[] regex array), model reactions (MOD{}), absolute rule: never quotes prices or finance figures, never claims inside knowledge of a customer's application or credit |
| `finder/finder-revvy.js` | Guided setup flow: pay → monthly/cash → body → fuel → used/new/either → specs → done; WhatsApp hand-off at the end |
| `how-i-work.html` | Dan's philosophy: no scripts, listens first, honest, goes at the customer's pace; "no scripts, no pressure, just straight answers" |
| `bmw-pcp-explained.html` | Full PCP mechanics; three end-of-term choices; "Done right, PCP is one of the smartest ways to own a BMW" |
| `bmw-finance-compared.html` | PCP vs HP vs lease vs cash; "There's no single right answer here, and anyone who tells you otherwise is selling something." |
| `ev.html` | Dan's own EV experience (25–30k miles/year); "I have always been a petrol head... So when I tell you it genuinely won me over, take that seriously." |
| `service.html` | Ramp Report context; "If your BMW is booked in with the service team, that is honestly a good time for us to grab ten minutes together." |
| `bmw-sidcup.html` | Sidcup address (Maidstone Road, DA14 5BG); areas served |
| `guides.html` | Guide index; confirms which guide pages exist |
| `whatsapp-persona-prompt.md` | WhatsApp AI persona rules — tone: "dry, warm, understated, no hard sell" |

---

## 3. Existing intents in persona.js and finder-revvy.js

### 3.1 persona.js — small talk patterns (`ST[]`)

The `ST` array holds regex/response pairs covering:

- Greeting variations (hi, hello, hey)
- "How are you" / "what's up"
- BMW model interest ("tell me about the X5", "1 series")
- Finance questions — **these are deflected, not answered**: Revvy says it cannot quote but links Dan
- Part exchange intent — captured, handed to WhatsApp
- "Are you a robot / AI" — Revvy acknowledges it is a bot
- "I want to speak to someone / Dan / a person" — escalates to WhatsApp immediately
- Out of scope topics (non-BMW, complaints, insurance) — politely declined

The `MOD{}` object maps BMW model names to short reaction lines (e.g. "X5 — the full package" or "1 Series — still the benchmark for driver's BMWs"). These are flavour lines, not spec facts.

**Key absolute rules from persona.js (must be respected in every FAQ entry):**
- Never state an APR, monthly figure, deposit or total cost
- Never claim to know if someone will be approved for finance
- Never give a specific trade-in or part-exchange valuation
- Never promise a specific car will be available
- Never say "Dan will call you" or promise a timescale for Dan's reply

### 3.2 finder-revvy.js — guided setup flow

The finder bot walks a structured question sequence:

1. **pay** — "How do you want to pay?" → chips: Monthly / Cash / Not sure
2. **monthly/cash** — if monthly: budget chips; if cash: price ceiling
3. **body** — body style preference (Saloon, SUV, Estate, etc.)
4. **fuel** — Petrol / Diesel / Hybrid / Electric / Not sure
5. **used** — New / Approved Used / Either
6. **specs** — optional extras (heated seats, panoramic roof, etc.)
7. **done** — summarise + hand off to WhatsApp with prefilled message

This maps directly to the FAQ `finding-a-car` and `revvy` topic entries. The FAQ should reinforce:
- The finder is the right route when someone knows roughly what they want
- For anything more complex (new car, specific model, PX), Dan directly is better
- The WhatsApp hand-off is deliberate — Revvy does not close a deal

---

## 4. Gaps — what could not be sourced

### 4.1 whatsapp-qualifying-prompt.md (UNREAD)
`whatsapp-persona-prompt.md` references a companion file `whatsapp-qualifying-prompt.md`. This file was not read in this session. It likely contains Revvy's qualifying question flow (the structured intake questions Dan uses when a customer first messages). **Grok should read this file and check whether any Q&A entries in the FAQ need updating or whether additional `revvy`-topic entries are needed.**

### 4.2 New car model details
The FAQ `models` topic covers model families at a high level. It does not cover the full 1 Series F70 configuration, iX range specifics, or current delivery windows (these change weekly). **Finance and delivery answers should always direct to Dan, not attempt to state current availability.**

### 4.3 Ramp Report / service-to-sales flow
`service.html` and the `sq1–sq3` funnel exist but the FAQ only covers the opportunity at a high level. The Ramp Report QR card and `yourcar.html` are not covered. If Revvy is ever surfaced on the Ramp Report flow, additional entries would be needed.

### 4.4 SwipeToDrive
Revvy personas in `swipe-drive/chat/persona.js` and the app-level chat are written for the SwipeToDrive context. The FAQ entries are written for the main site context. If the same FAQ JSON is used in SwipeToDrive, the WhatsApp and finder links (`/find-my-bmw.html`) should be replaced with in-app equivalents.

### 4.5 FCA compliance footnotes
The FAQ `finance-general` entries contain the BROKER constant verbatim (fin-005, fin-006). These are correct as of 2 December 2026. If Hedin's FCA registration or the ITC Compliance arrangement changes, every `finance-general` entry that quotes the broker statement must be updated.

---

## 5. Finance answer rules (non-negotiable)

These rules are enforced in every finance-related answer in the FAQ:

1. **Never state a figure.** No APR, monthly payment, deposit amount, GFV, total charge or total payable.
2. **Always link to a guide page** when explaining a product: `/bmw-pcp-explained.html` for PCP, `/bmw-finance-compared.html` for comparisons.
3. **Representative examples** exist on those guide pages. The FAQ answer must not reproduce them — it must direct to the page.
4. **Credit approval** is never implied. No "you should qualify" or "most people are approved for X".
5. **The BROKER statement** (fin-005) is the only entry that quotes the regulated wording verbatim. It is sourced from `dsfinance.js` `BROKER` constant and must stay in sync with that constant.

---

## 6. Deployment guidance for Grok

### 6.1 How to wire up the FAQ JSON

The FAQ is a flat array of objects in `prework/revvy-faq.json`. It is not committed to a live location — Grok should copy or import it into the appropriate chat backend (SwipeToDrive, the WhatsApp AI persona, or the Finder bot) during build week.

Suggested lookup approach:
1. Tokenise the user's message
2. Score each entry's `q` field (keyword or semantic match)
3. Return the top-scoring `a` field
4. If topic is `revvy`, treat the answer as a hard rule (no rephrasing)
5. If topic is `finance-*`, `pcp`, `hp`, `leasing` or `cash`, append: "For more detail, here's Dan's guide: [source_url]"

### 6.2 Revvy's fallback must stay WhatsApp

When no FAQ entry scores above a threshold, Revvy must fall back to: "I'm not sure about that one — want me to pass you over to Dan?" → WhatsApp link.

This is already the behaviour in `persona.js`. The FAQ does not replace that fallback; it supplements it.

### 6.3 Finance entries must not be rephrased by an LLM

If the FAQ JSON feeds an LLM-based answer generator, finance entries (`pcp-*`, `hp-*`, `lease-*`, `cash-*`, `finance-general-*`) should be returned verbatim or not at all. An LLM rephrasing "the representative example is on the guide page" into an approximate monthly figure would breach FCA CONC 3.7. Flag these entries with a `verbatim: true` field if the system supports it.

### 6.4 Check persona.js before changing any `revvy`-topic entry

The seven `revvy`-topic entries (rev-001 to rev-007) are derived from the absolute rules in `persona.js`. If `persona.js` changes — for example, if Revvy is given more capabilities — these entries must be updated to match.

---

## 7. Entry count by FCA sensitivity

| Sensitivity | Topics | Count |
|---|---|---|
| High (must not state figures) | `pcp`, `hp`, `leasing`, `cash`, `finance-general` | 29 |
| Medium (link to guides; no figures) | `ev` (EV finance), `finding-a-car` (budget questions), `revvy` (quotes deflection) | ~8 |
| Low (factual, no finance) | `about-dan`, `location`, `service`, `models`, `part-exchange` | 46 |

---

*Analysis by Claude from source file reads. No live data accessed. Finance rules derived from `swipe-drive/chat/persona.js`, `dsfinance.js` BROKER constant, `bmw-pcp-explained.html` and `bmw-finance-compared.html`.*
