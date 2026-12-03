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

# Sun Peaks Family Mountain Escape — waitlist site (`/sunpeaks/`)

A single-page, mobile-first marketing site that collects **qualified expressions of interest**
(no bookings, no payments) for a proposed family winter getaway to Sun Peaks.
Live URL once deployed: `https://withkingsmen.com/sunpeaks/`

| Path | What it is |
|---|---|
| `sunpeaks/index.html` | Landing page (hero → why → experience → itinerary → pricing → waitlist → FAQ → final CTA) |
| `sunpeaks/config.js` | **Edit here:** prices, add-on prices (TBC), dates text, organizer/contact, retention, backend URL, analytics |
| `sunpeaks/app.js` | Nav, animations, form validation/submission, analytics events |
| `sunpeaks/privacy.html` | Privacy notice (BC PIPA / CASL-minded) |
| `sunpeaks/img/` | Self-hosted Unsplash-licensed photos + `og-card.jpg` social preview (see `CREDITS.md`) |
| `integrations/google-apps-script/` | **Production backend:** Google Sheet + Apps Script (setup guide inside) |
| `server/` | Zero-dependency local dev server + validation shared logic |

## Run locally

```bash
ADMIN_TOKEN=pick-a-long-random-string npm run dev     # Node 18+; no npm install needed
# open http://localhost:8787/sunpeaks/
```
On localhost the form runs in a clearly labelled **development mode** and saves to `data/waitlist.jsonl`
(git-ignored). Admin access (needs the token):
```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" localhost:8787/api/admin/export.csv -o waitlist.csv
curl -H "Authorization: Bearer $ADMIN_TOKEN" localhost:8787/api/admin/summary
```
`npm run dev:fail` simulates a backend outage so you can see the error state.

## Go live (GitHub Pages)

1. Follow `integrations/google-apps-script/README.md` to create the private Sheet and get the `/exec` URL.
2. Put that URL in `sunpeaks/config.js` → `waitlist.endpoint`.
3. Confirm prices, organizer name and contact email in `config.js` (and the matching text in `privacy.html` if you change the organizer/storage provider).
4. Optional: set `analytics.plausibleDomain` or `analytics.ga4MeasurementId`. Events are always pushed to `window.dataLayer`.
5. Commit and push to the branch GitHub Pages serves. Test one real submission, then delete the test row.

If `waitlist.endpoint` is empty on the live site the form **does not pretend to save** — it tells visitors
the waitlist isn't open yet and offers the contact email.

## Analytics events

`cta_click {location}` · `waitlist_form_start` · `waitlist_submit_attempt` · `waitlist_validation_error {fields}` ·
`waitlist_submit_success {price_interest, ski_interest, adults, children, family_size, child_ages, home_area, marketing_consent}` ·
`waitlist_submit_error {reason}` · `faq_open {question}` · `share_click`. No names, emails or comments are ever sent to analytics.
