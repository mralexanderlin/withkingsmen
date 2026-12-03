// Server-side validation and normalisation for interest-list submissions.
// Keep in sync with sunpeaks/app.js (client) and
// integrations/google-apps-script/Code.gs (production backend) — tests/backend.test.mjs
// runs the same inputs through this file and Code.gs and checks they agree.

import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const Scoring = require("../internal/leads/scoring.js");

export const AREAS = [
  "Vancouver", "Burnaby", "Richmond", "Surrey", "North Vancouver", "West Vancouver",
  "New Westminster", "Coquitlam", "Port Coquitlam", "Port Moody", "Delta / Tsawwassen / Ladner",
  "Langley", "White Rock", "Maple Ridge / Pitt Meadows", "Other Metro Vancouver",
  "Fraser Valley", "Sea-to-Sky / Squamish", "Elsewhere in BC", "Outside BC",
];
export const AGE_VALUES = ["under-3", "3-5", "6-9", "10-12", "13-plus"];
// Must match SPX_CONFIG.trip.dateOptions values in sunpeaks/config.js.
export const DATE_VALUES = ["jan-2027", "feb-2027-family-day", "feb-2027-other", "mar-2027-spring-break", "dec-2027-holidays", "other"];
export const ACCOM_VALUES = ["separate-bedroom", "crib", "kitchen", "accessibility", "open-to-sharing"];
export const OPTIONS = {
  dateFlexibility: ["fixed", "somewhat", "very"],
  skiInterest: ["yes", "some", "maybe", "no"],
  groupActivityInterest: ["most", "some", "independent"],
  priceComfort: ["very-comfortable", "comfortable-depending", "reconsider-price", "just-exploring"],
  likelihood: ["very-likely", "likely", "unsure", "just-exploring"],
  depositReadiness: ["yes", "possibly", "no"],
};
export const ESTIMATE_STATUSES = ["priced", "custom", "unavailable", "incomplete"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[0-9+().\-\s]{7,25}(\s*(x|ext\.?)\s*\d{1,6})?$/i;

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v) => (typeof v === "number" ? v : parseInt(v, 10));
const list = (v, allowed) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === "string" && allowed.includes(x)))] : []);
const num = (v, max) => (typeof v === "number" && isFinite(v) && v >= 0 && v <= max ? Math.round(v * 100) / 100 : "");

/** Returns { errors, record }. `record` is only meaningful when errors is empty. */
export function validateSubmission(body) {
  const errors = {};
  const d = body && typeof body === "object" ? body : {};

  const name = str(d.name, 200);
  const email = str(d.email, 400).toLowerCase();
  const phone = str(d.phone, 40);
  const homeArea = str(d.homeArea, 100);
  const adults = int(d.adults);
  const children = int(d.children);
  const childAges = Array.isArray(d.childAges) ? d.childAges : [];
  const preferredDates = list(d.preferredDates, DATE_VALUES);
  const accommodationNeeds = list(d.accommodationNeeds, ACCOM_VALUES);
  const questions = str(d.questions, 2000);
  const pick = {};
  Object.keys(OPTIONS).forEach((k) => { pick[k] = str(d[k], 40); });

  if (!name) errors.name = "Please tell us your name.";
  else if (name.length > 80) errors.name = "Please keep your name under 80 characters.";
  if (!email || !EMAIL_RE.test(email) || email.length > 254) errors.email = "Please enter a valid email address.";
  if (phone && !PHONE_RE.test(phone)) errors.phone = "Please check the phone number, or leave it blank.";
  if (!AREAS.includes(homeArea)) errors.homeArea = "Please choose your home city.";
  if (!Number.isInteger(adults) || adults < 1 || adults > 6) errors.adults = "Please choose between 1 and 6 adults.";
  if (!Number.isInteger(children) || children < 0 || children > 6) errors.children = "Please choose between 0 and 6 children.";
  else if (childAges.length !== children || !childAges.every((a) => AGE_VALUES.includes(a))) errors.childAges = "Please choose an age range for each child.";
  if (!preferredDates.length) errors.preferredDates = "Please choose at least one travel window.";
  Object.keys(OPTIONS).forEach((k) => { if (!OPTIONS[k].includes(pick[k])) errors[k] = "Please choose one option."; });
  if (questions.length > 1000) errors.questions = "Please keep your note under 1,000 characters.";

  const est = d.estimate && typeof d.estimate === "object" ? d.estimate : {};
  const estimateStatus = ESTIMATE_STATUSES.includes(est.status) ? est.status : "unavailable";
  const utm = d.utm && typeof d.utm === "object" ? d.utm : {};
  const consent = d.marketingConsent === true;
  const now = new Date().toISOString();

  const record = {
    submittedAt: now,
    name, email, phone, homeArea,
    adults, children,
    familySize: (adults || 0) + (children || 0),
    childAges: Number.isInteger(children) && children > 0 ? childAges.slice() : [],
    preferredDates,
    dateFlexibility: pick.dateFlexibility,
    skiInterest: pick.skiInterest,
    accommodationNeeds,
    groupActivityInterest: pick.groupActivityInterest,
    estimateStatus,
    estimateTotal: estimateStatus === "priced" ? num(est.total, 100000) : "",
    estimatePerParticipant: estimateStatus === "priced" ? num(est.perParticipant, 100000) : "",
    estimateSupplement: estimateStatus === "priced" ? num(est.supplement, 100000) : "",
    pricingVersion: str(est.pricingVersion, 40),
    priceComfort: pick.priceComfort,
    likelihood: pick.likelihood,
    depositReadiness: pick.depositReadiness,
    questions,
    marketingConsent: consent ? "yes" : "no",
    marketingConsentText: consent ? str(d.marketingConsentText, 300) : "",
    marketingConsentAt: consent ? now : "",
    consentVersion: str(d.consentVersion, 40),
    pageUrl: str(d.pageUrl, 300),
    referrer: str(d.referrer, 300),
    utmSource: str(utm.utm_source, 100),
    utmMedium: str(utm.utm_medium, 100),
    utmCampaign: str(utm.utm_campaign, 100),
    utmContent: str(utm.utm_content, 100),
    utmTerm: str(utm.utm_term, 100),
  };
  const s = Scoring.score(record);
  record.leadScore = s.score;
  record.leadTier = s.tier;
  record.scoreVersion = s.version;
  return { errors, record };
}

/** Bot heuristics: honeypot filled, or submitted implausibly fast. */
export function looksLikeBot(body) {
  if (body && typeof body.website === "string" && body.website.trim() !== "") return true;
  if (body && typeof body.elapsedMs === "number" && body.elapsedMs < 2500) return true;
  return false;
}

export const CSV_COLUMNS = [
  "submittedAt", "name", "email", "phone", "homeArea", "adults", "children", "familySize", "childAges",
  "preferredDates", "dateFlexibility", "skiInterest", "accommodationNeeds", "groupActivityInterest",
  "estimateStatus", "estimateTotal", "estimatePerParticipant", "estimateSupplement", "pricingVersion",
  "priceComfort", "likelihood", "depositReadiness", "questions",
  "leadScore", "leadTier", "scoreVersion",
  "marketingConsent", "marketingConsentText", "marketingConsentAt", "consentVersion",
  "pageUrl", "referrer", "utmSource", "utmMedium", "utmCampaign", "utmContent", "utmTerm",
];

/** CSV-escape a value and neutralise spreadsheet formula injection. */
export function csvCell(v) {
  let s = Array.isArray(v) ? v.join("; ") : v === undefined || v === null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function toCsv(records) {
  return [CSV_COLUMNS.join(",")].concat(records.map((r) => CSV_COLUMNS.map((c) => csvCell(r[c])).join(","))).join("\r\n") + "\r\n";
}

/** Aggregate demand (no personal data). */
export function summarize(records) {
  const count = (key) => records.reduce((acc, r) => { const v = r[key]; acc[v] = (acc[v] || 0) + 1; return acc; }, {});
  const countList = (key) => records.reduce((acc, r) => { (r[key] || []).forEach((v) => { acc[v] = (acc[v] || 0) + 1; }); return acc; }, {});
  const people = (rs) => rs.reduce((s, r) => s + (r.familySize || 0), 0);
  const byTier = {};
  Scoring.TIERS.forEach((t) => {
    const rs = records.filter((r) => r.leadTier === t);
    byTier[t] = { families: rs.length, participants: people(rs) };
  });
  return {
    totalFamilies: records.length,
    uniqueEmails: new Set(records.map((r) => r.email)).size,
    totalAdults: records.reduce((s, r) => s + (r.adults || 0), 0),
    totalChildren: records.reduce((s, r) => s + (r.children || 0), 0),
    totalParticipants: people(records),
    leadTiers: byTier,
    preferredDates: countList("preferredDates"),
    dateFlexibility: count("dateFlexibility"),
    priceComfort: count("priceComfort"),
    likelihood: count("likelihood"),
    depositReadiness: count("depositReadiness"),
    skiInterest: count("skiInterest"),
    groupActivityInterest: count("groupActivityInterest"),
    accommodationNeeds: countList("accommodationNeeds"),
    familySize: count("familySize"),
    childAgeRanges: countList("childAges"),
    estimateStatus: count("estimateStatus"),
    homeArea: count("homeArea"),
    marketingConsent: count("marketingConsent"),
  };
}
