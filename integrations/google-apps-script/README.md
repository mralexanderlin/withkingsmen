# Waitlist backend: Google Sheet + Apps Script (production)

GitHub Pages only serves static files, so the waitlist needs a small backend.
This one is free, needs no API keys in the website, and stores responses in a
**private Google Sheet** that only you (and people you share it with) can open.

## Setup (≈10 minutes)

1. Create a new Google Sheet, e.g. **“Sun Peaks Waitlist — PRIVATE”**. Don’t share it publicly.
2. In the sheet: **Extensions → Apps Script**. Delete the sample code and paste in the whole of [`Code.gs`](Code.gs). Save.
3. In the function dropdown pick **`setup`** and click **Run**. Approve the permissions prompt
   (it’s your own script accessing your own sheet). This creates the `Waitlist` and `Summary` tabs.
4. **Deploy → New deployment → Select type: Web app**
   - Description: `waitlist v1`
   - Execute as: **Me**
   - Who has access: **Anyone** *(required so families’ browsers can submit; they can only add rows, never read them)*
   - Click **Deploy** and copy the **Web app URL** (ends in `/exec`).
5. Open `sunpeaks/config.js` and set:
   ```js
   waitlist: { endpoint: "https://script.google.com/macros/s/XXXXXXXX/exec", devEndpoint: "/api/waitlist" },
   ```
6. Commit and push. Submit a test response on the live site and confirm a row appears. Delete the test row.

Optional: **Project Settings → Script properties → `NOTIFY_EMAIL`** = your email to get a short note on each new signup.

## Updating the script later

Edit `Code.gs`, then **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**.
The URL stays the same. (Creating a *new* deployment changes the URL.)

## Accessing and exporting submissions

- Open the sheet. The **Summary** tab answers the key question — how many families
  (and people) said *Yes* / *Maybe* to the proposed price — plus skiing interest and age mix.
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
