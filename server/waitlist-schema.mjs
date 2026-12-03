// Server-side validation and normalisation for waitlist submissions.
// Keep in sync with sunpeaks/app.js (client) and
// integrations/google-apps-script/Code.gs (production backend).

export const AREAS = [
  "Vancouver", "Burnaby", "Richmond", "Surrey", "North Vancouver", "West Vancouver",
  "New Westminster", "Coquitlam", "Port Coquitlam", "Port Moody", "Delta / Tsawwassen / Ladner",
  "Langley", "White Rock", "Maple Ridge / Pitt Meadows", "Other Metro Vancouver",
  "Fraser Valley", "Sea-to-Sky / Squamish", "Elsewhere in BC", "Outside BC",
];
export const AGE_VALUES = ["under-3", "3-5", "6-9", "10-12", "13-plus"];
export const CHOICES = ["yes", "maybe", "no"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v) => (typeof v === "number" ? v : parseInt(v, 10));

/** Returns { errors, record }. `record` is only meaningful when errors is empty. */
export function validateSubmission(body) {
  const errors = {};
  const d = body && typeof body === "object" ? body : {};

  const firstName = str(d.firstName, 200);
  const email = str(d.email, 400).toLowerCase();
  const homeArea = str(d.homeArea, 100);
  const adults = int(d.adults);
  const children = int(d.children);
  const childAges = Array.isArray(d.childAges) ? d.childAges.filter((a) => typeof a === "string") : [];
  const skiInterest = str(d.skiInterest, 10);
  const priceInterest = str(d.priceInterest, 10);
  const comments = str(d.comments, 2000);

  if (!firstName) errors.firstName = "Please tell us your first name.";
  else if (firstName.length > 60) errors.firstName = "Please keep your name under 60 characters.";
  if (!email || !EMAIL_RE.test(email) || email.length > 254) errors.email = "Please enter a valid email address.";
  if (!AREAS.includes(homeArea)) errors.homeArea = "Please choose your home city or area.";
  if (!Number.isInteger(adults) || adults < 1 || adults > 6) errors.adults = "Please enter between 1 and 6 adults.";
  if (!Number.isInteger(children) || children < 0 || children > 8) errors.children = "Please enter between 0 and 8 children.";
  if (Number.isInteger(children) && children > 0) {
    if (!childAges.length) errors.childAges = "Please select at least one age range.";
    else if (childAges.length > children) errors.childAges = "More age ranges than children were selected.";
    else if (!childAges.every((a) => AGE_VALUES.includes(a))) errors.childAges = "Please choose from the listed age ranges.";
  }
  if (!CHOICES.includes(skiInterest)) errors.skiInterest = "Please choose Yes, Maybe or No.";
  if (!CHOICES.includes(priceInterest)) errors.priceInterest = "Please choose one option.";
  if (comments.length > 1000) errors.comments = "Please keep your note under 1,000 characters.";

  const utm = d.utm && typeof d.utm === "object" ? d.utm : {};
  const marketingConsent = d.marketingConsent === true;

  const record = {
    submittedAt: new Date().toISOString(),
    firstName,
    email,
    homeArea,
    adults,
    children,
    familySize: (adults || 0) + (children || 0),
    childAges: children > 0 ? [...new Set(childAges)] : [],
    skiInterest,
    priceInterest,
    comments,
    marketingConsent,
    marketingConsentText: marketingConsent ? str(d.marketingConsentText, 300) : "",
    marketingConsentAt: marketingConsent ? new Date().toISOString() : "",
    consentVersion: str(d.consentVersion, 40),
    proposedFamilyPrice: Number(d.proposedFamilyPrice) || "",
    pageUrl: str(d.pageUrl, 300),
    referrer: str(d.referrer, 300),
    utmSource: str(utm.utm_source, 100),
    utmMedium: str(utm.utm_medium, 100),
    utmCampaign: str(utm.utm_campaign, 100),
    utmContent: str(utm.utm_content, 100),
    utmTerm: str(utm.utm_term, 100),
  };
  return { errors, record };
}

/** Bot heuristics: honeypot filled, or submitted implausibly fast. */
export function looksLikeBot(body) {
  if (body && typeof body.website === "string" && body.website.trim() !== "") return true;
  if (body && typeof body.elapsedMs === "number" && body.elapsedMs < 2500) return true;
  return false;
}

export const CSV_COLUMNS = [
  "submittedAt", "firstName", "email", "homeArea", "adults", "children", "familySize", "childAges",
  "skiInterest", "priceInterest", "comments", "marketingConsent", "marketingConsentText",
  "marketingConsentAt", "consentVersion", "proposedFamilyPrice", "pageUrl", "referrer",
  "utmSource", "utmMedium", "utmCampaign", "utmContent", "utmTerm",
];

/** CSV-escape a value and neutralise spreadsheet formula injection. */
export function csvCell(v) {
  let s = Array.isArray(v) ? v.join("; ") : v === undefined || v === null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** Aggregate answers to the core business question (no personal data). */
export function summarize(records) {
  const count = (key) => records.reduce((acc, r) => { acc[r[key]] = (acc[r[key]] || 0) + 1; return acc; }, {});
  const ages = {};
  records.forEach((r) => (r.childAges || []).forEach((a) => { ages[a] = (ages[a] || 0) + 1; }));
  const qualified = records.filter((r) => r.priceInterest === "yes" && r.children > 0 && r.homeArea !== "Outside BC");
  return {
    totalFamilies: records.length,
    totalPeople: records.reduce((s, r) => s + (r.familySize || 0), 0),
    priceInterest: count("priceInterest"),
    skiInterest: count("skiInterest"),
    familySize: count("familySize"),
    childAgeRanges: ages,
    homeArea: count("homeArea"),
    marketingConsent: count("marketingConsent"),
    qualifiedYesFamilies: qualified.length,
    qualifiedYesPeople: qualified.reduce((s, r) => s + r.familySize, 0),
  };
}
