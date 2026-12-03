/*
 * Sun Peaks Family Mountain Escape — pricing engine (single source of truth).
 *
 * Used by:
 *   - internal/scripts/build-pricing.mjs  (trip model + margin guard → public rate card)
 *   - internal/admin/                     (scenario / sensitivity / lead-mix analysis)
 *   - sunpeaks/app.js                     (family price calculator, via familyQuote)
 *   - tests/*.test.mjs
 *
 * Definitions
 *   Gross margin = (revenue − total trip costs) ÷ revenue
 *   Markup       = (revenue − total trip costs) ÷ total trip costs   (NOT the same thing)
 *   Required revenue for target margin m (with card fees f as a share of revenue):
 *       revenue = non-fee costs ÷ (1 − m − f)        (f = 0  →  costs ÷ (1 − m))
 *   Revenue excludes GST / sales taxes collected on behalf of government.
 *
 * This file contains logic only — no cost figures. It is safe to publish.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SPXPricing = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var EPS = 1e-9;
  var AGE_BANDS = ["under-3", "3-5", "6-9", "10-12", "13-plus"];
  var AGE_LABELS = { "under-3": "Under 3", "3-5": "3–5", "6-9": "6–9", "10-12": "10–12", "13-plus": "13+" };

  function round2(n) { return Math.round(n * 100) / 100; }
  function sum(arr, fn) { return arr.reduce(function (s, x) { return s + (fn ? fn(x) : x); }, 0); }

  /** Smallest "charm" price of the form k*increment − offset that is ≥ x (e.g. 789.58 → 799). */
  function roundCharm(x, increment, offset) {
    increment = increment || 50; offset = offset === undefined ? 1 : offset;
    var cents = Math.ceil(round2(x) * 100 - EPS) / 100;
    return Math.ceil((cents + offset) / increment - EPS) * increment - offset;
  }

  function ageToRateKey(age) {
    if (age === "under-3") return "infant";
    if (age === "13-plus") return "teen";
    return "child";
  }

  /** Resolve a configured rate ('base' | 'adult' | number | null) to a number or null. */
  function resolveRate(rates, key, base, depth) {
    depth = depth || 0;
    var r = rates[key];
    if (depth > 3) return null;
    if (r === "base") return base;
    if (r === "adult") return resolveRate(rates, "adult", base, depth + 1);
    if (typeof r === "number" && isFinite(r) && r >= 0) return r;
    return null;
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /** Apply dotted-path overrides, e.g. {"transport.charterAllowance": 9000}. */
  function withOverrides(a, overrides) {
    var c = clone(a);
    Object.keys(overrides || {}).forEach(function (path) {
      var parts = path.split("."), o = c;
      for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]];
      o[parts[parts.length - 1]] = overrides[path];
    });
    return c;
  }

  // ------------------------------------------------------------------ trip
  function plannedGroup(a) {
    var cap = a.accommodation.unitCapacity;
    var fams = [];
    a.group.plannedFamilies.forEach(function (f) {
      for (var i = 0; i < f.count; i++) fams.push({ adults: f.adults, children: f.children });
    });
    var adults = sum(fams, function (f) { return f.adults; });
    var children = sum(fams, function (f) { return f.children; });
    var units = sum(fams, function (f) { return Math.ceil((f.adults + f.children) / cap); });
    return { families: fams.length, adults: adults, children: children, participants: adults + children, units: units };
  }

  function nonFeeCosts(a, participants, units) {
    var acc = a.accommodation;
    var accommodation = (units + (acc.staffUnits || 0)) * acc.nightlyRatePerUnit * acc.nights;
    var transport = a.transport.charterAllowance;
    var fixed = sum(a.fixedCosts, function (c) { return c.amount; });
    var variable = sum(a.variableCostsPerParticipant || [], function (c) { return c.amount; }) * participants;
    return { accommodation: accommodation, transport: transport, fixed: fixed, variable: variable,
             total: accommodation + transport + fixed + variable };
  }

  function tripResult(a, participants, units, revenue) {
    var c = nonFeeCosts(a, participants, units);
    var fees = (a.paymentFeeRate || 0) * revenue;
    var total = c.total + fees;
    var contribution = revenue - total;
    return {
      participants: participants, units: units, revenue: round2(revenue),
      costs: { accommodation: c.accommodation, transport: c.transport, fixed: c.fixed, variable: c.variable, paymentFees: round2(fees), total: round2(total) },
      grossContribution: round2(contribution),
      grossMargin: revenue > 0 ? contribution / revenue : -Infinity,
      markup: total > 0 ? contribution / total : Infinity,
    };
  }

  function requiredRevenue(a, nonFeeTotal) {
    var denom = 1 - a.targetGrossMargin - (a.paymentFeeRate || 0);
    return denom > 0 ? nonFeeTotal / denom : Infinity;
  }

  /**
   * Evaluate a full set of assumptions. Returns the trip model, margin guard result,
   * warnings, recommendations, scenarios, sensitivity, stress tests and family table.
   */
  function evaluate(a, overrides) {
    a = withOverrides(a, overrides);
    var m = a.targetGrossMargin;
    var g = plannedGroup(a);
    var rates = a.pricing.rates;
    var rounding = a.pricing.rounding || {};

    // Planned revenue is linear in the base price: revenue(b) = k*b + c
    var k = 0, c = 0, unpriced = 0;
    [["adult", g.adults], ["child", g.children]].forEach(function (pair) {
      var r = rates[pair[0]];
      var resolvesToBase = r === "base" || (r === "adult" && rates.adult === "base");
      if (resolvesToBase) k += pair[1];
      else if (typeof resolveRate(rates, pair[0], 0) === "number") c += resolveRate(rates, pair[0], 0) * pair[1];
      else unpriced += pair[1];
    });

    var nf = nonFeeCosts(a, g.participants, g.units);
    var reqRev = requiredRevenue(a, nf.total);
    var requiredBase = k > 0 ? (reqRev - c) / k : NaN;
    var suggestedBase = isFinite(requiredBase) ? roundCharm(requiredBase, rounding.increment, rounding.offset) : null;
    var anchor = a.pricing.anchorPricePerParticipant;
    var base = typeof anchor === "number" ? anchor : suggestedBase;
    var revenueAt = function (b) { return k * b + c; };
    var trip = tripResult(a, g.participants, g.units, revenueAt(base));

    var warnings = [], recommendations = [], blocking = [];
    var meets = trip.grossMargin >= m - EPS;
    if (unpriced > 0) blocking.push("Some planned participants have no configured rate.");
    if (!(isFinite(reqRev))) blocking.push("Target margin plus payment-fee rate is 100% or more — impossible to price.");
    if (typeof anchor === "number" && anchor < requiredBase - EPS) {
      blocking.push("Anchor price $" + anchor + " is below the required $" + round2(requiredBase) + " per participant for a " + (m * 100) + "% gross margin.");
    }
    if (!meets) blocking.push("Projected gross margin " + pct(trip.grossMargin) + " is below the " + pct(m) + " target.");
    if (blocking.length) {
      recommendations.push(
        "Increase the price per participant to at least $" + (suggestedBase || "?") + " (lowest charm price meeting the target).",
        "Increase the number of paying participants or improve unit occupancy (more people per unit).",
        "Reduce costs: negotiate the accommodation rate or charter quote, or trim fixed costs.",
        "Change the accommodation configuration (larger units shared by more people).",
        "Reconsider the trip structure (e.g. fewer nights or a different coach size)."
      );
    }

    // Capacity
    var seatsNeeded = g.participants + (a.group.staff || 0);
    if (a.transport.coachSeats < seatsNeeded) {
      warnings.push("Coach has " + a.transport.coachSeats + " seats but " + seatsNeeded + " are needed (participants + staff). Obtain a larger-coach quote.");
    }
    if (a.group.staff && !a.accommodation.staffUnits) {
      warnings.push("Coordinator accommodation is not costed (accommodation.staffUnits = 0). Confirm where staff will stay.");
    }

    // Occupancy dependency: how many units can this revenue support at target margin?
    var unitCost = a.accommodation.nightlyRatePerUnit * a.accommodation.nights;
    var nonUnit = nf.total - nf.accommodation + (a.accommodation.staffUnits || 0) * unitCost;
    var maxUnits = Math.floor((trip.revenue * (1 - m - (a.paymentFeeRate || 0)) - nonUnit) / unitCost + EPS);
    var occupancy = {
      plannedUnits: g.units,
      plannedAveragePerUnit: g.participants / g.units,
      maxUnitsAtTarget: maxUnits,
      minAveragePerUnitAtTarget: maxUnits > 0 ? g.participants / maxUnits : Infinity,
    };
    var allFourUnits = Math.ceil(g.participants / 4);
    var allFour = tripResult(a, g.participants, allFourUnits, trip.revenue);
    occupancy.ifAllFamiliesOfFour = { units: allFourUnits, grossMargin: allFour.grossMargin };
    if (allFour.grossMargin < m - EPS) {
      warnings.push("The " + pct(m) + " margin depends on average occupancy of at least " + occupancy.minAveragePerUnitAtTarget.toFixed(2) +
        " people per unit (≤ " + maxUnits + " units for " + g.participants + " participants). If every family were four people (" +
        allFourUnits + " units) the margin would be " + pct(allFour.grossMargin) + ". Track the real family mix in the admin dashboard.");
    }

    // Stress tests
    var stress = [];
    if (a.transport.stressTestAllowance) {
      stress.push(stressCase(a, "Charter at $" + a.transport.stressTestAllowance.toLocaleString("en-CA"), { "transport.charterAllowance": a.transport.stressTestAllowance }, base, k, c));
    }
    stress.push(stressCase(a, "Accommodation +10%", { "accommodation.nightlyRatePerUnit": a.accommodation.nightlyRatePerUnit * 1.1 }, base, k, c));
    stress.forEach(function (s) {
      if (!s.meetsTarget) warnings.push("Stress test — " + s.label + ": margin " + pct(s.grossMargin) + " at $" + base + "; required price $" + s.suggestedBase + ".");
    });

    // Scenarios by participant count (units scale with planned average occupancy)
    var avgOcc = g.participants / g.units;
    var perParticipantRevenue = trip.revenue / g.participants;
    var scenarioFor = function (P) {
      var units = Math.ceil(P / avgOcc - EPS);
      var r = tripResult(a, P, units, perParticipantRevenue * P);
      var reqP = requiredRevenue(a, nonFeeCosts(a, P, units).total) / P;
      return {
        participants: P, units: units, revenue: r.revenue, totalCosts: r.costs.total, grossContribution: r.grossContribution,
        grossMargin: r.grossMargin, markup: r.markup, requiredPricePerParticipant: round2(reqP),
        suggestedPrice: roundCharm(reqP, rounding.increment, rounding.offset),
        meetsTarget: r.grossMargin >= m - EPS, coachSeatsOk: a.transport.coachSeats >= P + (a.group.staff || 0),
      };
    };
    var scenarios = (a.scenarioParticipants || [20, 25, 30, 35, 40]).map(scenarioFor);
    var breakEven = null, minForTarget = null;
    for (var P = 1; P <= 200; P++) {
      var s = scenarioFor(P);
      if (breakEven === null && s.grossMargin >= -EPS) breakEven = P;
      if (minForTarget === null && s.meetsTarget) minForTarget = P;
      if (breakEven !== null && minForTarget !== null) break;
    }

    // Sensitivity: nightly rate × charter cost → margin at current base price, and required price
    var sens = a.sensitivity || { nightlyRates: [], charterCosts: [] };
    var sensitivity = {
      nightlyRates: sens.nightlyRates, charterCosts: sens.charterCosts,
      grid: sens.nightlyRates.map(function (nr) {
        return sens.charterCosts.map(function (cc) {
          var aa = withOverrides(a, { "accommodation.nightlyRatePerUnit": nr, "transport.charterAllowance": cc });
          var r = tripResult(aa, g.participants, g.units, trip.revenue);
          var req = requiredRevenue(aa, nonFeeCosts(aa, g.participants, g.units).total);
          var reqB = k > 0 ? (req - c) / k : NaN;
          return { nightlyRate: nr, charter: cc, grossMargin: r.grossMargin, meetsTarget: r.grossMargin >= m - EPS,
                   requiredPrice: round2(reqB), suggestedPrice: roundCharm(reqB, rounding.increment, rounding.offset) };
        });
      }),
    };

    // Family-level economics (all members at base rate) for sizes 1..maxAdults+maxChildren
    // Shared (non-unit) costs spread evenly over planned participants: charter, fixed, variable, staff units.
    var sharedPerParticipant = nonUnit / g.participants;
    var transportPerParticipant = nf.transport / g.participants;
    var maxSize = a.pricing.maxAdults + a.pricing.maxChildren;
    var families = [];
    for (var size = 1; size <= maxSize; size++) {
      var units = Math.ceil(size / a.accommodation.unitCapacity);
      var famCost = units * unitCost + size * sharedPerParticipant;
      var floor = famCost / (1 - m - (a.paymentFeeRate || 0));
      var std = size >= a.pricing.standardPartySize.min && size <= a.pricing.standardPartySize.max && units === 1;
      var atBase = size * base;
      var policy = size < a.pricing.standardPartySize.min ? a.pricing.smallPartyPolicy : a.pricing.largePartyPolicy;
      var minimum = std ? null : roundCharm(floor, rounding.increment, rounding.offset);
      var price = std ? atBase : (policy === "supplement" ? Math.max(atBase, minimum) : null);
      families.push({
        size: size, units: units, standard: std, policy: std ? "standard" : policy,
        allocatedCost: round2(famCost), floorAtTarget: round2(floor), minimumPrice: minimum,
        priceAllBase: atBase, price: price,
        familyMargin: price ? (price - famCost - (a.paymentFeeRate || 0) * price) / price : null,
        shares: {
          accommodation: (units * unitCost) / famCost,
          transport: (size * transportPerParticipant) / famCost,
          other: 1 - (units * unitCost) / famCost - (size * transportPerParticipant) / famCost,
        },
      });
    }

    return {
      version: a.version, currency: a.currency, targetGrossMargin: m,
      planned: g,
      basePricePerParticipant: base, anchorPricePerParticipant: anchor,
      requiredPricePerParticipant: round2(requiredBase), suggestedPricePerParticipant: suggestedBase,
      requiredRevenue: round2(reqRev),
      trip: trip,
      referenceFamily: { adults: 2, children: 2, price: 4 * base },
      passes: blocking.length === 0,
      blocking: blocking, warnings: warnings, recommendations: recommendations,
      occupancy: occupancy, stressTests: stress, scenarios: scenarios,
      breakEvenParticipants: breakEven, minParticipantsForTarget: minForTarget,
      sensitivity: sensitivity, families: families,
    };
  }

  function stressCase(a, label, overrides, base, k, c) {
    var aa = withOverrides(a, overrides);
    var g = plannedGroup(aa);
    var r = tripResult(aa, g.participants, g.units, k * base + c);
    var req = requiredRevenue(aa, nonFeeCosts(aa, g.participants, g.units).total);
    var reqB = (req - c) / k;
    return { label: label, overrides: overrides, grossMargin: r.grossMargin, meetsTarget: r.grossMargin >= aa.targetGrossMargin - EPS,
             requiredPrice: round2(reqB), suggestedBase: roundCharm(reqB, (aa.pricing.rounding || {}).increment, (aa.pricing.rounding || {}).offset) };
  }

  function pct(x) { return isFinite(x) ? (x * 100).toFixed(1) + "%" : "n/a"; }

  // ------------------------------------------------------ public rate card
  /** Build the customer-facing rate card. Contains prices only — never costs or margins. */
  function buildPublicCard(a, ev, generatedAt) {
    var ok = ev.passes;
    var base = ok ? ev.basePricePerParticipant : null;
    var rates = a.pricing.rates;
    var card = {
      pricingAvailable: ok,
      currency: a.currency,
      assumptionsVersion: a.version,
      generatedAt: generatedAt || new Date().toISOString(),
      basePricePerParticipant: base,
      referenceFamily: ok ? { adults: 2, children: 2, price: ev.referenceFamily.price } : null,
      rates: ok ? {
        adult: resolveRate(rates, "adult", base),
        child: resolveRate(rates, "child", base),
        teen: resolveRate(rates, "teen", base),
        infant: resolveRate(rates, "infant", base),
      } : null,
      unitCapacity: a.accommodation.unitCapacity,
      standardPartySize: a.pricing.standardPartySize,
      maxAdults: a.pricing.maxAdults,
      maxChildren: a.pricing.maxChildren,
      familyMinimums: {},
      allocationShares: {},
      taxes: { included: false, treatmentConfirmed: !!a.taxes.treatmentConfirmed },
    };
    if (ok) {
      ev.families.forEach(function (f) {
        if (!f.standard) card.familyMinimums[f.size] = f.policy === "supplement" ? f.minimumPrice : null;
        card.allocationShares[f.size] = {
          accommodation: Math.round(f.shares.accommodation * 1000) / 1000,
          transport: Math.round(f.shares.transport * 1000) / 1000,
          other: Math.round(f.shares.other * 1000) / 1000,
        };
      });
    }
    return card;
  }

  // ---------------------------------------------------------- family quote
  /**
   * Price a family against the public rate card.
   * family = { adults: n, childAges: ["3-5", "6-9", ...] }
   * status: "priced" | "custom" | "incomplete" | "invalid" | "unavailable"
   */
  function familyQuote(card, family) {
    var adults = family.adults, ages = family.childAges || [];
    if (!card || !card.pricingAvailable) {
      return { status: "unavailable", reasons: ["Pricing is being finalized. Request a customized estimate and we’ll be in touch."] };
    }
    if (!(adults >= 1 && adults <= card.maxAdults && Math.floor(adults) === adults) || ages.length > card.maxChildren) {
      return { status: "invalid", reasons: ["Please choose 1–" + card.maxAdults + " adults and up to " + card.maxChildren + " children."] };
    }
    if (ages.some(function (x) { return AGE_BANDS.indexOf(x) === -1; })) {
      return { status: "incomplete", reasons: ["Select an age range for each child to see your estimate."] };
    }
    var size = adults + ages.length;
    var units = Math.ceil(size / card.unitCapacity);
    var lines = [];
    var add = function (label, qty, rate) { lines.push({ label: label, qty: qty, rate: rate, amount: qty * rate }); };
    var counts = { child: 0, teen: 0, infant: 0 };
    ages.forEach(function (age) { counts[ageToRateKey(age)]++; });

    var missing = [];
    if (card.rates.adult === null) missing.push("adults");
    if (counts.child && card.rates.child === null) missing.push("children aged 3–12");
    if (counts.teen && card.rates.teen === null) missing.push("teens aged 13+");
    if (counts.infant && card.rates.infant === null) missing.push("children under 3");
    if (missing.length) {
      return { status: "custom", size: size, units: units,
               reasons: ["Pricing for " + missing.join(" and ") + " is still being confirmed with our suppliers."] };
    }
    add("Adult", adults, card.rates.adult);
    if (counts.teen) add("Teen (13+)", counts.teen, card.rates.teen);
    if (counts.child) add("Child (3–12)", counts.child, card.rates.child);
    if (counts.infant) add("Child (under 3)", counts.infant, card.rates.infant);
    var subtotal = sum(lines, function (l) { return l.amount; });
    var total = subtotal, supplement = 0, notes = [];

    var std = size >= card.standardPartySize.min && size <= card.standardPartySize.max && units === 1;
    if (!std) {
      var min = card.familyMinimums[size];
      if (min === null || min === undefined) {
        return { status: "custom", size: size, units: units,
                 reasons: [units > 1 ? "Families of " + size + " may need more than one unit — we’ll prepare a customized estimate."
                                     : "Smaller families may share a larger unit or need a single-family supplement — we’ll prepare a customized estimate."] };
      }
      if (min > subtotal) {
        supplement = min - subtotal;
        total = min;
        lines.push({ label: units > 1 ? "Estimated second-unit supplement" : "Estimated private-unit supplement", qty: 1, rate: supplement, amount: supplement, isSupplement: true });
      }
      notes.push(units > 1
        ? "Your family may need " + units + " accommodation units. The supplement is an estimate and will be confirmed with the property."
        : "Accommodation is priced per unit, so smaller families include an estimated private-unit supplement. Sharing a larger unit with another family may be possible — tell us in the form.");
    }

    var shares = card.allocationShares[size];
    var allocation = shares ? {
      accommodation: Math.round(total * shares.accommodation),
      transport: Math.round(total * shares.transport),
    } : null;
    if (allocation) allocation.other = total - allocation.accommodation - allocation.transport;

    return { status: "priced", adults: adults, children: ages.length, size: size, units: units,
             lines: lines, subtotal: subtotal, supplement: supplement, total: total,
             perParticipant: total / size, allocation: allocation, notes: notes };
  }

  return {
    AGE_BANDS: AGE_BANDS, AGE_LABELS: AGE_LABELS,
    roundCharm: roundCharm, evaluate: evaluate, buildPublicCard: buildPublicCard, familyQuote: familyQuote,
    plannedGroup: plannedGroup, withOverrides: withOverrides, tripResult: tripResult, requiredRevenue: requiredRevenue,
    nonFeeCosts: nonFeeCosts, pct: pct,
  };
});
