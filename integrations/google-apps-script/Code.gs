/**
 * Sun Peaks Family Mountain Escape — interest-list backend (Google Apps Script).
 *
 * Receives submissions from sunpeaks/app.js and appends them to a private Google
 * Sheet that only the organizers can open. See README.md in this folder for setup.
 *
 * KEEP IN SYNC with server/waitlist-schema.mjs (validation) and
 * internal/leads/scoring.js (lead score). tests/backend.test.mjs runs this file in a
 * sandbox and checks it produces the same records and scores as the Node versions.
 *
 * PRIVACY: lead scores are written to the sheet only. The web app replies {ok:true}
 * and never returns scores or stored data to the browser.
 *
 * Note: unlike the local dev server, Apps Script stores the estimate the visitor was
 * shown (validated for type and range) rather than re-pricing it. Compare
 * estimateTotal with the calculator if a value looks unusual.
 *
 * Optional Script Properties (Project Settings → Script properties):
 *   NOTIFY_EMAIL  – organizer address for a short "new family" email (no contact details).
 */

var SHEET_NAME = "Interest";
var SUMMARY_SHEET = "Summary";

var COLUMNS = [
  "submittedAt", "name", "email", "phone", "homeArea", "adults", "children", "familySize", "childAges",
  "preferredDates", "dateFlexibility", "skiInterest", "accommodationNeeds", "groupActivityInterest",
  "estimateStatus", "estimateTotal", "estimatePerParticipant", "estimateSupplement", "pricingVersion",
  "priceComfort", "likelihood", "depositReadiness", "questions",
  "leadScore", "leadTier", "scoreVersion",
  "marketingConsent", "marketingConsentText", "marketingConsentAt", "consentVersion",
  "pageUrl", "referrer", "utmSource", "utmMedium", "utmCampaign", "utmContent", "utmTerm"
];

var AREAS = [
  "Vancouver", "Burnaby", "Richmond", "Surrey", "North Vancouver", "West Vancouver",
  "New Westminster", "Coquitlam", "Port Coquitlam", "Port Moody", "Delta / Tsawwassen / Ladner",
  "Langley", "White Rock", "Maple Ridge / Pitt Meadows", "Other Metro Vancouver",
  "Fraser Valley", "Sea-to-Sky / Squamish", "Elsewhere in BC", "Outside BC"
];
var METRO = AREAS.slice(0, 15);
var AGE_VALUES = ["under-3", "3-5", "6-9", "10-12", "13-plus"];
var DATE_VALUES = ["jan-2027", "feb-2027-family-day", "feb-2027-other", "mar-2027-spring-break", "dec-2027-holidays", "other"];
var ACCOM_VALUES = ["separate-bedroom", "crib", "kitchen", "accessibility", "open-to-sharing"];
var OPTIONS = {
  dateFlexibility: ["fixed", "somewhat", "very"],
  skiInterest: ["yes", "some", "maybe", "no"],
  groupActivityInterest: ["most", "some", "independent"],
  priceComfort: ["very-comfortable", "comfortable-depending", "reconsider-price", "just-exploring"],
  likelihood: ["very-likely", "likely", "unsure", "just-exploring"],
  depositReadiness: ["yes", "possibly", "no"]
};
var ESTIMATE_STATUSES = ["priced", "custom", "unavailable", "incomplete"];
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
var PHONE_RE = /^[0-9+().\-\s]{7,25}(\s*(x|ext\.?)\s*\d{1,6})?$/i;

// ---- lead scoring (mirror of internal/leads/scoring.js) ----
var SCORE_VERSION = "2026-12-03.1";
var SCORE_W = {
  priceComfort: { "very-comfortable": 30, "comfortable-depending": 22, "reconsider-price": 6, "just-exploring": 0 },
  likelihood: { "very-likely": 25, "likely": 18, "unsure": 6, "just-exploring": 0 },
  depositReadiness: { "yes": 20, "possibly": 10, "no": 0 },
  dateFlexibility: { "very": 5, "somewhat": 3, "fixed": 1 },
  groupActivityInterest: { "most": 5, "some": 3, "independent": 0 }
};

function score_(r) {
  var total = 0;
  total += SCORE_W.priceComfort[r.priceComfort] || 0;
  total += SCORE_W.likelihood[r.likelihood] || 0;
  total += SCORE_W.depositReadiness[r.depositReadiness] || 0;
  var dates = (r.preferredDates || []).filter(function (d) { return d && d !== "other"; }).length;
  total += Math.min(5, dates > 0 ? 3 + Math.min(2, dates - 1) : 0) + (SCORE_W.dateFlexibility[r.dateFlexibility] || 0);
  total += SCORE_W.groupActivityInterest[r.groupActivityInterest] || 0;
  total += r.estimateStatus === "priced" ? 5 : 2;
  total += METRO.indexOf(r.homeArea) !== -1 ? 5 : (r.homeArea === "Outside BC" ? 0 : 2);
  total = Math.max(0, Math.min(100, total));
  var topPrice = r.priceComfort === "very-comfortable" || r.priceComfort === "comfortable-depending";
  var topLikely = r.likelihood === "very-likely" || r.likelihood === "likely";
  var tier = total >= 75 && topPrice && topLikely ? "Priority" : total >= 50 ? "Warm" : total >= 25 ? "Nurture" : "Exploring";
  return { score: total, tier: tier, version: SCORE_VERSION };
}

function doGet() {
  return json_({ ok: true, service: "sunpeaks-interest-list" });
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    // Bots: honeypot filled or implausibly fast. Reply ok so they move on.
    if ((body.website && String(body.website).trim() !== "") ||
        (typeof body.elapsedMs === "number" && body.elapsedMs < 2500)) {
      return json_({ ok: true });
    }
    var v = validate_(body);
    if (Object.keys(v.errors).length) return json_({ ok: false, error: "validation", errors: v.errors });

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      getSheet_().appendRow(COLUMNS.map(function (c) { return cell_(v.record[c]); }));
    } finally {
      lock.releaseLock();
    }
    notify_(v.record);
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: "server_error" });
  }
}

function validate_(d) {
  var errors = {};
  d = d && typeof d === "object" ? d : {};
  var str = function (x, max) { return typeof x === "string" ? x.trim().slice(0, max) : ""; };
  var list = function (x, allowed) {
    if (!Array.isArray(x)) return [];
    var out = [];
    x.forEach(function (v) { if (typeof v === "string" && allowed.indexOf(v) !== -1 && out.indexOf(v) === -1) out.push(v); });
    return out;
  };
  var num = function (v, max) { return typeof v === "number" && isFinite(v) && v >= 0 && v <= max ? Math.round(v * 100) / 100 : ""; };
  var isInt = function (n) { return typeof n === "number" && isFinite(n) && Math.floor(n) === n; };

  var name = str(d.name, 200);
  var email = str(d.email, 400).toLowerCase();
  var phone = str(d.phone, 40);
  var homeArea = str(d.homeArea, 100);
  var adults = typeof d.adults === "number" ? d.adults : parseInt(d.adults, 10);
  var children = typeof d.children === "number" ? d.children : parseInt(d.children, 10);
  var childAges = Array.isArray(d.childAges) ? d.childAges : [];
  var preferredDates = list(d.preferredDates, DATE_VALUES);
  var accommodationNeeds = list(d.accommodationNeeds, ACCOM_VALUES);
  var questions = str(d.questions, 2000);
  var pick = {};
  Object.keys(OPTIONS).forEach(function (k) { pick[k] = str(d[k], 40); });

  if (!name) errors.name = "Please tell us your name.";
  else if (name.length > 80) errors.name = "Please keep your name under 80 characters.";
  if (!email || !EMAIL_RE.test(email) || email.length > 254) errors.email = "Please enter a valid email address.";
  if (phone && !PHONE_RE.test(phone)) errors.phone = "Please check the phone number, or leave it blank.";
  if (AREAS.indexOf(homeArea) === -1) errors.homeArea = "Please choose your home city.";
  if (!isInt(adults) || adults < 1 || adults > 6) errors.adults = "Please choose between 1 and 6 adults.";
  if (!isInt(children) || children < 0 || children > 6) errors.children = "Please choose between 0 and 6 children.";
  else if (childAges.length !== children || !childAges.every(function (a) { return AGE_VALUES.indexOf(a) !== -1; })) errors.childAges = "Please choose an age range for each child.";
  if (!preferredDates.length) errors.preferredDates = "Please choose at least one travel window.";
  Object.keys(OPTIONS).forEach(function (k) { if (OPTIONS[k].indexOf(pick[k]) === -1) errors[k] = "Please choose one option."; });
  if (questions.length > 1000) errors.questions = "Please keep your note under 1,000 characters.";

  var est = d.estimate && typeof d.estimate === "object" ? d.estimate : {};
  var estimateStatus = ESTIMATE_STATUSES.indexOf(est.status) !== -1 ? est.status : "unavailable";
  var priced = estimateStatus === "priced";
  var utm = d.utm && typeof d.utm === "object" ? d.utm : {};
  var consent = d.marketingConsent === true;
  var now = new Date().toISOString();

  var record = {
    submittedAt: now, name: name, email: email, phone: phone, homeArea: homeArea,
    adults: adults, children: children, familySize: (adults || 0) + (children || 0),
    childAges: isInt(children) && children > 0 ? childAges.slice() : [],
    preferredDates: preferredDates, dateFlexibility: pick.dateFlexibility, skiInterest: pick.skiInterest,
    accommodationNeeds: accommodationNeeds, groupActivityInterest: pick.groupActivityInterest,
    estimateStatus: estimateStatus,
    estimateTotal: priced ? num(est.total, 100000) : "",
    estimatePerParticipant: priced ? num(est.perParticipant, 100000) : "",
    estimateSupplement: priced ? num(est.supplement, 100000) : "",
    pricingVersion: str(est.pricingVersion, 40),
    priceComfort: pick.priceComfort, likelihood: pick.likelihood, depositReadiness: pick.depositReadiness,
    questions: questions,
    marketingConsent: consent ? "yes" : "no",
    marketingConsentText: consent ? str(d.marketingConsentText, 300) : "",
    marketingConsentAt: consent ? now : "",
    consentVersion: str(d.consentVersion, 40),
    pageUrl: str(d.pageUrl, 300), referrer: str(d.referrer, 300),
    utmSource: str(utm.utm_source, 100), utmMedium: str(utm.utm_medium, 100), utmCampaign: str(utm.utm_campaign, 100),
    utmContent: str(utm.utm_content, 100), utmTerm: str(utm.utm_term, 100)
  };
  var s = score_(record);
  record.leadScore = s.score;
  record.leadTier = s.tier;
  record.scoreVersion = s.version;
  return { errors: errors, record: record };
}

/** Lists become "a; b"; neutralise spreadsheet formula injection in user-supplied text. */
function cell_(v) {
  if (Array.isArray(v)) v = v.join("; ");
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(v)) return "'" + v;
  return v === undefined || v === null ? "" : v;
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(COLUMNS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, COLUMNS.length).setFontWeight("bold");
  }
  return sheet;
}

function notify_(r) {
  var to = PropertiesService.getScriptProperties().getProperty("NOTIFY_EMAIL");
  if (!to) return;
  try {
    MailApp.sendEmail(to, "New Sun Peaks interest: " + r.leadTier + " (" + r.adults + "A / " + r.children + "C)",
      "Area: " + r.homeArea + "\nEstimate: " + (r.estimateStatus === "priced" ? "$" + r.estimateTotal : r.estimateStatus) +
      "\nPrice comfort: " + r.priceComfort + "\nLikelihood: " + r.likelihood + "\nDeposit readiness: " + r.depositReadiness +
      "\nLead score: " + r.leadScore + "\n\nOpen the private sheet for contact details.");
  } catch (err) { console.error("notify failed", err); }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function colLetter_(i) {
  var s = "", n = i + 1;
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/**
 * Run once from the editor (select `setup` → Run). Creates the Interest sheet and a
 * Summary tab with live formulas answering: "Is there enough demand at this price?"
 */
function setup() {
  getSheet_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s = ss.getSheetByName(SUMMARY_SHEET) || ss.insertSheet(SUMMARY_SHEET);
  s.clear();
  var W = "'" + SHEET_NAME + "'!";
  var col = function (name) { var L = colLetter_(COLUMNS.indexOf(name)); return W + L + "2:" + L; };
  var cnt = function (name, v) { return "=COUNTIF(" + col(name) + ",\"" + v + "\")"; };
  var ppl = function (name, v) { return "=SUMIF(" + col(name) + ",\"" + v + "\"," + col("familySize") + ")"; };
  var rows = [
    ["Metric", "Families", "Participants"],
    ["All responses", "=COUNTA(" + col("email") + ")", "=SUM(" + col("familySize") + ")"],
    ["Unique emails", "=IFERROR(COUNTUNIQUE(" + col("email") + "),0)", ""],
    ["Adults / children", "=SUM(" + col("adults") + ")", "=SUM(" + col("children") + ")"],
    ["", "", ""],
    ["Tier: Priority", cnt("leadTier", "Priority"), ppl("leadTier", "Priority")],
    ["Tier: Warm", cnt("leadTier", "Warm"), ppl("leadTier", "Warm")],
    ["Tier: Nurture", cnt("leadTier", "Nurture"), ppl("leadTier", "Nurture")],
    ["Tier: Exploring", cnt("leadTier", "Exploring"), ppl("leadTier", "Exploring")],
    ["", "", ""],
    ["Price: very comfortable", cnt("priceComfort", "very-comfortable"), ppl("priceComfort", "very-comfortable")],
    ["Price: comfortable, depending", cnt("priceComfort", "comfortable-depending"), ppl("priceComfort", "comfortable-depending")],
    ["Price: would reconsider", cnt("priceComfort", "reconsider-price"), ppl("priceComfort", "reconsider-price")],
    ["Price: just exploring", cnt("priceComfort", "just-exploring"), ppl("priceComfort", "just-exploring")],
    ["", "", ""],
    ["Likely: very likely", cnt("likelihood", "very-likely"), ppl("likelihood", "very-likely")],
    ["Likely: likely", cnt("likelihood", "likely"), ppl("likelihood", "likely")],
    ["Deposit ready: yes", cnt("depositReadiness", "yes"), ppl("depositReadiness", "yes")],
    ["Deposit ready: possibly", cnt("depositReadiness", "possibly"), ppl("depositReadiness", "possibly")],
    ["", "", ""],
    ["Dates: late Jan 2027", "=COUNTIF(" + col("preferredDates") + ",\"*jan-2027*\")", ""],
    ["Dates: Family Day weekend", "=COUNTIF(" + col("preferredDates") + ",\"*feb-2027-family-day*\")", ""],
    ["Dates: other Feb 2027", "=COUNTIF(" + col("preferredDates") + ",\"*feb-2027-other*\")", ""],
    ["Dates: spring break 2027", "=COUNTIF(" + col("preferredDates") + ",\"*mar-2027-spring-break*\")", ""],
    ["Dates: holidays 2027/28", "=COUNTIF(" + col("preferredDates") + ",\"*dec-2027-holidays*\")", ""],
    ["", "", ""],
    ["Ski: yes, most of us", cnt("skiInterest", "yes"), ""],
    ["Ski: some of us", cnt("skiInterest", "some"), ""],
    ["Ski: undecided", cnt("skiInterest", "maybe"), ""],
    ["Ski: no", cnt("skiInterest", "no"), ""],
    ["", "", ""],
    ["Estimate priced", cnt("estimateStatus", "priced"), ppl("estimateStatus", "priced")],
    ["Needs customized estimate", cnt("estimateStatus", "custom"), ppl("estimateStatus", "custom")],
    ["Open to sharing a unit", "=COUNTIF(" + col("accommodationNeeds") + ",\"*open-to-sharing*\")", ""],
    ["Needs a crib", "=COUNTIF(" + col("accommodationNeeds") + ",\"*crib*\")", ""],
    ["Marketing consent: yes", cnt("marketingConsent", "yes"), ""]
  ];
  s.getRange(1, 1, rows.length, 3).setValues(rows);
  s.getRange(1, 1, 1, 3).setFontWeight("bold");
  s.autoResizeColumn(1);
}
