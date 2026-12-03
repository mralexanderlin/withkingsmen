// Interest-list backend: validation, lead scoring, Apps Script parity and the dev server end to end.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, mkdtempSync, readFileSync as rf } from "node:fs";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { validateSubmission, looksLikeBot, csvCell, toCsv, summarize, DATE_VALUES, CSV_COLUMNS } from "../server/waitlist-schema.mjs";

const require = createRequire(import.meta.url);
const Scoring = require("../internal/leads/scoring.js");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const good = () => ({
  name: "Test Parent", email: "Parent@Example.com", phone: "604-555-0100", homeArea: "Burnaby",
  adults: 2, children: 2, childAges: ["3-5", "6-9"],
  preferredDates: ["jan-2027", "feb-2027-family-day"], dateFlexibility: "somewhat", skiInterest: "some",
  accommodationNeeds: ["kitchen"], groupActivityInterest: "most",
  priceComfort: "very-comfortable", likelihood: "very-likely", depositReadiness: "yes",
  questions: "=HYPERLINK(\"x\")", estimate: { status: "priced", total: 3196, perParticipant: 799, supplement: 0, pricingVersion: "v" },
  marketingConsent: false, consentVersion: "2026-12-v2", utm: { utm_source: "fb" }, elapsedMs: 60000, website: "",
});

test("valid submission normalises and scores", () => {
  const { errors, record } = validateSubmission(good());
  assert.deepEqual(errors, {});
  assert.equal(record.email, "parent@example.com");
  assert.equal(record.familySize, 4);
  assert.equal(record.marketingConsent, "no");
  assert.equal(record.marketingConsentAt, "");
  assert.equal(record.leadTier, "Priority");
  assert.ok(record.leadScore >= 90 && record.leadScore <= 100);
});

test("validation errors for each required answer", () => {
  const { errors } = validateSubmission({ adults: 2, children: 2, childAges: ["3-5"] });
  for (const k of ["name", "email", "homeArea", "childAges", "preferredDates", "dateFlexibility", "skiInterest",
    "groupActivityInterest", "priceComfort", "likelihood", "depositReadiness"]) assert.ok(errors[k], k);
  assert.ok(validateSubmission({ ...good(), phone: "call me" }).errors.phone);
  assert.ok(validateSubmission({ ...good(), adults: 7 }).errors.adults);
  assert.ok(validateSubmission({ ...good(), children: 7 }).errors.children);
  assert.deepEqual(validateSubmission({ ...good(), phone: "" }).errors, {});
});

test("marketing consent is opt-in and recorded with wording and time", () => {
  const { record } = validateSubmission({ ...good(), marketingConsent: true, marketingConsentText: "Yes, emails" });
  assert.equal(record.marketingConsent, "yes");
  assert.equal(record.marketingConsentText, "Yes, emails");
  assert.ok(record.marketingConsentAt);
  assert.equal(validateSubmission({ ...good(), marketingConsent: "true" }).record.marketingConsent, "no");
});

test("lead tiers", () => {
  const t = (o) => Scoring.score({ ...validateSubmission(good()).record, ...o }).tier;
  assert.equal(t({}), "Priority");
  assert.equal(t({ priceComfort: "reconsider-price" }), "Warm");          // high score but price not top-two → not Priority
  assert.equal(t({ priceComfort: "reconsider-price", likelihood: "just-exploring", depositReadiness: "no" }), "Nurture"); // 6 + 23 = 29
  assert.equal(t({ priceComfort: "just-exploring", likelihood: "just-exploring", depositReadiness: "no", preferredDates: ["other"], dateFlexibility: "fixed", groupActivityInterest: "independent", homeArea: "Outside BC", estimateStatus: "custom" }), "Exploring");
});

test("bot heuristics", () => {
  assert.equal(looksLikeBot({ website: "spam" }), true);
  assert.equal(looksLikeBot({ elapsedMs: 900 }), true);
  assert.equal(looksLikeBot(good()), false);
});

test("CSV neutralises formula injection and joins lists", () => {
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(csvCell(["a", "b"]), "a; b");
  const csv = toCsv([validateSubmission(good()).record]);
  assert.ok(csv.startsWith(CSV_COLUMNS.join(",")));
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
});

test("summary aggregates without personal data", () => {
  const recs = [validateSubmission(good()).record, validateSubmission({ ...good(), adults: 1, children: 0, childAges: [], priceComfort: "just-exploring" }).record];
  const s = summarize(recs);
  assert.equal(s.totalFamilies, 2);
  assert.equal(s.totalParticipants, 5);
  assert.equal(s.preferredDates["jan-2027"], 2);
  assert.ok(!JSON.stringify(s).includes("example.com"));
});

test("form date options in config match the backend allow-list", () => {
  const ctx = { window: {} };
  vm.runInNewContext(readFileSync(path.join(ROOT, "sunpeaks/config.js"), "utf8"), ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.window.SPX_CONFIG.trip.dateOptions.map((o) => o.value))), DATE_VALUES);
});

// ---------------------------------------------------- Apps Script parity
function loadGs() {
  const ctx = { console };
  vm.runInNewContext(readFileSync(path.join(ROOT, "integrations/google-apps-script/Code.gs"), "utf8"), ctx);
  return ctx;
}

test("Code.gs validates and scores exactly like the Node backend", () => {
  const gs = loadGs();
  assert.deepEqual([...gs.COLUMNS], CSV_COLUMNS);
  assert.equal(gs.SCORE_VERSION, Scoring.VERSION);
  const cases = [
    good(),
    { ...good(), priceComfort: "reconsider-price", homeArea: "Outside BC", estimate: { status: "custom" } },
    { ...good(), adults: 1, children: 0, childAges: [], preferredDates: ["other"], dateFlexibility: "fixed", groupActivityInterest: "independent" },
    { ...good(), phone: "not a phone", childAges: ["3-5"] },
    {},
  ];
  for (const c of cases) {
    const a = validateSubmission(c), b = gs.validate_(JSON.parse(JSON.stringify(c)));
    assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(b.errors))).sort(), Object.keys(a.errors).sort());
    const strip = (r) => { const o = JSON.parse(JSON.stringify(r)); delete o.submittedAt; delete o.marketingConsentAt; return o; };
    assert.deepEqual(strip(b.record), strip(a.record));
  }
  assert.equal(gs.cell_("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(gs.cell_(["a", "b"]), "a; b");
});

// ---------------------------------------------------- dev server end to end
async function startServer(env = {}) {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), "spx-"));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const proc = spawn(process.execPath, ["server/dev-server.mjs"], { cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, ...env }, stdio: "pipe" });
  await new Promise((res, rej) => { proc.stdout.on("data", (d) => { if (String(d).includes("dev server")) res(); }); proc.on("exit", rej); });
  return { base: `http://127.0.0.1:${port}`, dataDir, stop: () => proc.kill() };
}

test("dev server saves, re-prices server-side, never leaks scores, protects admin", async () => {
  const token = "test-token-0123456789abcdef";
  const srv = await startServer({ ADMIN_TOKEN: token });
  try {
    const post = (b) => fetch(srv.base + "/api/waitlist", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(b) });
    // tampered browser estimate is replaced by the server's own quote
    const r = await post({ ...good(), estimate: { status: "priced", total: 1, perParticipant: 1 } });
    assert.equal(r.status, 201);
    const body = await r.json();
    assert.deepEqual(body, { ok: true });                         // no score returned to visitor
    const bad = await post({ ...good(), email: "nope" });
    assert.equal(bad.status, 422);
    assert.ok((await bad.json()).errors.email);

    const rec = JSON.parse(rf(path.join(srv.dataDir, "waitlist.jsonl"), "utf8").trim());
    assert.equal(rec.estimateTotal, 3196);
    assert.equal(rec.leadTier, "Priority");

    assert.equal((await fetch(srv.base + "/api/admin/export.csv")).status, 401);
    assert.equal((await fetch(srv.base + "/api/admin/records", { headers: { Authorization: "Bearer wrong-token-xxxxxxxx" } })).status, 401);
    const csv = await fetch(srv.base + "/api/admin/export.csv", { headers: { Authorization: "Bearer " + token } });
    assert.equal(csv.status, 200);
    assert.ok((await csv.text()).includes("leadScore"));

    // private files are never served
    for (const p of ["/internal/pricing/assumptions.json", "/data/waitlist.jsonl", "/server/dev-server.mjs", "/internal/leads/scoring.js", "/package.json"]) {
      assert.equal((await fetch(srv.base + p)).status, 404, p);
    }
    assert.equal((await fetch(srv.base + "/admin/")).status, 200);

    // saving assumptions that break the margin guard is refused
    const A = JSON.parse(readFileSync(path.join(ROOT, "internal/pricing/assumptions.json"), "utf8"));
    const broken = JSON.parse(JSON.stringify(A)); broken.transport.charterAllowance = 9000;
    const save = await fetch(srv.base + "/api/admin/pricing/save", { method: "POST", headers: { Authorization: "Bearer " + token }, body: JSON.stringify({ assumptions: broken }) });
    assert.equal(save.status, 409);
    assert.deepEqual(JSON.parse(readFileSync(path.join(ROOT, "internal/pricing/assumptions.json"), "utf8")), A);
    const prev = await fetch(srv.base + "/api/admin/pricing/preview", { method: "POST", headers: { Authorization: "Bearer " + token }, body: JSON.stringify({ assumptions: broken }) });
    assert.equal((await prev.json()).evaluation.passes, false);
  } finally { srv.stop(); }
});

test("FORCE_ERROR makes the dev server fail honestly", async () => {
  const srv = await startServer({ FORCE_ERROR: "1" });
  try {
    const r = await fetch(srv.base + "/api/waitlist", { method: "POST", body: JSON.stringify(good()) });
    assert.equal(r.status, 503);
    assert.equal((await r.json()).ok, false);
  } finally { srv.stop(); }
});
