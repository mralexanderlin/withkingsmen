/* Private admin dashboard. All visitor-supplied text is escaped before display. */
(function () {
  "use strict";
  var E = window.SPXPricing;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var money = function (n) { return n === "" || n === null || n === undefined || isNaN(n) ? "—" : "$" + Number(n).toLocaleString("en-CA", { maximumFractionDigits: 0 }); };
  var TIERS = ["Priority", "Warm", "Nurture", "Exploring"];
  var LABELS = {
    "very-comfortable": "Very comfortable", "comfortable-depending": "Comfortable, depending", "reconsider-price": "Would reconsider price", "just-exploring": "Just exploring",
    "very-likely": "Very likely", "likely": "Likely", "unsure": "Unsure",
    yes: "Yes", possibly: "Possibly", no: "No", some: "Some of us", maybe: "Undecided",
    "jan-2027": "Late Jan 2027", "feb-2027-family-day": "Family Day wknd 2027", "feb-2027-other": "Other Feb 2027", "mar-2027-spring-break": "Spring break 2027", "dec-2027-holidays": "Holidays 2027/28", other: "Other",
    "separate-bedroom": "Separate parents’ bedroom", crib: "Crib", kitchen: "Kitchen", accessibility: "Accessibility", "open-to-sharing": "Open to sharing a unit",
    most: "Most group activities", independent: "Mostly independent", fixed: "Fixed dates", somewhat: "Somewhat flexible", very: "Very flexible",
    priced: "Priced", custom: "Custom estimate", unavailable: "Pricing unavailable",
  };
  var lab = function (v) { return LABELS[v] || v; };

  var state = { records: [], assumptions: null, suppliers: null, token: "", source: "", sortKey: "leadScore", sortDir: -1 };
  var status = function (msg, err) { var s = $("#status"); s.textContent = msg; s.className = "status" + (err ? " err" : ""); };

  // ------------------------------------------------------------ loading
  try { state.token = sessionStorage.getItem("spx_admin_token") || ""; } catch (e) { /* ignore */ }
  if (state.token) $("#token").value = state.token;

  function api(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ Authorization: "Bearer " + state.token }, opts.headers || {});
    return fetch(path, opts).then(function (r) {
      if (r.status === 401) throw new Error("Unauthorized — check the token and that the server was started with ADMIN_TOKEN.");
      return r;
    });
  }

  $("#token-form").addEventListener("submit", function (e) {
    e.preventDefault();
    state.token = $("#token").value.trim();
    try { sessionStorage.setItem("spx_admin_token", state.token); } catch (err) { /* ignore */ }
    status("Loading…");
    Promise.all([
      api("/api/admin/records").then(function (r) { return r.json(); }),
      api("/api/admin/assumptions").then(function (r) { return r.json(); }),
    ]).then(function (res) {
      state.records = res[0].records || [];
      state.assumptions = res[1].assumptions; state.suppliers = res[1].suppliers;
      state.source = "api";
      status("Loaded " + state.records.length + " responses from the dev server.");
      renderAll();
    }).catch(function (err) { status(err.message || "Could not reach the dev server.", true); });
  });

  function parseCsv(text) {
    var rows = [], row = [], cell = "", q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') q = false;
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    var head = rows.shift() || [];
    var LISTS = ["childAges", "preferredDates", "accommodationNeeds"];
    var NUMS = ["adults", "children", "familySize", "estimateTotal", "estimatePerParticipant", "estimateSupplement", "leadScore"];
    return rows.filter(function (r) { return r.length > 1; }).map(function (r) {
      var o = {};
      head.forEach(function (h, j) {
        var v = (r[j] || "").replace(/^'(?=[=+\-@])/, "");
        if (LISTS.indexOf(h) !== -1) v = v ? v.split(/;\s*/) : [];
        else if (NUMS.indexOf(h) !== -1) v = v === "" ? "" : Number(v);
        o[h] = v;
      });
      return o;
    });
  }
  $("#csv-file").addEventListener("change", function (e) {
    var f = e.target.files[0]; if (!f) return;
    f.text().then(function (t) {
      state.records = parseCsv(t); state.source = "csv";
      if (!state.records.length || !("leadTier" in state.records[0])) { status("That CSV doesn’t look like an interest-list export (no leadTier column).", true); return; }
      status("Loaded " + state.records.length + " responses from " + f.name + " (local only).");
      renderAll();
    });
  });
  $("#assump-file").addEventListener("change", function (e) {
    var f = e.target.files[0]; if (!f) return;
    f.text().then(function (t) {
      try { state.assumptions = JSON.parse(t); status("Assumptions " + state.assumptions.version + " loaded (local only)."); renderAll(); }
      catch (err) { status("Could not read that JSON file.", true); }
    });
  });

  // ------------------------------------------------------------ dashboard
  function counts(key, isList) {
    var o = {};
    state.records.forEach(function (r) { (isList ? r[key] || [] : [r[key]]).forEach(function (v) { if (v !== "" && v !== undefined) o[v] = (o[v] || 0) + 1; }); });
    return o;
  }
  function bars(title, obj, order) {
    var keys = order || Object.keys(obj).sort(function (a, b) { return obj[b] - obj[a]; });
    var max = Math.max.apply(null, keys.map(function (k) { return obj[k] || 0; }).concat([1]));
    return '<div class="bd"><h3>' + esc(title) + "</h3>" + keys.map(function (k) {
      var n = obj[k] || 0;
      return '<div class="bar"><span>' + esc(lab(k)) + '</span><i style="width:' + Math.round((n / max) * 100) + '%"></i><em>' + n + "</em></div>";
    }).join("") + "</div>";
  }
  function people(rs) { return rs.reduce(function (s, r) { return s + (Number(r.familySize) || 0); }, 0); }

  function renderAll() {
    $("#dash").hidden = false;
    var R = state.records;
    var by = function (k, v) { return R.filter(function (r) { return r[k] === v; }); };
    var kpi = function (n, l) { return '<div class="kpi"><b>' + n + "</b><span>" + esc(l) + "</span></div>"; };
    $("#kpis").innerHTML = [
      kpi(R.length, "families"),
      kpi(people(R), "participants"),
      kpi(R.reduce(function (s, r) { return s + (Number(r.adults) || 0); }, 0), "adults"),
      kpi(R.reduce(function (s, r) { return s + (Number(r.children) || 0); }, 0), "children"),
      kpi(people(by("leadTier", "Priority")), "Priority participants"),
      kpi(people(by("leadTier", "Priority")) + people(by("leadTier", "Warm")), "Priority + Warm participants"),
      kpi(by("depositReadiness", "yes").length, "deposit-ready families"),
      kpi(people(R.filter(function (r) { return r.priceComfort === "very-comfortable" || r.priceComfort === "comfortable-depending"; })), "participants comfortable with price"),
    ].join("");
    var size = counts("familySize");
    $("#breakdowns").innerHTML = [
      bars("Lead tiers", counts("leadTier"), TIERS),
      bars("Price comfort", counts("priceComfort"), ["very-comfortable", "comfortable-depending", "reconsider-price", "just-exploring"]),
      bars("Likelihood", counts("likelihood"), ["very-likely", "likely", "unsure", "just-exploring"]),
      bars("Deposit readiness", counts("depositReadiness"), ["yes", "possibly", "no"]),
      bars("Preferred dates (families)", counts("preferredDates", true)),
      bars("Date flexibility", counts("dateFlexibility"), ["very", "somewhat", "fixed"]),
      bars("Ski interest", counts("skiInterest"), ["yes", "some", "maybe", "no"]),
      bars("Group activity interest", counts("groupActivityInterest"), ["most", "some", "independent"]),
      bars("Accommodation needs", counts("accommodationNeeds", true)),
      bars("Demand by family size", size, Object.keys(size).sort(function (a, b) { return a - b; })),
      bars("Children’s age ranges", counts("childAges", true), ["under-3", "3-5", "6-9", "10-12", "13-plus"]),
      bars("Estimate status", counts("estimateStatus")),
      bars("Home city", counts("homeArea")),
      bars("Marketing consent", counts("marketingConsent"), ["yes", "no"]),
    ].join("");
    renderMix(); renderLeads(); renderPricing(); renderSuppliers();
  }

  // -------------------------------------------------------- lead mix
  var mixBox = $("#mix-tiers");
  TIERS.forEach(function (t, i) {
    mixBox.insertAdjacentHTML("beforeend", '<label><input type="checkbox" value="' + t + '"' + (i < 2 ? " checked" : "") + "> " + t + "</label>");
  });
  mixBox.addEventListener("change", renderMix);

  function renderMix() {
    var out = $("#mix-out");
    var tiers = Array.prototype.slice.call(mixBox.querySelectorAll("input:checked")).map(function (c) { return c.value; });
    var rs = state.records.filter(function (r) { return tiers.indexOf(r.leadTier) !== -1; });
    var priced = rs.filter(function (r) { return r.estimateStatus === "priced" && r.estimateTotal !== ""; });
    var custom = rs.length - priced.length;
    var a = state.assumptions;
    if (!a) { out.innerHTML = '<p class="hint">Load assumptions (dev server or assumptions.json) to project margins.</p>'; return; }
    var cap = a.accommodation.unitCapacity;
    var participants = people(priced);
    var units = priced.reduce(function (s, r) { return s + Math.ceil((Number(r.familySize) || 0) / cap); }, 0);
    var revenue = priced.reduce(function (s, r) { return s + Number(r.estimateTotal); }, 0);
    if (!priced.length) { out.innerHTML = '<p class="hint">No priced families in the selected tiers yet.</p>'; return; }
    var t = E.tripResult(a, participants, units, revenue);
    var seats = participants + (a.group.staff || 0);
    var ok = t.grossMargin >= a.targetGrossMargin - 1e-9;
    var fam = priced.length;
    out.innerHTML =
      '<div class="kpis">' +
      ['<b>' + fam + "</b><span>priced families (" + custom + " need a custom estimate)</span>",
       "<b>" + participants + "</b><span>participants</span>",
       "<b>" + units + "</b><span>units · avg " + (participants / units).toFixed(2) + " per unit</span>",
       "<b>" + money(revenue) + "</b><span>revenue at estimates (excl. GST)</span>",
       "<b>" + money(t.costs.total) + "</b><span>projected costs</span>",
       "<b>" + money(t.grossContribution) + "</b><span>gross contribution</span>",
       '<b class="' + (ok ? "pass" : "fail") + '">' + E.pct(t.grossMargin) + "</b><span>gross margin (target " + E.pct(a.targetGrossMargin) + ")</span>",
       "<b>" + seats + " / " + a.transport.coachSeats + "</b><span>coach seats needed incl. staff</span>",
      ].map(function (x) { return '<div class="kpi">' + x + "</div>"; }).join("") + "</div>" +
      (ok ? '<div class="box box-good">This mix meets the target gross margin under current assumptions.</div>'
          : '<div class="box box-bad"><strong>Below target margin.</strong> Don’t confirm this group as-is: add families, adjust rooming (e.g. families open to sharing), renegotiate costs, or revise pricing through the guarded editor below.</div>') +
      (seats > a.transport.coachSeats ? '<div class="box box-bad">Coach too small for this group — get a larger-coach quote.</div>' : "") +
      '<p class="hint">Projection uses the private planning assumptions, not supplier quotes. Expressions of interest are not bookings.</p>';
  }

  // ----------------------------------------------------------- leads table
  var tf = $("#tier-filter");
  TIERS.forEach(function (t) { tf.insertAdjacentHTML("beforeend", "<option>" + t + "</option>"); });
  tf.addEventListener("change", renderLeads);
  var COLS = [
    ["leadScore", "Score"], ["leadTier", "Tier"], ["submittedAt", "Submitted"], ["name", "Name"], ["email", "Email"], ["phone", "Phone"],
    ["homeArea", "City"], ["familySize", "Size"], ["estimateTotal", "Estimate"], ["priceComfort", "Price comfort"], ["likelihood", "Likelihood"],
    ["depositReadiness", "Deposit"], ["preferredDates", "Dates"], ["skiInterest", "Ski"], ["accommodationNeeds", "Accommodation"], ["questions", "Questions"], ["marketingConsent", "Marketing"],
  ];
  $("#leads").addEventListener("click", function (e) {
    var k = e.target.getAttribute && e.target.getAttribute("data-sort");
    if (!k) return;
    state.sortDir = state.sortKey === k ? -state.sortDir : -1; state.sortKey = k; renderLeads();
  });
  function renderLeads() {
    var rs = state.records.filter(function (r) { return !tf.value || r.leadTier === tf.value; }).slice();
    var k = state.sortKey, d = state.sortDir;
    rs.sort(function (a, b) { var x = a[k], y = b[k]; return (x > y ? 1 : x < y ? -1 : 0) * d; });
    $("#leads").innerHTML = "<thead><tr>" + COLS.map(function (c) { return '<th scope="col"><button type="button" data-sort="' + c[0] + '">' + esc(c[1]) + (k === c[0] ? (d < 0 ? " ↓" : " ↑") : "") + "</button></th>"; }).join("") + "</tr></thead><tbody>" +
      rs.map(function (r) {
        return "<tr>" + COLS.map(function (c) {
          var v = r[c[0]];
          if (c[0] === "leadTier") return '<td><span class="tier tier-' + esc(v) + '">' + esc(v) + "</span></td>";
          if (c[0] === "estimateTotal") return "<td>" + (r.estimateStatus === "priced" ? money(v) : esc(lab(r.estimateStatus))) + "</td>";
          if (c[0] === "submittedAt") return "<td>" + esc(String(v).slice(0, 10)) + "</td>";
          if (c[0] === "familySize") return "<td>" + esc(r.adults) + "A+" + esc(r.children) + "C</td>";
          if (Array.isArray(v)) return "<td>" + esc(v.map(lab).join(", ")) + "</td>";
          return "<td>" + esc(lab(v)) + "</td>";
        }).join("") + "</tr>";
      }).join("") + "</tbody>";
  }

  // ------------------------------------------------------------ CSV export
  var CSV_COLS = ["submittedAt", "name", "email", "phone", "homeArea", "adults", "children", "familySize", "childAges", "preferredDates", "dateFlexibility", "skiInterest", "accommodationNeeds", "groupActivityInterest", "estimateStatus", "estimateTotal", "estimatePerParticipant", "estimateSupplement", "pricingVersion", "priceComfort", "likelihood", "depositReadiness", "questions", "leadScore", "leadTier", "scoreVersion", "marketingConsent", "marketingConsentText", "marketingConsentAt", "consentVersion", "pageUrl", "referrer", "utmSource", "utmMedium", "utmCampaign", "utmContent", "utmTerm"];
  function csvCell(v) {
    var s = Array.isArray(v) ? v.join("; ") : v === undefined || v === null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function download(blob, name) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  $("#export").addEventListener("click", function () {
    var name = "sunpeaks-interest-" + new Date().toISOString().slice(0, 10) + ".csv";
    if (state.source === "api") {
      api("/api/admin/export.csv").then(function (r) { return r.blob(); }).then(function (b) { download(b, name); }).catch(function (e) { status(e.message, true); });
    } else {
      var csv = [CSV_COLS.join(",")].concat(state.records.map(function (r) { return CSV_COLS.map(function (c) { return csvCell(r[c]); }).join(","); })).join("\r\n") + "\r\n";
      download(new Blob([csv], { type: "text/csv" }), name);
    }
  });

  // ------------------------------------------------------ pricing editor
  var FIELDS = [
    ["targetGrossMargin", "Target gross margin (0.20 = 20%)"], ["accommodation.nightlyRatePerUnit", "Accommodation $ / unit / night"],
    ["accommodation.nights", "Nights"], ["accommodation.unitCapacity", "Max people per unit"], ["accommodation.staffUnits", "Staff units"],
    ["transport.charterAllowance", "Charter allowance $"], ["transport.coachSeats", "Coach seats"], ["group.staff", "Staff travelling"],
    ["paymentFeeRate", "Payment fees (share of revenue)"], ["pricing.anchorPricePerParticipant", "Anchor price / participant (blank = auto)"],
  ];
  function getPath(o, p) { return p.split(".").reduce(function (x, k) { return x == null ? x : x[k]; }, o); }
  function setPath(o, p, v) { var ks = p.split("."), last = ks.pop(); ks.reduce(function (x, k) { return x[k]; }, o)[last] = v; }
  var draft = null;
  function renderPricing() {
    if (!state.assumptions) { $("#pricing").hidden = true; return; }
    $("#pricing").hidden = false;
    draft = JSON.parse(JSON.stringify(state.assumptions));
    var html = FIELDS.map(function (f) {
      var v = getPath(draft, f[0]);
      return '<div><label for="f-' + f[0] + '">' + esc(f[1]) + '</label><input id="f-' + f[0] + '" data-path="' + f[0] + '" type="number" step="any" value="' + (v === null || v === undefined ? "" : v) + '"></div>';
    }).join("");
    (draft.fixedCosts || []).forEach(function (c, i) {
      html += '<div><label for="f-fixed-' + i + '">' + esc(c.label) + ' $</label><input id="f-fixed-' + i + '" data-fixed="' + i + '" type="number" step="any" value="' + c.amount + '"></div>';
    });
    $("#assump-form").innerHTML = html;
    $("#assump-json").value = JSON.stringify(draft, null, 2);
    $("#save").disabled = true;
    $("#save").hidden = state.source !== "api";
    preview(true);
  }
  $("#assump-form").addEventListener("input", function (e) {
    var p = e.target.getAttribute("data-path"), fi = e.target.getAttribute("data-fixed");
    var v = e.target.value === "" ? null : Number(e.target.value);
    if (p) setPath(draft, p, v);
    if (fi !== null) draft.fixedCosts[+fi].amount = v || 0;
    $("#assump-json").value = JSON.stringify(draft, null, 2);
    $("#save").disabled = true;
  });
  $("#assump-json").addEventListener("input", function () {
    try { draft = JSON.parse($("#assump-json").value); $("#save").disabled = true; } catch (e) { /* wait for valid JSON */ }
  });
  $("#preview").addEventListener("click", function () { preview(false); });

  function preview(silent) {
    var ev;
    try { ev = E.evaluate(draft); } catch (err) { $("#report").innerHTML = '<div class="box box-bad">Invalid assumptions: ' + esc(err.message) + "</div>"; return; }
    var t = ev.trip;
    var html = '<div class="kpis">' + [
      ["Required price / participant", money(ev.requiredPricePerParticipant) + " (charm " + money(ev.suggestedPricePerParticipant) + ")"],
      ["Price used", money(ev.basePricePerParticipant) + (ev.anchorPricePerParticipant ? " anchor" : " auto")],
      ["Family of four", money(ev.referenceFamily.price)],
      ["Revenue (excl. GST)", money(t.revenue)], ["Total costs", money(t.costs.total)], ["Gross contribution", money(t.grossContribution)],
      ["Gross margin", '<span class="' + (ev.passes ? "pass" : "fail") + '">' + E.pct(t.grossMargin) + "</span>"],
      ["Markup (not margin)", E.pct(t.markup)], ["Break-even / min for target", ev.breakEvenParticipants + " / " + ev.minParticipantsForTarget + " participants"],
    ].map(function (k) { return '<div class="kpi"><b style="font-size:1.1rem">' + k[1] + "</b><span>" + esc(k[0]) + "</span></div>"; }).join("") + "</div>";
    html += ev.passes ? '<div class="box box-good"><strong>MARGIN GUARD: PASS.</strong> Public prices can be published.</div>'
      : '<div class="box box-bad"><strong>MARGIN GUARD: FAIL — public prices will be withheld.</strong><ul>' + ev.blocking.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul>" +
        "<p><strong>Recommendations</strong></p><ul>" + ev.recommendations.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul></div>";
    if (ev.warnings.length) html += '<div class="box box-warn"><strong>Warnings</strong><ul>' + ev.warnings.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul></div>";
    html += "<h3>Stress tests</h3><table><thead><tr><th>Case</th><th>Margin at price used</th><th>Charm price needed</th></tr></thead><tbody>" +
      ev.stressTests.map(function (s) { return "<tr><td>" + esc(s.label) + '</td><td class="' + (s.meetsTarget ? "pass" : "fail") + '">' + E.pct(s.grossMargin) + "</td><td>" + money(s.suggestedBase) + "</td></tr>"; }).join("") + "</tbody></table>";
    html += "<h3 style=\"margin-top:14px\">Scenarios</h3><table><thead><tr><th>Participants</th><th>Units</th><th>Revenue</th><th>Costs</th><th>Margin</th><th>Charm price needed</th><th>Coach</th></tr></thead><tbody>" +
      ev.scenarios.map(function (s) { return "<tr><td>" + s.participants + "</td><td>" + s.units + "</td><td>" + money(s.revenue) + "</td><td>" + money(s.totalCosts) + '</td><td class="' + (s.meetsTarget ? "pass" : "fail") + '">' + E.pct(s.grossMargin) + "</td><td>" + money(s.suggestedPrice) + "</td><td>" + (s.coachSeatsOk ? "OK" : '<span class="fail">too small</span>') + "</td></tr>"; }).join("") + "</tbody></table>";
    $("#report").innerHTML = html;
    var changed = JSON.stringify(draft) !== JSON.stringify(state.assumptions);
    $("#save").disabled = !(ev.passes && changed && state.source === "api");
    if (!silent) renderMixWith(draft);
  }
  function renderMixWith(a) { var keep = state.assumptions; state.assumptions = a; renderMix(); state.assumptions = keep; }

  $("#save").addEventListener("click", function () {
    if (!confirm("Save these assumptions and regenerate the public rate card? Remember to commit and push both files.")) return;
    api("/api/admin/pricing/save", { method: "POST", body: JSON.stringify({ assumptions: draft }) }).then(function (r) { return r.json().then(function (b) { return { s: r.status, b: b }; }); })
      .then(function (res) {
        if (res.s === 409) { status("Refused: the margin guard failed — nothing was saved.", true); return; }
        if (!res.b.ok) { status("Save failed: " + (res.b.message || res.b.error), true); return; }
        state.assumptions = JSON.parse(JSON.stringify(draft));
        status("Saved. sunpeaks/pricing-public.js regenerated — reload the public page to check, then commit and push.");
        renderPricing(); renderMix();
      }).catch(function (e) { status(e.message, true); });
  });

  // ------------------------------------------------------------ suppliers
  function renderSuppliers() {
    if (!state.suppliers) return;
    $("#suppliers").hidden = false;
    var cols = [["category", "Category"], ["supplier", "Supplier"], ["service", "Service"], ["amount", "Amount"], ["amountType", "Amount type"], ["seats", "Seats"], ["scope", "Scope"], ["exclusions", "Exclusions"], ["dateRecorded", "Recorded"], ["status", "Status"], ["suitability", "Suitability"], ["nextAction", "Next action"]];
    $("#sup-table").innerHTML = "<thead><tr>" + cols.map(function (c) { return "<th>" + c[1] + "</th>"; }).join("") + "</tr></thead><tbody>" +
      state.suppliers.entries.map(function (e) { return "<tr>" + cols.map(function (c) { return "<td>" + (c[0] === "amount" ? (e.amount === null ? "—" : money(e.amount)) : esc(e[c[0]] === null ? "—" : e[c[0]])) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody>";
  }
})();
