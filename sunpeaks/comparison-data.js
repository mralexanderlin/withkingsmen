/*
 * Local mountain comparison — verified reference data.
 * Every price must come from the resort's OFFICIAL website, with the URL and date checked.
 * If a price can't be verified, leave `tickets` without it and the page shows
 * "Check current resort pricing". Re-verify before each publishing push.
 * Prices in CAD, before tax, as published on the date checked; resorts change prices without notice.
 */
(typeof window !== "undefined" ? window : globalThis).SPX_COMPARISON = {
  checkedOn: "2026-12-03",
  travelNote: "Approximate driving time from downtown Vancouver in good conditions. Winter road conditions, traffic and stops can add significant time — check DriveBC.",
  mountains: [
    {
      id: "seymour",
      name: "Mount Seymour",
      area: "North Vancouver",
      travel: "≈ 30–45 min",
      format: "Local day trip",
      accommodation: "Not needed — home the same day",
      transport: "Drive yourself (or arrange your own transport)",
      skiing: "Local skiing and snowboarding — a shorter family outing",
      village: "Base-area facilities; no overnight village stay",
      family: "Convenient for families wanting a shorter outing",
      social: "Your own family day",
      bestFor: "Convenient local family ski days and returning home the same day.",
      tickets: [
        { product: "26/27 3Ski Pass — 3 visits", type: "multi-visit", adult: 139, child: 79, childAges: "5–12",
          note: "Valid Sunday 4:30pm – Friday close, excluding holidays; blackout Dec 19, 2026 – Jan 3, 2027 and Feb 13–15, 2027. Plus applicable taxes and fees.",
          source: "https://mtseymour.ca/tickets-passes/3ski-passes" }
      ],
      dayTicketVerified: false,
      pricingUrl: "https://mtseymour.ca/tickets-passes/tickets",
    },
    {
      id: "grouse",
      name: "Grouse Mountain",
      area: "North Vancouver",
      travel: "≈ 20–30 min to the base",
      format: "Local day trip",
      accommodation: "Not needed — home the same day",
      transport: "Drive or transit to the base, then the Skyride",
      skiing: "Skiing alongside sightseeing and other mountain attractions",
      village: "Mountaintop facilities; no overnight village stay",
      family: "Suitable for shorter outings close to the city",
      social: "Your own family day",
      bestFor: "A convenient mountain experience close to Vancouver.",
      tickets: [
        { product: "3 Day+ Pass (any 4 days in 2026/27)", type: "multi-day", adult: 259, child: 119, childAges: "5–12",
          note: "Includes a free bonus fourth day for 2026/27; valid any four days, no blackout dates. Tax treatment not stated on the page.",
          source: "https://www.grousemountain.com/products/3-day-plus-pass" }
      ],
      dayTicketVerified: false,
      pricingUrl: "https://www.grousemountain.com/tickets-passes-winter",
    },
    {
      id: "cypress",
      name: "Cypress Mountain",
      area: "West Vancouver",
      travel: "≈ 30–45 min",
      format: "Local day (or night) trip",
      accommodation: "Not needed — home the same day",
      transport: "Drive yourself (or arrange your own transport)",
      skiing: "Local skiing and snowboarding, with day and night ticket options",
      village: "Day lodge facilities; no overnight village stay",
      family: "Good for families who want to ski without overnight plans",
      social: "Your own family day",
      bestFor: "Skiing without arranging overnight accommodation.",
      tickets: [
        { product: "Full-day lift ticket, bought online in advance", type: "single-day", adult: 119, child: 53, childAges: "6–12",
          note: "Advance online 'current price' — the site says earlier purchase saves more and prices can change. Taxes not included. Youth (13–18) $85; ages 0–5 $12.",
          source: "https://www.cypressmountain.com/downhill-tickets/lift-tickets" }
      ],
      dayTicketVerified: true,
      pricingUrl: "https://www.cypressmountain.com/downhill-tickets/lift-tickets",
    },
    {
      id: "whistler",
      name: "Whistler Blackcomb",
      area: "Whistler",
      travel: "≈ 2 hours",
      format: "Day trip or self-planned resort vacation",
      accommodation: "Needed for an overnight stay — book and pay separately",
      transport: "Drive yourself or book separate transport",
      skiing: "A major destination resort with extensive terrain",
      village: "A full resort village atmosphere",
      family: "Can be an excellent family vacation",
      social: "Your own family trip",
      bestFor: "A big-resort vacation — budget separately for accommodation and travel.",
      tickets: [],
      dayTicketVerified: false,
      pricingUrl: "https://www.whistlerblackcomb.com/plan-your-trip/lift-access/tickets.aspx",
    },
    {
      id: "sunpeaks",
      name: "Sun Peaks",
      area: "Near Kamloops, BC interior",
      travel: "≈ 4.5–5 hours (by our charter)",
      format: "3-night, 4-day family getaway (this proposal)",
      accommodation: "Included — three nights of family accommodation",
      transport: "Included — organized return charter from Metro Vancouver",
      skiing: "Optional. The resort describes itself as “Canada’s second-largest ski area”, with three mountains and 144 trails",
      village: "A “charming ski-through village” (Sun Peaks Resort)",
      family: "Welcome gathering, organized family activities and group experiences",
      social: "Travel and connect with other Metro Vancouver families",
      bestFor: "A destination family getaway with the logistics organized.",
      tickets: [
        { product: "Full-price day ticket (bought on the day)", type: "single-day", adult: 209, child: 105, childAges: "6–12",
          note: "Walk-up rate. The resort says buying online in advance saves up to 40%. Applicable taxes added; $5 Mountain Card fee.",
          source: "https://www.sunpeaksresort.com/ski-ride/tickets-passes/alpine-peaks-cards" },
        { product: "3-Day Alpine Peaks Card", type: "multi-day", adult: 470.25, child: 236.25, childAges: "6–12",
          note: "Any three days, no blackout dates; balance expires April 4, 2027. Applicable taxes added.",
          source: "https://www.sunpeaksresort.com/ski-ride/tickets-passes/alpine-peaks-cards" }
      ],
      dayTicketVerified: true,
      pricingUrl: "https://www.sunpeaksresort.com/ski-ride/tickets-passes/day-tickets",
      factsSource: "https://www.sunpeaksresort.com/",
      isPackage: true,
    },
  ],
};
if (typeof module === "object" && module.exports) module.exports = globalThis.SPX_COMPARISON;
