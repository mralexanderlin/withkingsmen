# Interest-list backend: Google Sheet + Apps Script (production)

GitHub Pages only serves static files, so the interest list needs a small backend.
This one is free, needs no API keys in the website, and stores responses in a
**private Google Sheet** that only you (and people you share it with) can open.

## Setup (≈10 minutes)

1. Create a new Google Sheet, e.g. **“Sun Peaks Interest List — PRIVATE”**. Don’t share it publicly.
2. In the sheet: **Extensions → Apps Script**. Delete the sample code and paste in the whole of [`Code.gs`](Code.gs). Save.
3. In the function dropdown pick **`setup`** and click **Run**. Approve the permissions prompt
   (it’s your own script accessing your own sheet). This creates the `Interest` and `Summary` tabs.
   (Upgrading from the first version? The new columns go into a new `Interest` tab; the old `Waitlist` tab is left untouched.)
4. **Deploy → New deployment → Select type: Web app**
   - Description: `interest list v2`
   - Execute as: **Me**
   - Who has access: **Anyone** *(required so families’ browsers can submit; they can only add rows, never read them)*
   - Click **Deploy** and copy the **Web app URL** (ends in `/exec`).
5. Open `sunpeaks/config.js` and set:
   ```js
   waitlist: { endpoint: "https://script.google.com/macros/s/XXXXXXXX/exec", devEndpoint: "/api/waitlist" },
   ```
6. Commit and push. Submit a test response on the live site and confirm a row appears. Delete the test row.

Optional: **Project Settings → Script properties → `NOTIFY_EMAIL`** = your email to get a short note on each new response (tier, family size and answers — no contact details).

## Updating the script later

Edit `Code.gs`, then **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**.
The URL stays the same. (Creating a *new* deployment changes the URL.)

## Accessing and exporting submissions

- Open the sheet. The **Summary** tab shows families and participants by lead tier, price comfort,
  likelihood, deposit readiness, preferred dates, ski interest and accommodation needs.
- Each row includes a private `leadScore` (0–100) and `leadTier` (Priority / Warm / Nurture / Exploring).
  These are **never** returned to the visitor. Keep the sheet private.
- For charts, the lead-mix margin projection and a sortable lead table, download the CSV and open it in the
  private admin dashboard (`npm run dev` → `http://localhost:8787/admin/` → "From a CSV file"). The file is
  processed in your browser only.
- **File → Download → CSV / Excel** to export.
- Only send promotional emails to rows where `marketingConsent = yes`. Everyone else
  should only receive messages about this specific trip’s status.
- To honour a deletion request, delete that person’s row (and any exported copies).

## Security notes

- The web-app URL is public by design (it’s in the page source). It can only append
  validated rows; it never returns data. Honeypot + timing checks filter basic bots.
- Text starting with `= + - @` is prefixed with `'` so it can’t run as a spreadsheet formula.
- If spam ever becomes a problem, add Cloudflare Turnstile or reCAPTCHA (verify the token in `doPost`
  using a secret stored in Script properties — never in `config.js`).

## Keeping it in sync

`Code.gs` duplicates the validation in `server/waitlist-schema.mjs` and the scoring in
`internal/leads/scoring.js`. `npm test` runs `Code.gs` in a sandbox and fails if they disagree. If you change
the form's date options (`sunpeaks/config.js`), update `DATE_VALUES` in both backends.

Apps Script stores the estimate the visitor was shown (type and range checked). The local dev server
re-prices every submission from the public rate card. If a row's `estimateTotal` looks unusual, check it
against the calculator.
