# Legal & operations checklist — before taking any booking, deposit or payment

**Status: NOT STARTED / NOT VERIFIED.** This is a working checklist, not legal, tax or insurance advice,
and nothing here means the business is licensed, insured or compliant. Each item needs confirmation
from the relevant regulator or a qualified professional (BC lawyer, accountant, insurance broker).

The website currently runs an **expression-of-interest list only**: no bookings, reservations,
deposits or payments. Keep it that way until every "Before accepting money" item is ticked.

Last reviewed: 2026-12-03 · Owner: ________

---

## 1. Travel seller / wholesaler rules (BC)
Selling a package of accommodation + transportation to the public may make the organizer a
"travel agent" or "travel wholesaler" under BC's consumer protection framework.

- [ ] Ask **Consumer Protection BC** whether this trip, as structured, requires a travel agent or travel wholesaler licence — get the answer in writing.
- [ ] If a licence is required: obtain it **before** advertising bookable prices or accepting money. Understand trust-account, record-keeping, disclosure and compensation-fund obligations.
- [ ] Alternative structures to evaluate with a lawyer: partnering with a licensed BC travel agency/wholesaler who sells the package and holds customer funds; or families booking accommodation directly while the organizer provides coordination only.
- [ ] Confirm what advertising and price-display rules apply once prices are bookable (e.g. what must be included in an advertised price, how taxes and fees must be shown).

## 2. Passenger transportation
- [ ] Use only a charter operator that holds the authorization required under BC's passenger transportation rules for this intercity charter, plus an NSC safety certificate as applicable. Get copies.
- [ ] The organizer must **not** operate or arrange unlicensed vehicles, or collect fares as a carrier.
- [ ] Certificate of insurance from the operator naming the organizer as additional insured, if available.
- [ ] Written quote and contract: seats (≥36), luggage/ski capacity, return dates, driver hours and rest, driver lodging, winter equipment, fuel/surcharges, gratuities, taxes, cancellation and weather/road-closure terms.
- [ ] Contingency plan for Highway 5 / Coquihalla closures (delay, reroute, extra night) and who pays.

## 3. Insurance
- [ ] Commercial general liability for the organizer (broker advice on limits).
- [ ] Tour-operator / professional (errors & omissions) liability, if available for this activity.
- [ ] Coverage for group activities run by the coordinator (indoor/outdoor, minors present).
- [ ] Recommend (do not sell unless licensed) trip cancellation and medical insurance for participants; disclose clearly that it is not included.
- [ ] Confirm the $1,500 risk allowance actually covers premiums + permits + payment fees + contingency (`internal/pricing/assumptions.json`).

## 4. Supplier contracts
- [ ] Accommodation group-block contract: unit types, max occupancy per unit (planning assumes 6 — **unconfirmed**), cribs, rates incl./excl. taxes and resort fees, attrition and release dates, deposit schedule, cancellation, force majeure.
- [ ] Coordinator lodging (currently **not costed**: `staffUnits: 0`).
- [ ] Activity suppliers / venues (if any): contracts, insurance certificates, age limits.
- [ ] Align every supplier deposit and cancellation deadline with the participant terms so the organizer isn't exposed.

## 5. Participant terms, cancellation and refunds
- [ ] Written participant terms reviewed by a BC lawyer: what's included and excluded, price and taxes, payment schedule, deposit amount, cancellation by participant, cancellation by organizer (minimum numbers), refunds, changes, weather and road closures, conduct, photos, supervision of children.
- [ ] Decide the deposit amount and whether and when it is refundable — **communicate in writing before any payment.**
- [ ] Minimum-participant condition (model: 30 participants for the 20% margin; break-even 21) and the date by which you'll confirm or cancel.
- [ ] Release/waiver and assumption-of-risk wording for activities. Get legal advice on enforceability, especially for minors.
- [ ] Clear statement that **no childcare or supervision** is provided; parents and guardians remain responsible.
- [ ] Accessibility: how requests are handled.

## 6. Consumer protection (online/distance sales)
- [ ] If contracts are concluded online, by email or by phone, confirm BC distance-sales requirements (pre-contract disclosure, copy of contract, cancellation rights and timelines, refund handling).
- [ ] No pressure tactics: no fake scarcity, countdowns or invented testimonials (the site has none).
- [ ] Price shown on the website = price charged, other than disclosed taxes.

## 7. Payments (future — NOT now)
- [ ] Payment processor account in the business's name. Card fees are modelled inside the $1,500 allowance unless `paymentFeeRate` is set.
- [ ] Where customer funds will be held (trust account if licensing requires it), and the refund process.
- [ ] Payment UI must only go live after items 1, 3 and 5 are done.

## 8. Tax
- [ ] Accountant: GST registration (small-supplier threshold) and GST treatment of the package. The model treats **GST as not revenue** and prices are shown **before tax**. Treatment is **unconfirmed** (`taxes.treatmentConfirmed: false`).
- [ ] BC PST and municipal/regional accommodation taxes on the accommodation component: who charges them, and whether supplier rates include them.
- [ ] Whether the price should be shown tax-included once bookable.
- [ ] Business structure, bookkeeping and income-tax treatment of contribution.

## 9. Privacy (PIPA) and anti-spam (CASL)
- [ ] Privacy notice (`sunpeaks/privacy.html`) reviewed. It covers phone, dates, qualification answers and internal lead scoring.
- [ ] Designate a privacy contact; process for access, correction and deletion requests within 30 days.
- [ ] Google Sheet: shared only with organizers, 2-step verification on, no public link. Note that Google may store data outside Canada (disclosed).
- [ ] Retention: delete interest-list data 12 months after the go/no-go decision (calendar reminder).
- [ ] CASL: trip-status emails rely on the visitor's request. Promotional emails go **only** to people who ticked the unticked consent box. Every email identifies the sender, includes a mailing address and contact, and has a working unsubscribe link honoured within 10 business days.
- [ ] Keep consent records (wording, version, timestamp) — the backend stores these.
- [ ] Breach response plan (PIPA notification).

## 10. Marketing claims
- [ ] Re-verify every lift-ticket price and resort quotation on the official sites before each publish (`sunpeaks/comparison-data.js`, `checkedOn`). **Whistler Blackcomb prices are unverified** and shown as "Check current resort pricing".
- [ ] Don't use Sun Peaks Resort or other resorts' logos, trademarks or photography without permission. Avoid implying endorsement (a disclaimer is on the site).
- [ ] Use only photography you have rights to, and written permission for any identifiable people (especially children).
- [ ] No claims of being licensed, insured, bonded or "guaranteed" until verified.

## 11. Operations
- [ ] Coordinator: background check / vulnerable-sector check if working around children; first aid.
- [ ] Emergency plan: contacts, medical, lost child, evacuation, road closure.
- [ ] Participant information form at booking (emergency contacts, allergies, medical needs) — collected only after booking, with its own privacy notice.
- [ ] Final headcount, rooming list and seat plan; coach ≥36 seats (40 participants + staff exceeds 36).
