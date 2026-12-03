# withkingsmen — GitHub Pages starter

This repo is a clean, static starter for moving **withkingsmen.com** from Squarespace to GitHub Pages.

## Files
- `index.html` — Home page (edit sections + links)
- `styles.css` — Minimal theme (brand colors easy to tweak)
- `assets/logo.svg` — Placeholder logo
- `404.html` — Friendly not‑found page
- `.nojekyll` — Disables Jekyll processing (keeps things static)
- `CNAME` — Custom domain for GitHub Pages

## Quick deploy
1. Create a repo on GitHub (any name). Push these files to the root of the `main` branch.
2. In **Settings → Pages**, set:
   - Source: **Deploy from a branch**
   - Branch: `main` / **root**
3. Add your custom domain under **Settings → Pages**: `withkingsmen.com`.
4. Ensure `CNAME` exists in the repo with `withkingsmen.com` inside.
5. Point DNS for the apex domain to GitHub (add A records + AAAA records). See below.

## DNS for withkingsmen.com
At Squarespace (or wherever your domain’s DNS is managed):

- **A records** (apex): `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
- **AAAA records** (optional IPv6): add the four GitHub IPv6 addresses from the docs
- **CNAME** for `www` → `withkingsmen.com` (so www redirects to apex)

> After DNS changes, propagation can take a bit. Once active, GitHub will issue HTTPS automatically.

## Content migration notes
Squarespace exports a WordPress‑flavored XML with limited content. Copy/paste design elements and specialty pages manually. Rebuild forms (use a mailto link or a service like Formspree/Google Forms). Download any images you want to keep and place them under `assets/`.

---

Happy shipping.

---

# Sun Peaks Family Mountain Escape — interest-list site (`/sunpeaks/`)

A mobile-first marketing site that collects **qualified expressions of interest**
(no bookings, deposits or payments) for a proposed 4-day / 3-night family getaway to Sun Peaks.
Live URL once deployed: `https://withkingsmen.com/sunpeaks/`

Page flow: hero → what's included → why Sun Peaks → **family price calculator** → **local mountain comparison**
(+ lift-ticket helper) → itinerary → is it right for you? → how we're planning → FAQ (16) → **4-step interest form** → final CTA.

| Path | What it is | Published? |
|---|---|---|
| `sunpeaks/index.html`, `app.js`, `styles.css` | Landing page, calculator, comparison, multi-step form, analytics | yes |
| `sunpeaks/config.js` | **Edit here:** dates/date options, organizer, retention, backend URL, analytics (no prices) | yes |
| `sunpeaks/pricing-engine.js` | Pricing logic (margin, markup, family quotes). No cost figures | yes |
| `sunpeaks/pricing-public.js` | **Generated** customer rate card (prices only) — never edit by hand | yes |
| `sunpeaks/comparison-data.js` | Verified lift-ticket prices with source URLs and date checked | yes |
| `sunpeaks/privacy.html`, `credits.html` | Privacy notice (PIPA/CASL-minded), photo credits | yes |
| `internal/pricing/assumptions.json` | **Private** cost assumptions, 20% target margin, anchor price | no* |
| `internal/finance/sun-peaks-financial-model.xlsx` | Formula-driven financial model (scenarios, sensitivity, family check, supplier log) | no* |
| `internal/suppliers/suppliers.json` | Supplier research log (quote dates, scope, exclusions, status) | no* |
| `internal/leads/scoring.js` | Private lead scoring (0–100, tiers) | no* |
| `internal/admin/` | Private admin dashboard (served by the dev server at `/admin/`) | no* |
| `internal/docs/LEGAL-PRELAUNCH-CHECKLIST.md` | Licensing, transport, insurance, contracts, tax, privacy, CASL checklist | no* |
| `internal/docs/OWNER-TODO.md` | **Start here:** what the organizer still needs to decide or set up before launch | no* |
| `integrations/google-apps-script/` | **Production backend:** private Google Sheet + Apps Script | no* |
| `server/` | Zero-dependency local dev server + shared validation | no* |
| `tests/` | `npm test` — pricing, margin guard, calculator, backend, Apps Script parity | no* |

\* Excluded from the website by `_config.yml`. **If this GitHub repository is public, these files are still readable on GitHub**,
including cost assumptions and margins. Make the repository private, or keep `internal/` in a separate private repo, before sharing it.

## Pricing & the 20% margin guard

- Gross margin = (revenue − costs) ÷ revenue. Markup = (revenue − costs) ÷ costs. They are different numbers.
- Required revenue = costs ÷ (1 − target margin − card-fee rate). Prices round **up** to $…99.
- Revenue excludes GST. Prices are shown before tax; tax treatment is unconfirmed.
- Change costs or the anchor price in `internal/pricing/assumptions.json` (or the admin dashboard), then:
  ```bash
  npm run build:pricing   # prints the model and regenerates sunpeaks/pricing-public.js
  npm run check:pricing   # CI check: rate card in sync with assumptions
  npm run build:workbook  # regenerates the Excel model from the same assumptions (python3 + openpyxl)
  ```
  If the assumptions can't reach the target margin, the build **withholds all public prices** (the calculator shows
  "Request a customized estimate") and exits with code 2 and recommendations. It never lowers the margin silently.
- Additional adult, child and infant rates are configurable (`pricing.rates`). The infant rate is `null`, so under-3s get a
  customized estimate. Families of 1–3 people, and families needing a second unit, get an engine-calculated accommodation
  supplement that keeps them at ≥20%.

## Run locally

```bash
ADMIN_TOKEN=$(openssl rand -hex 24) npm run dev     # Node 18+; no npm install needed
# site:  http://localhost:8787/sunpeaks/
# admin: http://localhost:8787/admin/   (paste the token)
npm test
```
On localhost the form runs in a clearly labelled **development mode** and saves to `data/waitlist.jsonl`
(git-ignored). The dev server listens on 127.0.0.1 only, re-prices each submission server-side, and stores a private
lead score. The visitor only ever gets `{ok:true}`. Admin endpoints need the token (`/api/admin/export.csv`, `/summary`,
`/records`). Saving pricing from the admin is refused unless the margin guard passes.
`npm run dev:fail` simulates a backend outage so you can see the error state.

## Go live (GitHub Pages)

1. Follow `integrations/google-apps-script/README.md` to create the private Sheet and get the `/exec` URL.
2. Put that URL in `sunpeaks/config.js` → `waitlist.endpoint`.
3. Confirm the date options, organizer name and contact email in `config.js`.
4. Re-verify the lift-ticket prices in `comparison-data.js` (update `checkedOn`).
5. Optional: set `analytics.plausibleDomain` or `analytics.ga4MeasurementId`.
6. `npm test`, then commit and push. Test one real submission, then delete the test row.

If `waitlist.endpoint` is empty on the live site the form **does not pretend to save** — it says the list isn't open yet
and offers the contact email.

## Analytics events (no personal data)

`cta_click {location}` · `calculator_change {adults, children, family_size, status}` · `calculator_reset` · `calculator_cta` ·
`compare_scroll` · `interest_form_start` · `interest_step_view {step}` · `interest_validation_error {step, fields}` ·
`interest_submit_attempt` · `interest_submit_success {family size, estimate status, price comfort, likelihood, deposit readiness,
ski interest, home area, marketing consent}` · `interest_submit_error {reason}` · `faq_open {question}` · `share_click`.
Names, emails, phone numbers, written answers and lead scores are never sent to analytics.
