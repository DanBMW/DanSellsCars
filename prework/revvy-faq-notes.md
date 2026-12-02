# P13 – Revvy FAQ Knowledge Base: Notes for Grok

**Branch:** `claude/prework-p7-to-p14`  
**Date:** 2026-12-02  
**Output files:** `prework/revvy-faq.json` (seed knowledge base), this file

---

## What is Revvy?

Revvy is the AI-powered chat assistant planned for the One World platform. It answers customer questions about buying a BMW, finance, part exchange, and Dan's services — in Dan's voice.

This seed knowledge base (`revvy-faq.json`) was built from:
- The FAQ section on `index.html` (5 questions)
- The PCP explanation page (`bmw-pcp-explained.html`)
- The appraisal page (`appraisal.html`)
- General BMW dealership context from across the site

---

## Dan: please review before Revvy goes live

The JSON is a first draft. Before Revvy uses it, Dan should:

1. **Check the answers** — do they sound like you? Change any answer that doesn't
2. **Check the out_of_scope list** — add anything else you don't want Revvy to answer
3. **Add any missing FAQs** — things customers ask that aren't in this list yet (see §4)
4. **Confirm the finance disclaimer wording** — this is FCA territory

---

## Knowledge base structure

| Field | Purpose |
|---|---|
| `meta` | Version, date, source |
| `business` | Dealership details, legal boilerplate |
| `faqs[]` | 20 Q&A entries, each with id, question, answer, optional CTA, and tags |
| `out_of_scope` | Topics Revvy should decline and redirect |
| `tone_guidance` | Voice and style rules for Revvy's answers |

Each FAQ entry:
```json
{
  "id": "faq-px",
  "question": "Can you take my car in part exchange?",
  "answer": "Yes. Tell me the reg...",
  "cta": { "text": "Value your car", "url": "/appraisal.html" },
  "tags": ["part exchange", "px", "trade in"]
}
```

---

## Current FAQ entries (20 total)

| ID | Topic |
|---|---|
| faq-px | Can you take my car in part exchange? |
| faq-new-or-used | New or used? |
| faq-finance | How does the finance work? |
| faq-protection | Protection products |
| faq-service | Service appointment / chat |
| faq-pcp-what | What is PCP? |
| faq-pcp-end | What happens at end of PCP? |
| faq-pcp-early | Can I settle PCP early? |
| faq-pcp-vs-hp | PCP vs HP |
| faq-px-process | Part exchange process |
| faq-approved-used | What is BMW Approved Used? |
| faq-ev | Electric BMWs |
| faq-contact | How to get in touch |
| faq-where | Where are you based? |
| faq-new-car | New BMW orders |
| faq-test-drive | Test drives |
| faq-delivery | Delivery |
| faq-deposit | Holding deposit |
| faq-ancap | HPI / vehicle history |
| faq-finance-eligibility | Finance eligibility |

---

## 4. Suggested additions — questions to add before launch

These are common customer questions not yet in the seed knowledge base. Answers need Dan's input:

| Question to add | Why |
|---|---|
| "What mileage limits does PCP have?" | Very common PCP question; mileage affects monthly figure |
| "What condition does my PX need to be in?" | Customers worry about scratches/dents |
| "How long does the buying process take?" | Customers want to know timeline from enquiry to keys |
| "Can I buy remotely / without visiting?" | Post-COVID expectation; many customers ask |
| "Do you do business car leasing?" | Business users hit the site |
| "What's your commission on finance?" | FCA disclosure requirement — answer must be in the system |
| "Who do I contact if something goes wrong after I buy?" | After-sales reassurance |
| "Do you have a price match guarantee?" | Common objection |

---

## 5. FCA compliance note for finance answers

Revvy must follow the same FCA rules as the website (see `prework/finance-wording-templates.md`):

- **Never quote a monthly figure without a representative APR** (even informally)
- **Any finance answer should include** the credit broker status: *"Finance arranged through Hedin Automotive BMW Ruxley, a credit broker not a lender."*
- **Revvy should not give personalised finance advice** — it can describe products but must direct customers to Dan for quotes
- If Revvy ever surfaces a monthly figure from live data, it needs the full representative example alongside it

The `faq-finance` and `faq-pcp-what` answers in the JSON are intentionally vague on figures for this reason.

---

## 6. How Grok should wire Revvy to this knowledge base

This JSON is the seed data. The integration approach depends on what AI backend powers Revvy. Two common patterns:

**Pattern A — vector search over FAQ entries**
1. Embed each FAQ answer (using an embedding model)
2. On customer question, find the nearest matching FAQ by cosine similarity
3. Return the matched answer, reformatted in Dan's voice by an LLM

**Pattern B — system prompt injection**
1. Stringify the `faqs[]` array and inject as system context
2. LLM answers directly, grounded in the FAQ data
3. Simpler but limited to the token window

For 20 entries the whole JSON fits in a system prompt (~2,000 tokens). Pattern B is the right starting point; Pattern A is worth adding if the FAQ grows past ~100 entries.

**Revvy's system prompt template (starter):**
```
You are Revvy, a helpful assistant for Dan Sells BMWs (dan-sells.co.uk).
Dan is a Sales Executive at Hedin Ruxley in Sidcup.
Answer questions in Dan's voice: honest, direct, no jargon.
When you don't know, say so and suggest the customer contacts Dan directly.
Never give specific finance quotes — always direct to Dan for a personalised figure.
Never make promises about availability, delivery dates, or credit approval.

KNOWLEDGE BASE:
{{faq entries as JSON or prose}}
```

---

## 7. What Revvy should NOT do

- **Quote specific finance figures** — rates, monthly amounts, APR — without a live rep example
- **Answer questions about other dealerships** or BMW centres
- **Give legal or financial advice**
- **Make commitments** on Dan's behalf (appointments, price promises)
- **Answer personal questions** about Dan
- **Handle complaints** — redirect to Dan or Hedin Ruxley's customer service

---

*Knowledge base built from static site content by Claude. Accuracy depends on site content as of 2026-12-02. Dan to review before live deployment.*
