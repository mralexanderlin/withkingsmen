/*
 * PRIVATE lead scoring for the Sun Peaks interest list (0–100).
 * Used by server/dev-server.mjs (stored with each record, never returned to visitors),
 * internal/admin/ and tests. The production backend duplicates this logic in
 * integrations/google-apps-script/Code.gs → keep the two in sync (tests/leads.test.mjs).
 *
 * Scores are a planning aid for prioritising follow-up — not a judgement of any family.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SPXLeadScore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var VERSION = "2026-12-03.1";
  var W = {
    priceComfort: { "very-comfortable": 30, "comfortable-depending": 22, "reconsider-price": 6, "just-exploring": 0 },
    likelihood: { "very-likely": 25, "likely": 18, "unsure": 6, "just-exploring": 0 },
    depositReadiness: { "yes": 20, "possibly": 10, "no": 0 },
    dateFlexibility: { "very": 5, "somewhat": 3, "fixed": 1 },
    groupActivityInterest: { "most": 5, "some": 3, "independent": 0 },
  };
  var METRO = ["Vancouver", "Burnaby", "Richmond", "Surrey", "North Vancouver", "West Vancouver",
    "New Westminster", "Coquitlam", "Port Coquitlam", "Port Moody", "Delta / Tsawwassen / Ladner",
    "Langley", "White Rock", "Maple Ridge / Pitt Meadows", "Other Metro Vancouver"];

  function score(r) {
    var parts = {};
    parts.priceComfort = W.priceComfort[r.priceComfort] || 0;
    parts.likelihood = W.likelihood[r.likelihood] || 0;
    parts.depositReadiness = W.depositReadiness[r.depositReadiness] || 0;
    var dates = (r.preferredDates || []).filter(function (d) { return d && d !== "other"; }).length;
    parts.dates = Math.min(5, dates > 0 ? 3 + Math.min(2, dates - 1) : 0) + (W.dateFlexibility[r.dateFlexibility] || 0);
    parts.groupActivity = W.groupActivityInterest[r.groupActivityInterest] || 0;
    parts.priceable = r.estimateStatus === "priced" ? 5 : 2;
    parts.location = METRO.indexOf(r.homeArea) !== -1 ? 5 : (r.homeArea === "Outside BC" ? 0 : 2);
    var total = 0;
    Object.keys(parts).forEach(function (k) { total += parts[k]; });
    total = Math.max(0, Math.min(100, total));

    var topPrice = r.priceComfort === "very-comfortable" || r.priceComfort === "comfortable-depending";
    var topLikely = r.likelihood === "very-likely" || r.likelihood === "likely";
    var tier = total >= 75 && topPrice && topLikely ? "Priority"
      : total >= 50 ? "Warm"
      : total >= 25 ? "Nurture" : "Exploring";
    return { score: total, tier: tier, parts: parts, version: VERSION };
  }

  return { score: score, VERSION: VERSION, WEIGHTS: W, METRO: METRO, TIERS: ["Priority", "Warm", "Nurture", "Exploring"] };
});
