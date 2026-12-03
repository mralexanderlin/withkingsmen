#!/usr/bin/env node
// Local development server for the Sun Peaks waitlist site.
//  - Serves the static site from the repository root.
//  - POST /api/waitlist           saves a submission to data/waitlist.jsonl
//  - GET  /api/admin/export.csv   CSV export   (requires ADMIN_TOKEN)
//  - GET  /api/admin/summary      JSON summary (requires ADMIN_TOKEN)
//
// Usage:  ADMIN_TOKEN=some-long-random-string npm run dev
// Optional env: PORT (default 8787), FORCE_ERROR=1 (simulate backend failure),
//               DATA_DIR (default ./data)
//
// No dependencies; Node 18+.

import http from "node:http";
import { promises as fs, createReadStream } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { validateSubmission, looksLikeBot, CSV_COLUMNS, csvCell, summarize } from "./waitlist-schema.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT) || 8787;
const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || "data");
const DATA_FILE = path.join(DATA_DIR, "waitlist.jsonl");
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const FORCE_ERROR = process.env.FORCE_ERROR === "1";

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".ico": "image/x-icon", ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};
const BLOCKED = [/^\/(data|server|integrations|node_modules|\.git)(\/|$)/, /\/\.[^/]/];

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

function readBody(req, limit = 16 * 1024) {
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

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.appendFile(DATA_FILE, JSON.stringify(record) + "\n", { mode: 0o600 });
  console.log(`[waitlist] saved: ${record.adults}A/${record.children}C, price=${record.priceInterest}, ski=${record.skiInterest}, consent=${record.marketingConsent}`);
  return send(res, 201, { ok: true });
}

async function serveStatic(req, res, urlPath) {
  let p = decodeURIComponent(urlPath);
  if (BLOCKED.some((re) => re.test(p))) return send(res, 404, "Not found");
  let file = path.join(ROOT, p);
  if (!file.startsWith(ROOT)) return send(res, 403, "Forbidden");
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
      const records = await readRecords();
      if (url.pathname === "/api/admin/export.csv") {
        const lines = [CSV_COLUMNS.join(",")].concat(records.map((r) => CSV_COLUMNS.map((c) => csvCell(r[c])).join(",")));
        return send(res, 200, lines.join("\r\n") + "\r\n", { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=waitlist.csv" });
      }
      if (url.pathname === "/api/admin/summary") return send(res, 200, summarize(records));
      return send(res, 404, { ok: false, error: "not_found" });
    }
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed");
    return await serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error(e);
    return send(res, 500, { ok: false, error: "server_error" });
  }
});

server.listen(PORT, () => {
  console.log(`Sun Peaks waitlist dev server → http://localhost:${PORT}/sunpeaks/`);
  console.log(`Submissions → ${path.relative(ROOT, DATA_FILE)}${FORCE_ERROR ? "  (FORCE_ERROR=1: all submissions will fail)" : ""}`);
  if (!ADMIN_TOKEN) console.log("Admin export disabled (set ADMIN_TOKEN to enable /api/admin/export.csv and /api/admin/summary).");
});
