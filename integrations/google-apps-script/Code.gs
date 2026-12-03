/**
 * Sun Peaks Family Mountain Escape — waitlist backend (Google Apps Script).
 *
 * Receives waitlist submissions from sunpeaks/app.js and appends them to a
 * private Google Sheet that only the organizers can open. See README.md in
 * this folder for setup. Keep validation in sync with server/waitlist-schema.mjs.
 *
 * Optional Script Properties (Project Settings → Script properties):
 *   NOTIFY_EMAIL  – organizer address to receive a short "new signup" email
 *                   (contains no comments; leave unset to disable).
 */

var SHEET_NAME = "Waitlist";
var SUMMARY_SHEET = "Summary";

var COLUMNS = [
  "submittedAt", "firstName", "email", "homeArea", "adults", "children", "familySize", "childAges",
  "skiInterest", "priceInterest", "comments", "marketingConsent", "marketingConsentText",
  "marketingConsentAt", "consentVersion", "proposedFamilyPrice", "pageUrl", "referrer",
  "utmSource", "utmMedium", "utmCampaign", "utmContent", "utmTerm"
];

var AREAS = [
  "Vancouver", "Burnaby", "Richmond", "Surrey", "North Vancouver", "West Vancouver",
  "New Westminster", "Coquitlam", "Port Coquitlam", "Port Moody", "Delta / Tsawwassen / Ladner",
  "Langley", "White Rock", "Maple Ridge / Pitt Meadows", "Other Metro Vancouver",
  "Fraser Valley", "Sea-to-Sky / Squamish", "Elsewhere in BC", "Outside BC"
];
var AGE_VALUES = ["under-3", "3-5", "6-9", "10-12", "13-plus"];
var CHOICES = ["yes", "maybe", "no"];
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function doGet() {
  return json_({ ok: true, service: "sunpeaks-waitlist" });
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
      var sheet = getSheet_();
      sheet.appendRow(COLUMNS.map(function (c) { return cell_(v.record[c]); }));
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
  var str = function (x, max) { return typeof x === "string" ? x.trim().slice(0, max) : ""; };
  var firstName = str(d.firstName, 200);
  var email = str(d.email, 400).toLowerCase();
  var homeArea = str(d.homeArea, 100);
  var adults = parseInt(d.adults, 10);
  var children = parseInt(d.children, 10);
  var childAges = Array.isArray(d.childAges) ? d.childAges.filter(function (a) { return typeof a === "string"; }) : [];
  var ski = str(d.skiInterest, 10);
  var price = str(d.priceInterest, 10);
  var comments = str(d.comments, 2000);

  if (!firstName) errors.firstName = "Please tell us your first name.";
  else if (firstName.length > 60) errors.firstName = "Please keep your name under 60 characters.";
  if (!email || !EMAIL_RE.test(email) || email.length > 254) errors.email = "Please enter a valid email address.";
  if (AREAS.indexOf(homeArea) === -1) errors.homeArea = "Please choose your home city or area.";
  if (isNaN(adults) || adults < 1 || adults > 6) errors.adults = "Please enter between 1 and 6 adults.";
  if (isNaN(children) || children < 0 || children > 8) errors.children = "Please enter between 0 and 8 children.";
  if (!isNaN(children) && children > 0) {
    if (!childAges.length) errors.childAges = "Please select at least one age range.";
    else if (childAges.length > children) errors.childAges = "More age ranges than children were selected.";
    else if (!childAges.every(function (a) { return AGE_VALUES.indexOf(a) !== -1; })) errors.childAges = "Please choose from the listed age ranges.";
  }
  if (CHOICES.indexOf(ski) === -1) errors.skiInterest = "Please choose Yes, Maybe or No.";
  if (CHOICES.indexOf(price) === -1) errors.priceInterest = "Please choose one option.";
  if (comments.length > 1000) errors.comments = "Please keep your note under 1,000 characters.";

  var utm = d.utm && typeof d.utm === "object" ? d.utm : {};
  var consent = d.marketingConsent === true;
  var now = new Date().toISOString();
  var record = {
    submittedAt: now,
    firstName: firstName,
    email: email,
    homeArea: homeArea,
    adults: adults,
    children: children,
    familySize: (adults || 0) + (children || 0),
    childAges: children > 0 ? childAges.join("; ") : "",
    skiInterest: ski,
    priceInterest: price,
    comments: comments,
    marketingConsent: consent ? "yes" : "no",
    marketingConsentText: consent ? str(d.marketingConsentText, 300) : "",
    marketingConsentAt: consent ? now : "",
    consentVersion: str(d.consentVersion, 40),
    proposedFamilyPrice: Number(d.proposedFamilyPrice) || "",
    pageUrl: str(d.pageUrl, 300),
    referrer: str(d.referrer, 300),
    utmSource: str(utm.utm_source, 100),
    utmMedium: str(utm.utm_medium, 100),
    utmCampaign: str(utm.utm_campaign, 100),
    utmContent: str(utm.utm_content, 100),
    utmTerm: str(utm.utm_term, 100)
  };
  return { errors: errors, record: record };
}

/** Neutralise spreadsheet formula injection in user-supplied text. */
function cell_(v) {
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(v)) return "'" + v;
  return v === undefined || v === null ? "" : v;
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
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
    MailApp.sendEmail(to, "New Sun Peaks waitlist family (" + r.adults + "A / " + r.children + "C)",
      "Area: " + r.homeArea + "\nPrice interest: " + r.priceInterest + "\nSki interest: " + r.skiInterest +
      "\nMarketing consent: " + r.marketingConsent + "\n\nOpen the sheet for details.");
  } catch (err) { console.error("notify failed", err); }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Run once from the editor (select `setup` → Run). Creates the Waitlist sheet
 * and a Summary tab that answers: "Are enough families interested at the
 * proposed price?"
 */
function setup() {
  getSheet_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s = ss.getSheetByName(SUMMARY_SHEET) || ss.insertSheet(SUMMARY_SHEET);
  s.clear();
  var W = "'" + SHEET_NAME + "'!";
  var col = function (name) { var i = COLUMNS.indexOf(name); return W + String.fromCharCode(65 + i) + "2:" + String.fromCharCode(65 + i); };
  var rows = [
    ["Metric", "Value"],
    ["Families on waitlist", "=COUNTA(" + col("email") + ")"],
    ["Unique emails", "=IFERROR(COUNTUNIQUE(" + col("email") + "),0)"],
    ["Total people", "=SUM(" + col("familySize") + ")"],
    ["", ""],
    ["Price: Yes", "=COUNTIF(" + col("priceInterest") + ",\"yes\")"],
    ["Price: Maybe", "=COUNTIF(" + col("priceInterest") + ",\"maybe\")"],
    ["Price: No", "=COUNTIF(" + col("priceInterest") + ",\"no\")"],
    ["People in 'Yes' families", "=SUMIF(" + col("priceInterest") + ",\"yes\"," + col("familySize") + ")"],
    ["People in 'Yes' + 'Maybe' families", "=SUMIF(" + col("priceInterest") + ",\"yes\"," + col("familySize") + ")+SUMIF(" + col("priceInterest") + ",\"maybe\"," + col("familySize") + ")"],
    ["", ""],
    ["Ski: Yes", "=COUNTIF(" + col("skiInterest") + ",\"yes\")"],
    ["Ski: Maybe", "=COUNTIF(" + col("skiInterest") + ",\"maybe\")"],
    ["Ski: No", "=COUNTIF(" + col("skiInterest") + ",\"no\")"],
    ["", ""],
    ["Families with a child under 3", "=COUNTIF(" + col("childAges") + ",\"*under-3*\")"],
    ["Families with a child 3–5", "=COUNTIF(" + col("childAges") + ",\"*3-5*\")"],
    ["Families with a child 6–9", "=COUNTIF(" + col("childAges") + ",\"*6-9*\")"],
    ["Families with a child 10–12", "=COUNTIF(" + col("childAges") + ",\"*10-12*\")"],
    ["Families with a child 13+", "=COUNTIF(" + col("childAges") + ",\"*13-plus*\")"],
    ["", ""],
    ["Families of exactly 2A + 2C", "=COUNTIFS(" + col("adults") + ",2," + col("children") + ",2)"],
    ["Marketing consent: yes", "=COUNTIF(" + col("marketingConsent") + ",\"yes\")"]
  ];
  s.getRange(1, 1, rows.length, 2).setValues(rows);
  s.getRange(1, 1, 1, 2).setFontWeight("bold");
  s.autoResizeColumn(1);
}
