#!/usr/bin/env node
// Local development server for the Sun Peaks interest-list site.
//  - Serves the static site from the repository root (internal/, server/, data/ … are never served).
//  - POST /api/waitlist                 validates, re-prices server-side, scores and saves to data/waitlist.jsonl
//  - GET  /admin/                       private admin dashboard (page from internal/admin/; data needs the token)
//  - GET  /api/admin/export.csv         CSV export of all answers + private lead scores   (ADMIN_TOKEN)
//  - GET  /api/admin/summary            aggregate JSON summary                            (ADMIN_TOKEN)
//  - GET  /api/admin/records            full records as JSON for the dashboard            (ADMIN_TOKEN)
//  - GET  /api/admin/assumptions        private pricing assumptions + supplier log        (ADMIN_TOKEN)
//  - POST /api/admin/pricing/preview    evaluate edited assumptions (no write)            (ADMIN_TOKEN)
//  - POST /api/admin/pricing/save       save assumptions + regenerate the public rate card,
//                                       ONLY if the 20% margin guard passes               (ADMIN_TOKEN)
//
// Usage:  ADMIN_TOKEN=$(openssl rand -hex 24) npm run dev
// Optional env: PORT (default 8787), HOST (default 127.0.0.1 — local only),
//               FORCE_ERROR=1 (simulate backend failure), DATA_DIR (default ./data)
//
// No dependencies; Node 18+.

import http from "node:http";
import { promises as fs, createReadStream } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { validateSubmission, looksLikeBot, toCsv, summarize } from "./waitlist-schema.mjs";

const require = createRequire(import.meta.url);
const Engine = require("../sunpeaks/pricing-engine.js");
const Scoring = require("../internal/leads/scoring.js");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || "127.0.0.1";
const ASSUMPTIONS_FILE = path.join(ROOT, "internal/pricing/assumptions.json");
const SUPPLIERS_FILE = path.join(ROOT, "internal/suppliers/suppliers.json");
const PUBLIC_CARD_FILE = path.join(ROOT, "sunpeaks/pricing-public.js");
const ADMIN_DIR = path.join(ROOT, "internal/admin");
const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || "data");
const DATA_FILE = path.join(DATA_DIR, "waitlist.jsonl");
const ADMIN_TOKEN = process.env.ADMIN_TOKEN && process.env.ADMIN_TOKEN.length >= 16 ? process.env.ADMIN_TOKEN : "";
const FORCE_ERROR = process.env.FORCE_ERROR === "1";

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".ico": "image/x-icon", ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};
const BLOCKED = [/^\/(data|server|integrations|internal|tests|node_modules|\.git)(\/|$)/, /\/\.[^/]/, /^\/package(-lock)?\.json$/];

// naive per-IP rate limit: 10 submissions / 10 minutes
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now(), win = 10 * 60 * 1000;
  const arr = (hits.get(ip) || []).filter((t) => now - t < win);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 10;
}

function send(res, status, body, headers = {}) {
  const isObj = typeof body === "object" && !Buffer.isBuffer(body);
  res.writeHead(status, { "Content-Type": isObj ? "application/json" : "text/plain; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
}

function readBody(req, limit = 32 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error("too_large"), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function authorized(req) {
  if (!ADMIN_TOKEN) return false;
  const h = req.headers.authorization || "";
  const given = Buffer.from(h.replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(ADMIN_TOKEN);
  return given.length === want.length && crypto.timingSafeEqual(given, want);
}

async function readRecords() {
  try {
    const txt = await fs.readFile(DATA_FILE, "utf8");
    return txt.split("\n").filter(Boolean).map((l) => JSON.parse(l));
  } catch (e) { if (e.code === "ENOENT") return []; throw e; }
}

async function handleSubmit(req, res) {
  const ip = req.socket.remoteAddress || "?";
  if (rateLimited(ip)) return send(res, 429, { ok: false, error: "rate_limited" });
  let body;
  try { body = JSON.parse(await readBody(req)); }
  catch (e) { return send(res, e.status || 400, { ok: false, error: e.status === 413 ? "too_large" : "invalid_json" }); }

  if (FORCE_ERROR) return send(res, 503, { ok: false, error: "forced_error" });
  if (looksLikeBot(body)) {
    console.log("[waitlist] discarded probable bot submission");
    return send(res, 200, { ok: true }); // don't tip off bots
  }
  const { errors, record } = validateSubmission(body);
  if (Object.keys(errors).length) return send(res, 422, { ok: false, error: "validation", errors });

  // Re-price on the server from the published rate card (never trust the browser's number).
  const card = await loadPublicCard();
  const q = Engine.familyQuote(card, { adults: record.adults, childAges: record.childAges });
  const shown = record.estimateStatus === "priced" ? record.estimateTotal : record.estimateStatus;
  record.estimateStatus = q.status === "priced" ? "priced" : q.status === "unavailable" ? "unavailable" : "custom";
  record.estimateTotal = q.status === "priced" ? q.total : "";
  record.estimatePerParticipant = q.status === "priced" ? Math.round(q.perParticipant * 100) / 100 : "";
  record.estimateSupplement = q.status === "priced" ? q.supplement : "";
  record.pricingVersion = card.assumptionsVersion || "";
  if (String(shown) !== String(q.status === "priced" ? q.total : record.estimateStatus)) console.warn(`[waitlist] browser estimate (${shown}) differed from server estimate — stored server value`);
  const s = Scoring.score(record);
  record.leadScore = s.score; record.leadTier = s.tier; record.scoreVersion = s.version;

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.appendFile(DATA_FILE, JSON.stringify(record) + "\n", { mode: 0o600 });
  // Log aggregate facts only — no names, emails or phone numbers.
  console.log(`[waitlist] saved: ${record.adults}A/${record.children}C, estimate=${record.estimateStatus}, comfort=${record.priceComfort}, tier=${record.leadTier}`);
  return send(res, 201, { ok: true }); // never return the score to the visitor
}

function loadPublicCard() {
  delete require.cache[require.resolve(PUBLIC_CARD_FILE)];
  return Promise.resolve(require(PUBLIC_CARD_FILE));
}

async function readJson(file) { return JSON.parse(await fs.readFile(file, "utf8")); }

async function handleAdmin(req, res, url) {
  const p = url.pathname;
  if (req.method === "GET") {
    if (p === "/api/admin/export.csv") {
      const stamp = new Date().toISOString().slice(0, 10);
      return send(res, 200, toCsv(await readRecords()), { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename=sunpeaks-interest-${stamp}.csv` });
    }
    if (p === "/api/admin/summary") return send(res, 200, summarize(await readRecords()));
    if (p === "/api/admin/records") return send(res, 200, { records: await readRecords() });
    if (p === "/api/admin/assumptions") return send(res, 200, { assumptions: await readJson(ASSUMPTIONS_FILE), suppliers: await readJson(SUPPLIERS_FILE) });
  }
  if (req.method === "POST" && (p === "/api/admin/pricing/preview" || p === "/api/admin/pricing/save")) {
    let a;
    try { a = JSON.parse(await readBody(req, 64 * 1024)).assumptions; } catch { return send(res, 400, { ok: false, error: "invalid_json" }); }
    let ev;
    try { ev = Engine.evaluate(a); } catch (e) { return send(res, 422, { ok: false, error: "invalid_assumptions", message: String(e.message || e) }); }
    const card = Engine.buildPublicCard(a, ev, new Date().toISOString());
    if (p.endsWith("/preview")) return send(res, 200, { ok: true, evaluation: ev, card });
    if (!ev.passes) return send(res, 409, { ok: false, error: "margin_guard_failed", blocking: ev.blocking, recommendations: ev.recommendations });
    const { renderPublicFile } = await import("../internal/scripts/build-pricing.mjs");
    await fs.writeFile(ASSUMPTIONS_FILE, JSON.stringify(a, null, 2) + "\n");
    await fs.writeFile(PUBLIC_CARD_FILE, renderPublicFile(card));
    console.log(`[admin] saved assumptions ${a.version} and regenerated sunpeaks/pricing-public.js`);
    return send(res, 200, { ok: true, evaluation: ev, card });
  }
  return send(res, 404, { ok: false, error: "not_found" });
}

async function serveStatic(req, res, urlPath) {
  let p = decodeURIComponent(urlPath);
  let base = ROOT;
  if (p === "/admin") { res.writeHead(301, { Location: "/admin/" }); return res.end(); }
  if (p.startsWith("/admin/")) { base = ADMIN_DIR; p = p.slice("/admin".length); }
  else if (BLOCKED.some((re) => re.test(p))) return send(res, 404, "Not found");
  let file = path.join(base, p);
  if (!file.startsWith(base)) return send(res, 403, "Forbidden");
  try {
    let st = await fs.stat(file);
    if (st.isDirectory()) {
      if (!p.endsWith("/")) { res.writeHead(301, { Location: p + "/" }); return res.end(); }
      file = path.join(file, "index.html"); st = await fs.stat(file);
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "Content-Length": st.size, "Cache-Control": "no-cache" });
    createReadStream(file).pipe(res);
  } catch {
    const nf = path.join(ROOT, "404.html");
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
    createReadStream(nf).on("error", () => res.end("Not found")).pipe(res);
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname === "/api/waitlist") {
      if (req.method !== "POST") return send(res, 405, { ok: false, error: "method_not_allowed" });
      return await handleSubmit(req, res);
    }
    if (url.pathname.startsWith("/api/admin/")) {
      if (!authorized(req)) return send(res, 401, { ok: false, error: ADMIN_TOKEN ? "unauthorized" : "ADMIN_TOKEN not set" }, { "WWW-Authenticate": "Bearer" });
      return await handleAdmin(req, res, url);
    }
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed");
    return await serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error(e);
    return send(res, 500, { ok: false, error: "server_error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Sun Peaks dev server → http://localhost:${PORT}/sunpeaks/   admin → http://localhost:${PORT}/admin/`);
  console.log(`Submissions → ${path.relative(ROOT, DATA_FILE)}${FORCE_ERROR ? "  (FORCE_ERROR=1: all submissions will fail)" : ""}`);
  if (!ADMIN_TOKEN) console.log("Admin API disabled — set ADMIN_TOKEN (16+ characters) to enable the dashboard and CSV export.");
});
