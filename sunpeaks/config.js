/*
 * Sun Peaks Family Mountain Escape — campaign configuration
 * ---------------------------------------------------------
 * Everything here ships to the browser, so NEVER put secrets (API keys, passwords,
 * admin tokens), costs or margins in this file.
 *
 * PRICES are NOT set here. They come from sunpeaks/pricing-public.js, which is
 * generated from the private assumptions by `npm run build:pricing` and is only
 * written with prices when the internal margin guard passes.
 */
window.SPX_CONFIG = {
  // ---- Trip facts shown on the page
  trip: {
    datesText: "We’re gauging interest in several winter 2027 travel windows. Final dates have not been confirmed.",
    initialGroupSize: 30,            // approximate number of participants in the first group
    // Options offered in the interest form (values are stored; labels are shown).
    // NEEDS APPROVAL: confirm which windows you can realistically source.
    dateOptions: [
      { value: "jan-2027", label: "Late January 2027" },
      { value: "feb-2027-family-day", label: "BC Family Day long weekend (Feb 13–15, 2027)" },
      { value: "feb-2027-other", label: "Another February 2027 weekend" },
      { value: "mar-2027-spring-break", label: "Spring break, March 2027" },
      { value: "dec-2027-holidays", label: "Holiday season 2027/28" },
      { value: "other", label: "Other — tell us in your questions" },
    ],
  },

  // ---- Organizer details (used in the footer and privacy notice)
  organizer: {
    name: "Kingsmen",
    website: "https://withkingsmen.com",
    contactEmail: "hello@withkingsmen.com",
    location: "Vancouver, British Columbia",
  },

  // ---- Privacy
  privacy: {
    retentionText: "We keep interest-list responses for up to 12 months after we decide whether the trip will proceed, then delete them. If you later book, your information is kept as long as needed to deliver the trip and meet legal and accounting requirements.",
    consentVersion: "2026-12-v2",    // bump whenever you change the consent wording
  },

  // ---- Interest-list backend
  // Production: paste your Google Apps Script web-app URL (see
  // integrations/google-apps-script/README.md). It ends in /exec.
  // Leave empty during local development: on localhost the form posts to the
  // bundled dev server (npm run dev), which saves to data/waitlist.jsonl.
  // If this is empty on a live domain, the form will NOT pretend to save:
  // it shows an honest "not accepting responses yet" message instead.
  waitlist: {
    endpoint: "",
    devEndpoint: "/api/waitlist",
  },

  // ---- Analytics (optional). Events are always pushed to window.dataLayer.
  // No names, emails, phone numbers or free text are ever sent to analytics.
  analytics: {
    plausibleDomain: "",             // e.g. "withkingsmen.com" (cookieless, recommended)
    ga4MeasurementId: "",            // e.g. "G-XXXXXXXXXX"
    debug: false,
  },
};
