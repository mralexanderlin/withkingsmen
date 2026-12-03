// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../sunpeaks/pricing-engine.js");
const A = require("../internal/pricing/assumptions.json");
const clone = (o) => JSON.parse(JSON.stringify(o));

test("reproduces the planning figures from the brief", () => {
  const ev = E.evaluate(A);
  assert.equal(ev.planned.participants, 30);
  assert.equal(ev.planned.units, 7);
  assert.equal(ev.trip.costs.accommodation, 9450);
  assert.equal(ev.trip.costs.total, 18950);
  assert.equal(ev.requiredRevenue, 23687.5);               // 18,950 / 0.80
  assert.equal(ev.requiredPricePerParticipant, 789.58);
  assert.equal(ev.suggestedPricePerParticipant, 799);
  assert.equal(ev.basePricePerParticipant, 799);
  assert.equal(ev.trip.revenue, 23970);
  assert.equal(ev.trip.grossContribution, 5020);
  assert.equal(Math.round(ev.trip.grossMargin * 1000) / 10, 20.9);
  assert.equal(ev.referenceFamily.price, 3196);
  assert.ok(ev.passes);
});

test("gross margin and markup are different", () => {
  const ev = E.evaluate(A);
  assert.ok(Math.abs(ev.trip.grossMargin - 5020 / 23970) < 1e-12);
  assert.ok(Math.abs(ev.trip.markup - 5020 / 18950) < 1e-12);
  assert.notEqual(ev.trip.grossMargin, ev.trip.markup);
});

test("charm rounding never rounds down", () => {
  assert.equal(E.roundCharm(789.58), 799);
  assert.equal(E.roundCharm(799), 799);
  assert.equal(E.roundCharm(799.01), 849);
  assert.equal(E.roundCharm(750), 799);
  assert.equal(E.roundCharm(748.5), 749);
});

test("margin guard: an anchor below the required price is blocked, not silently accepted", () => {
  const a = clone(A); a.pricing.anchorPricePerParticipant = 749;
  const ev = E.evaluate(a);
  assert.equal(ev.passes, false);
  assert.ok(ev.blocking.some((b) => /below the required/.test(b)));
  assert.ok(ev.recommendations.length >= 4);
  const card = E.buildPublicCard(a, ev);
  assert.equal(card.pricingAvailable, false);
  assert.equal(card.basePricePerParticipant, null);
  assert.equal(card.rates, null);
  assert.equal(E.familyQuote(card, { adults: 2, childAges: ["3-5", "6-9"] }).status, "unavailable");
});

test("margin guard: cost increases that break the anchor withhold public prices", () => {
  const ev = E.evaluate(A, { "transport.charterAllowance": 9000 });
  assert.equal(ev.passes, false);
  assert.ok(ev.trip.grossMargin < 0.2);
  assert.equal(ev.suggestedPricePerParticipant, 899);
});

test("auto pricing (no anchor) always meets the target", () => {
  for (const charter of [5000, 7000, 9000, 12000]) {
    for (const nightly of [350, 450, 600]) {
      const a = clone(A); a.pricing.anchorPricePerParticipant = null;
      const ev = E.evaluate(a, { "transport.charterAllowance": charter, "accommodation.nightlyRatePerUnit": nightly });
      assert.ok(ev.passes, `charter ${charter} nightly ${nightly}`);
      assert.ok(ev.trip.grossMargin >= 0.2 - 1e-9);
    }
  }
});

test("payment fees as % of revenue are grossed up correctly", () => {
  const a = clone(A); a.paymentFeeRate = 0.03; a.pricing.anchorPricePerParticipant = null;
  const ev = E.evaluate(a);
  assert.equal(ev.requiredRevenue, Math.round(18950 / (1 - 0.2 - 0.03) * 100) / 100);
  assert.ok(ev.trip.grossMargin >= 0.2 - 1e-9);
});

test("scenarios, break-even and minimum participants", () => {
  const ev = E.evaluate(A);
  const by = Object.fromEntries(ev.scenarios.map((s) => [s.participants, s]));
  assert.deepEqual(Object.keys(by).map(Number), [20, 25, 30, 35, 40]);
  assert.equal(by[30].meetsTarget, true);
  assert.equal(by[20].meetsTarget, false);
  assert.equal(by[40].coachSeatsOk, false);           // 40 + 1 staff > 36 seats
  assert.equal(ev.minParticipantsForTarget, 30);
  assert.ok(ev.breakEvenParticipants < 30);
});

test("occupancy dependency warning is raised", () => {
  const ev = E.evaluate(A);
  assert.equal(ev.occupancy.maxUnitsAtTarget, 7);
  assert.ok(ev.occupancy.ifAllFamiliesOfFour.grossMargin < 0.2);
  assert.ok(ev.warnings.some((w) => /depends on average occupancy/.test(w)));
});

test("coach capacity warning when a 24-seat vehicle is configured", () => {
  const ev = E.evaluate(A, { "transport.coachSeats": 24 });
  assert.ok(ev.warnings.some((w) => /Coach has 24 seats/.test(w)));
});

// ---------------------------------------------------------------- calculator
const card = E.buildPublicCard(A, E.evaluate(A));

test("reference family prices at $3,196", () => {
  const q = E.familyQuote(card, { adults: 2, childAges: ["3-5", "6-9"] });
  assert.equal(q.status, "priced");
  assert.equal(q.total, 3196);
  assert.equal(q.perParticipant, 799);
  assert.equal(q.supplement, 0);
  assert.equal(q.allocation.accommodation + q.allocation.transport + q.allocation.other, 3196);
});

test("larger single-unit families use per-participant rates", () => {
  assert.equal(E.familyQuote(card, { adults: 2, childAges: ["3-5", "6-9", "10-12"] }).total, 3995);
  assert.equal(E.familyQuote(card, { adults: 2, childAges: ["3-5", "6-9", "10-12", "13-plus"] }).total, 4794);
});

test("small families include an engine-calculated supplement that keeps them at ≥20% margin", () => {
  const ev = E.evaluate(A);
  for (const size of [1, 2, 3]) {
    const fam = ev.families.find((f) => f.size === size);
    assert.ok(fam.familyMargin >= 0.2 - 1e-9, `size ${size}`);
  }
  const q = E.familyQuote(card, { adults: 2, childAges: ["6-9"] });
  assert.equal(q.status, "priced");
  assert.ok(q.supplement > 0);
  assert.equal(q.total, card.familyMinimums[3]);
});

test("families needing a second unit get a step-change supplement, not a linear price", () => {
  const ev = E.evaluate(A);
  const q = E.familyQuote(card, { adults: 3, childAges: ["3-5", "6-9", "6-9", "10-12"] }); // 7 people
  assert.equal(q.status, "priced");
  assert.equal(q.units, 2);
  assert.ok(q.total > 7 * 799);
  assert.ok(ev.families.find((f) => f.size === 7).familyMargin >= 0.2 - 1e-9);
});

test("unconfirmed infant rate → customized estimate, never a fabricated total", () => {
  const q = E.familyQuote(card, { adults: 2, childAges: ["under-3", "6-9"] });
  assert.equal(q.status, "custom");
  assert.equal(q.total, undefined);
});

test("missing child ages → incomplete; invalid counts → invalid", () => {
  assert.equal(E.familyQuote(card, { adults: 2, childAges: ["3-5", ""] }).status, "incomplete");
  assert.equal(E.familyQuote(card, { adults: 0, childAges: [] }).status, "invalid");
  assert.equal(E.familyQuote(card, { adults: 7, childAges: [] }).status, "invalid");
  assert.equal(E.familyQuote(card, { adults: 2, childAges: Array(7).fill("6-9") }).status, "invalid");
});

test("every family size the calculator allows is either priced at ≥ target family margin, standard band, or custom", () => {
  const ev = E.evaluate(A);
  for (let adults = 1; adults <= 6; adults++) {
    for (let kids = 0; kids <= 6; kids++) {
      const q = E.familyQuote(card, { adults, childAges: Array(kids).fill("6-9") });
      assert.ok(["priced", "custom"].includes(q.status));
      if (q.status === "priced") {
        const fam = ev.families.find((f) => f.size === adults + kids);
        assert.equal(q.total, fam.price, `size ${adults + kids}`);
        if (!fam.standard) assert.ok(fam.familyMargin >= 0.2 - 1e-9);
      }
    }
  }
});

test("public rate card never contains cost or margin data", () => {
  const s = JSON.stringify(card);
  for (const word of ["nightlyRate", "charter", "margin", "cost", "18950", "9450", "7000"]) {
    assert.ok(!s.toLowerCase().includes(word.toLowerCase()), word);
  }
});

test("committed public rate card is in sync with assumptions", () => {
  const pub = require("../sunpeaks/pricing-public.js");
  const strip = (c) => ({ ...c, generatedAt: null });
  assert.deepEqual(strip(pub), strip(card));
});
