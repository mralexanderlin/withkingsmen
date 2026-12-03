/*
 * Sun Peaks Family Mountain Escape — campaign configuration
 * ---------------------------------------------------------
 * Edit the values in this ONE file to change prices, dates, contact details,
 * the waitlist backend and analytics. Everything here ships to the browser,
 * so NEVER put secrets (API keys, passwords, admin tokens) in this file.
 *
 * Values set to null are shown on the page as "To be confirmed".
 */
window.SPX_CONFIG = {
  // ---- Pricing (CAD). Proposed introductory pricing, subject to confirmation.
  pricing: {
    currency: "CAD",
    familyPackagePrice: 2796,       // two adults + two children
    familyPackageAdults: 2,
    familyPackageChildren: 2,
    perPersonBasis: 699,             // preliminary per-person basis for the package
    additionalChildPrice: null,      // e.g. 549  — leave null until confirmed
    additionalAdultPrice: null,      // e.g. 699  — leave null until confirmed
    maxFamilyOccupancy: null,        // e.g. 6    — leave null until confirmed
  },

  // ---- Trip facts shown on the page
  trip: {
    datesText: "We're exploring holiday-season dates in December 2026 and January 2027. Final dates have not been confirmed.",
    initialGroupSize: 30,            // approximate number of participants in the first group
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
    retentionText: "We keep waitlist responses for up to 12 months after we decide whether the trip will proceed, then delete them. If you book, your information is kept as long as needed to deliver the trip and meet legal and accounting requirements.",
    consentVersion: "2026-12-v1",    // bump whenever you change the consent wording
  },

  // ---- Waitlist backend
  // Production: paste your Google Apps Script web-app URL (see
  // integrations/google-apps-script/README.md). It ends in /exec.
  // Leave empty during local development: on localhost the form posts to the
  // bundled dev server (npm run dev), which saves to data/waitlist.jsonl.
  // If this is empty on a live domain, the form will NOT pretend to save:
  // it shows an honest "not connected yet" error instead.
  waitlist: {
    endpoint: "",
    devEndpoint: "/api/waitlist",
  },

  // ---- Analytics (optional). All CTA/form events are always pushed to
  // window.dataLayer (Google Tag Manager-ready). Fill one of these to load a
  // provider directly. Plausible is cookieless and recommended.
  analytics: {
    plausibleDomain: "",             // e.g. "withkingsmen.com"
    ga4MeasurementId: "",            // e.g. "G-XXXXXXXXXX"
    debug: false,                    // true = log every event to the console
  },
};
