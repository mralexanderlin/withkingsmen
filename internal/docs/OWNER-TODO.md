# What's needed from the organizer — Sun Peaks interest-list launch

Last updated: 2026-12-03. This list is not published on the website (it's in `internal/`), but anyone
who can read the GitHub repository can see it.

The site itself is finished. It can only go live and collect real responses once the
**"Before launch"** items below are done. Everything under **"Before taking money"** can wait until
the interest list shows enough demand.

---

## Before launch (required)

### 1. Decide whether the repository stays public  ⏱ 2 min
`mralexanderlin/withkingsmen` is **public**. The website build hides `internal/`, `server/` and
`integrations/`, but anyone on GitHub can still read the cost assumptions, the 20% margin target,
the lead-scoring rules, the financial model and this list.
- **Option A:** make the repository private. GitHub Pages from a private repository needs a paid
  GitHub plan.
- **Option B:** move `internal/` into a separate private repository.
- **Option C:** accept that these files are visible.

No secrets are in the repository either way: the admin token and Sheet access are never committed.

### 2. Connect the form to a Google Sheet  ⏱ ~10 min
The form refuses to "save" until this is done. On the live site it shows an honest
"not accepting responses yet" message.
Follow `integrations/google-apps-script/README.md`:
1. Create a private Google Sheet.
2. Paste in `Code.gs` and run `setup`.
3. Deploy it as a web app.
4. Paste the `/exec` URL into `waitlist.endpoint` in `sunpeaks/config.js`.
5. Send a test submission.

Send me the URL and I'll add it and test the form end to end.

### 3. Approve the travel-date options  ⏱ 5 min
The form offers these windows in `sunpeaks/config.js` → `trip.dateOptions`:
- Late January 2027
- BC Family Day long weekend (Feb 13–15, 2027)
- Another February 2027 weekend
- Spring break, March 2027
- Holiday season 2027/28
- Other

Remove any window you couldn't realistically source.

### 4. Confirm the published price assumptions  ⏱ 10 min
The site shows **$799 per participant ($3,196 for a family of four)**. That price meets the 20%
margin only under these assumptions, all still estimates:

| Assumption | Current value | If it's wrong |
|---|---|---|
| Group mix | 2 families of 5 + 5 families of 4 (avg 4.29 people per unit) | If every family is 4 people, the margin falls to 15.3%. The engine adds a supplement for families of 1–3, but not for families of 4. |
| Accommodation | $450 per unit per night, up to 6 people per unit, taxes included | If it's 10% higher, the price needs to be $849. |
| Charter | $7,000 return allowance | At $9,000 the price needs to be $899. |
| Coordinator lodging | **Not costed** (`staffUnits: 0`) | Add one unit, or say where the coordinator stays. |
| Admin + risk allowance | $1,000 + $1,500 | — |

Edit `internal/pricing/assumptions.json`, or use the local admin dashboard, then run
`npm run build:pricing`. The build refuses to publish any price below the 20% margin.

### 5. Whistler lift-ticket prices
I couldn't verify them on the official site, so the comparison table says "check current resort
pricing". You can leave it that way, or send me the current numbers from whistlerblackcomb.com.
All the other ticket prices were checked on 2026-12-03. Re-check them before launch if more than a
few weeks have passed.

### 6. Publish
The site is on branch `claude/sun-peaks-waitlist-site-ou7ka3`. GitHub Pages serves the `main`
branch, so the site goes live at `withkingsmen.com/sunpeaks/` once this branch is merged. Ask me to
open a pull request, or merge it yourself.

---

## Nice to have
- **Grouse Mountain photo:** it's a late-season shot with less snow. Swap it if you'd like.
- **Analytics:** set `analytics.plausibleDomain` (cookieless) or `ga4MeasurementId` in
  `sunpeaks/config.js`. If you use GA4, check that the privacy page still matches.
- **Contact email:** check that `hello@withkingsmen.com` is monitored. It's in the footer and the
  privacy notice.

## Before taking any booking, deposit or payment
These steps aren't needed for the interest list. Work through
`internal/docs/LEGAL-PRELAUNCH-CHECKLIST.md`:
- Consumer Protection BC travel-licence question
- a licensed charter operator
- insurance
- supplier contracts
- participant terms
- GST/PST advice

## Running the campaign
- **Responses** land in the Sheet. The **Summary** tab shows totals.
- For lead tiers and CSV export, open the admin dashboard locally (`npm run dev` → `/admin/`) and
  load a CSV exported from the Sheet.
- Promotional emails go **only** to people who ticked the marketing box. Trip-status updates can go
  to everyone who asked to hear about this trip.
