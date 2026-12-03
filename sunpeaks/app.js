/* Sun Peaks Family Mountain Escape — page behaviour, price calculator, comparison and interest form. */
(function () {
  "use strict";

  var CFG = window.SPX_CONFIG || {};
  var CARD = window.SPX_PRICING || { pricingAvailable: false };
  var ENGINE = window.SPXPricing;
  var CMP = window.SPX_COMPARISON;
  var doc = document;
  var $ = function (sel, root) { return (root || doc).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); };
  var PRICED = !!(CARD.pricingAvailable && ENGINE);
  var AGE_BANDS = ENGINE ? ENGINE.AGE_BANDS : ["under-3", "3-5", "6-9", "10-12", "13-plus"];
  var AGE_LABELS = ENGINE ? ENGINE.AGE_LABELS : { "under-3": "Under 3", "3-5": "3–5", "6-9": "6–9", "10-12": "10–12", "13-plus": "13+" };

  // ---------------------------------------------------------------- helpers
  function money(n, cents) {
    if (n === null || n === undefined || n === "" || isNaN(n)) return "";
    return "$" + Number(n).toLocaleString("en-CA", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function debounce(fn, ms) { var t; return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); }; }

  // ------------------------------------------------------------- analytics
  // Events go to window.dataLayer and (if configured) Plausible / GA4.
  // NEVER send names, emails, phone numbers or free text to analytics.
  var A = CFG.analytics || {};
  window.dataLayer = window.dataLayer || [];
  function loadScript(src, attrs) {
    var s = doc.createElement("script");
    s.async = true; s.src = src;
    Object.keys(attrs || {}).forEach(function (k) { s.setAttribute(k, attrs[k]); });
    doc.head.appendChild(s);
  }
  if (A.plausibleDomain) {
    window.plausible = window.plausible || function () { (window.plausible.q = window.plausible.q || []).push(arguments); };
    loadScript("https://plausible.io/js/script.js", { "data-domain": A.plausibleDomain });
  }
  if (A.ga4MeasurementId) {
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", A.ga4MeasurementId, { anonymize_ip: true });
    loadScript("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(A.ga4MeasurementId));
  }
  function track(name, props) {
    props = props || {};
    try {
      window.dataLayer.push(Object.assign({ event: name }, props));
      if (A.plausibleDomain && window.plausible) window.plausible(name, { props: props });
      if (A.ga4MeasurementId && window.gtag) window.gtag("event", name, props);
      if (A.debug) console.info("[track]", name, props);
    } catch (e) { /* analytics must never break the page */ }
  }
  window.spxTrack = track;

  // -------------------------------------------------- config-driven values
  var ORG = CFG.organizer || {};
  var cfgValues = {
    datesText: (CFG.trip || {}).datesText,
    organizerName: ORG.name,
    organizerLocation: ORG.location,
    contactEmail: ORG.contactEmail,
    retentionText: (CFG.privacy || {}).retentionText,
  };
  $$("[data-cfg]").forEach(function (el) { var v = cfgValues[el.getAttribute("data-cfg")]; if (v) el.textContent = v; });
  $$("[data-cfg-mailto]").forEach(function (el) { if (ORG.contactEmail) el.href = "mailto:" + ORG.contactEmail; });
  $$("[data-cfg-href='organizerSite']").forEach(function (el) { if (ORG.website) el.href = ORG.website; });
  $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });

  // Public prices come ONLY from the generated rate card (margin-guarded).
  if (PRICED) {
    $$("[data-price='base']").forEach(function (el) { el.textContent = money(CARD.basePricePerParticipant); });
    $$("[data-price='family']").forEach(function (el) { el.textContent = money(CARD.referenceFamily.price); });
  } else {
    $$("[data-price-pill]").forEach(function (el) { el.innerHTML = '<span class="price-pill">Pricing is being finalized — join the list for an estimate</span>'; });
    $$("[data-sticky-txt]").forEach(function (el) { el.textContent = "Free family interest list"; });
  }

  // ------------------------------------------------------------ header/nav
  var header = $("[data-header]");
  var navToggle = $("[data-nav-toggle]");
  var navMenu = $("[data-nav-menu]");
  function onScroll() {
    if (!header || header.classList.contains("is-static")) return;
    header.classList.toggle("is-solid", window.scrollY > 40);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  function setMenu(open) {
    if (!navToggle) return;
    navToggle.setAttribute("aria-expanded", String(open));
    navMenu.classList.toggle("is-open", open);
    header.classList.toggle("menu-open", open);
  }
  if (navToggle) {
    navToggle.addEventListener("click", function () { setMenu(navToggle.getAttribute("aria-expanded") !== "true"); });
    $$("a", navMenu).forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
    doc.addEventListener("keydown", function (e) { if (e.key === "Escape" && navMenu.classList.contains("is-open")) { setMenu(false); navToggle.focus(); } });
    doc.addEventListener("click", function (e) { if (navMenu.classList.contains("is-open") && !header.contains(e.target)) setMenu(false); });
  }

  $$("[data-cta]").forEach(function (el) {
    el.addEventListener("click", function () { track("cta_click", { location: el.getAttribute("data-cta") }); });
  });

  // ------------------------------------------------------- reveal on scroll
  var reveals = $$(".reveal");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  }

  // ----------------------------------------------------- sticky mobile CTA
  var sticky = $("[data-sticky-cta]");
  var hero = $(".hero");
  var wlSection = $("#interest");
  if (sticky && hero && wlSection && "IntersectionObserver" in window) {
    var heroVisible = true, wlVisible = false;
    var update = function () {
      var show = !heroVisible && !wlVisible;
      sticky.classList.toggle("is-visible", show);
      sticky.setAttribute("aria-hidden", String(!show));
      $$("a", sticky).forEach(function (a) { a.tabIndex = show ? 0 : -1; });
    };
    new IntersectionObserver(function (e) { heroVisible = e[0].isIntersecting; update(); }, { threshold: 0.05 }).observe(hero);
    new IntersectionObserver(function (e) { wlVisible = e[0].isIntersecting; update(); }, { threshold: 0 }).observe(wlSection);
  }

  $$(".faq details").forEach(function (d) {
    d.addEventListener("toggle", function () {
      if (d.open) track("faq_open", { question: (($("summary", d) || {}).textContent || "").slice(0, 80) });
    });
  });

  // =================================================================
  // SHARED: steppers + family builder (calculator and form use the same logic)
  // =================================================================
  function initStepper(st, onChange) {
    var input = $("input", st);
    var minus = $("[data-step='-1']", st);
    var plus = $("[data-step='1']", st);
    function clamp() {
      var v = parseInt(input.value, 10);
      if (isNaN(v)) return;
      input.value = Math.max(+input.min, Math.min(+input.max, v));
    }
    function sync() {
      var v = parseInt(input.value, 10);
      minus.disabled = !isNaN(v) && v <= +input.min;
      plus.disabled = !isNaN(v) && v >= +input.max;
    }
    [minus, plus].forEach(function (b) {
      b.addEventListener("click", function () {
        var v = parseInt(input.value, 10); if (isNaN(v)) v = +input.min;
        input.value = v + parseInt(b.getAttribute("data-step"), 10);
        clamp(); sync();
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });
    input.addEventListener("input", function () { sync(); if (onChange) onChange(); });
    input.addEventListener("blur", function () { clamp(); sync(); if (onChange) onChange(); });
    sync();
    return { sync: sync };
  }

  function FamilyBuilder(opts) {
    var adultsEl = opts.adults, childrenEl = opts.children, agesBox = opts.agesBox, agesFs = opts.agesFs;
    var ages = (opts.initialAges || []).slice();
    var self = this;
    var steppers = [initStepper(adultsEl.closest("[data-stepper]"), changed), initStepper(childrenEl.closest("[data-stepper]"), changed)];

    function renderAges() {
      var n = Math.max(0, Math.min(+childrenEl.max, parseInt(childrenEl.value, 10) || 0));
      while (ages.length < n) ages.push("");
      ages.length = n;
      agesFs.hidden = n === 0;
      var existing = $$("select", agesBox);
      if (existing.length === n) { existing.forEach(function (s, i) { s.value = ages[i]; }); return; }
      agesBox.innerHTML = "";
      for (var i = 0; i < n; i++) {
        var id = opts.prefix + "-age-" + i;
        var wrap = doc.createElement("div");
        wrap.className = "age-field";
        var html = '<label for="' + id + '">Child ' + (i + 1) + '</label><select id="' + id + '" data-age-index="' + i + '"><option value="">Age…</option>';
        AGE_BANDS.forEach(function (b) { html += '<option value="' + b + '">' + AGE_LABELS[b] + (b === "under-3" || b === "13-plus" ? "" : " years") + "</option>"; });
        wrap.innerHTML = html + "</select>";
        agesBox.appendChild(wrap);
        $("select", wrap).value = ages[i];
      }
    }
    agesBox.addEventListener("change", function (e) {
      var i = e.target.getAttribute("data-age-index");
      if (i !== null) { ages[+i] = e.target.value; changed(); }
    });
    function changed() { renderAges(); if (opts.onChange) opts.onChange(self.value()); }

    this.value = function () {
      return { adults: parseInt(adultsEl.value, 10), children: parseInt(childrenEl.value, 10), childAges: ages.slice() };
    };
    this.set = function (v) {
      adultsEl.value = v.adults; childrenEl.value = v.children; ages = (v.childAges || []).slice();
      steppers.forEach(function (s) { s.sync(); });
      changed();
    };
    renderAges();
  }

  function quote(v) {
    if (isNaN(v.adults) || isNaN(v.children)) return { status: "incomplete", reasons: ["Choose the number of adults and children."] };
    if (!PRICED) return { status: "unavailable", reasons: ["Pricing is being finalized. Join the list and we’ll prepare a customized estimate."] };
    var q = ENGINE.familyQuote(CARD, { adults: v.adults, childAges: v.childAges.map(function (a) { return a || null; }) });
    if (q.status === "invalid" && v.childAges.some(function (a) { return !a; })) q = { status: "incomplete", reasons: ["Select an age range for each child to see your estimate."] };
    return q;
  }
  function familyLine(v) {
    var size = (v.adults || 0) + (v.children || 0);
    return plural(v.adults || 0, "adult", "adults") + " · " + plural(v.children || 0, "child", "children") + " · " + plural(size, "traveller", "travellers");
  }

  // =================================================================
  // CALCULATOR
  // =================================================================
  var calc = $("[data-calc]");
  var calcBuilder = null;
  var REF = { adults: 2, children: 2, childAges: ["3-5", "6-9"] };
  if (calc) {
    var cPriced = $("[data-calc-priced]", calc), cCustom = $("[data-calc-custom]", calc);
    var trackCalc = debounce(function (v, q) { track("calculator_change", { adults: v.adults, children: v.children, family_size: v.adults + v.children, status: q.status }); }, 1200);
    var renderCalc = function (v) {
      var q = quote(v);
      $("[data-calc-family]", calc).textContent = familyLine(v);
      var priced = q.status === "priced";
      cPriced.hidden = !priced; cCustom.hidden = priced;
      if (priced) {
        $("[data-calc-total]", calc).textContent = money(q.total);
        $("[data-calc-pp]", calc).textContent = (q.supplement ? "≈ " + money(q.perParticipant) : money(q.perParticipant)) + " per participant";
        var rows = q.lines.map(function (l) {
          return "<tr" + (l.isSupplement ? ' class="is-supp"' : "") + "><th scope=\"row\">" + esc(l.label) + (l.isSupplement ? "" : " × " + l.qty) + "</th><td>" + money(l.amount) + "</td></tr>";
        });
        $("[data-calc-lines] tbody", calc).innerHTML = rows.join("");
        var note = $("[data-calc-note]", calc);
        note.hidden = !q.notes.length; note.textContent = q.notes.join(" ");
        var bd = $("[data-calc-breakdown]", calc);
        bd.hidden = !q.allocation;
        if (q.allocation) ["accommodation", "transport", "other"].forEach(function (k) { $("[data-alloc='" + k + "']", bd).textContent = "≈ " + money(q.allocation[k]); });
      } else {
        $("[data-calc-custom-msg]", calc).textContent = (q.reasons || []).join(" ");
        $(".price-label", cCustom).textContent = q.status === "incomplete" ? "Almost there" : "Request a customized estimate";
      }
      trackCalc(v, q);
    };
    calcBuilder = new FamilyBuilder({
      adults: $("[data-calc-adults]", calc), children: $("[data-calc-children]", calc),
      agesBox: $("[data-calc-ages]", calc), agesFs: $("[data-calc-ages-fs]", calc),
      prefix: "calc", initialAges: REF.childAges, onChange: renderCalc,
    });
    renderCalc(calcBuilder.value());
    $("[data-calc-reset]", calc).addEventListener("click", function () { calcBuilder.set(REF); track("calculator_reset", {}); });
    $("[data-calc-cta]", calc).addEventListener("click", function () {
      if (formBuilder) formBuilder.set(calcBuilder.value());
      track("calculator_cta", { family_size: calcBuilder.value().adults + calcBuilder.value().children });
    });
  }

  // =================================================================
  // LOCAL MOUNTAIN COMPARISON (rendered from comparison-data.js)
  // =================================================================
  var cmpTable = $("[data-cmp]");
  if (cmpTable && CMP) {
    var M = CMP.mountains;
    var TYPE_LABEL = { "single-day": "Single-day ticket", "multi-day": "Multi-day product", "multi-visit": "Multi-visit pass" };
    var ticketsCell = function (m) {
      var out = "";
      if (!m.dayTicketVerified) out += '<p class="tk tk-unverified">Single-day ticket: <a href="' + esc(m.pricingUrl) + '" target="_blank" rel="noopener">check current resort pricing</a></p>';
      m.tickets.forEach(function (t) {
        out += '<p class="tk"><span class="tk-type">' + esc(TYPE_LABEL[t.type] || t.type) + "</span>" + esc(t.product) + ": <strong>" + money(t.adult, t.adult % 1 !== 0) + "</strong> adult · <strong>" +
          money(t.child, t.child % 1 !== 0) + "</strong> child (" + esc(t.childAges) + ')<span class="tk-note">' + esc(t.note) + ' <a href="' + esc(t.source) + '" target="_blank" rel="noopener">Source</a></span></p>';
      });
      if (m.isPackage) out += '<p class="tk tk-pkg">Lift tickets are <strong>not</strong> included in the getaway price.</p>';
      return out;
    };
    var ROWS = [
      ["Travel time from Vancouver", "travel"], ["Trip format", "format"], ["Accommodation", "accommodation"], ["Transportation", "transport"],
      ["Skiing", "skiing"], ["Village atmosphere", "village"], ["Family activities", "family"], ["Social experience", "social"],
      ["Best for", "bestFor"], ["Published lift-ticket prices (CAD, before tax)", ticketsCell],
    ];
    var html = "<thead><tr><th scope=\"col\" class=\"cmp-corner\">Compare</th>" + M.map(function (m) {
      return '<th scope="col"' + (m.isPackage ? ' class="cmp-us"' : "") + ">" + (m.photo ? '<img class="cmp-img" src="' + esc(m.photo.src) + '" alt="' + esc(m.photo.alt) + '" width="480" height="300" loading="lazy" decoding="async" />' : "") + esc(m.name) + '<span class="cmp-area">' + esc(m.area) + "</span>" + (m.isPackage ? '<span class="cmp-badge">Proposed getaway</span>' : "") + "</th>";
    }).join("") + "</tr></thead><tbody>";
    ROWS.forEach(function (r) {
      html += '<tr><th scope="row">' + esc(r[0]) + "</th>" + M.map(function (m) {
        var val = typeof r[1] === "function" ? r[1](m) : esc(m[r[1]]);
        return "<td" + (m.isPackage ? ' class="cmp-us"' : "") + ">" + val + "</td>";
      }).join("") + "</tr>";
    });
    cmpTable.insertAdjacentHTML("beforeend", html + "</tbody>");
    var checked = new Date(CMP.checkedOn + "T12:00:00").toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" });
    $("[data-cmp-notes]").textContent = "Lift-ticket prices are copied from each resort’s official website on " + checked +
      ". They are ticket prices — not package prices — and resorts change them often, so check before you buy. Single-day tickets, multi-day products and multi-visit passes are labelled separately and aren’t directly comparable with each other or with a three-night getaway. Season passes aren’t compared. " + CMP.travelNote +
      " Not affiliated with any resort listed.";
    var credits = M.filter(function (m) { return m.photo; }).map(function (m) {
      var ph = m.photo;
      return esc(m.name) + ': <a href="' + esc(ph.source) + '" target="_blank" rel="noopener">' + esc(ph.author) + "</a>, " +
        (ph.licenseUrl ? '<a href="' + esc(ph.licenseUrl) + '" target="_blank" rel="noopener">' + esc(ph.license) + "</a>, cropped" : esc(ph.license));
    });
    $("[data-cmp-credits]").innerHTML = "Photos (Wikimedia Commons): " + credits.join(" · ") + ".";
    var reg = $("[data-cmp-region]");
    reg.addEventListener("scroll", debounce(function () { track("compare_scroll", {}); }, 1500), { passive: true, once: true });
  }

  // Lift-ticket budget helper (Sun Peaks published prices or user-entered values only)
  var lift = $("[data-lift]");
  var sp = CMP && CMP.mountains.filter(function (m) { return m.id === "sunpeaks"; })[0];
  if (lift && sp) {
    var prodSel = $("[data-lift-product]", lift);
    sp.tickets.forEach(function (t, i) { prodSel.insertAdjacentHTML("beforeend", '<option value="' + i + '">' + esc(t.product) + " (published price)</option>"); });
    prodSel.insertAdjacentHTML("beforeend", '<option value="custom">Enter my own price per day</option>');
    var renderLift = function () {
      var p = prodSel.value, isCustom = p === "custom", t = isCustom ? null : sp.tickets[+p];
      var multi = t && t.type === "multi-day";
      $$("[data-lift-custom]", lift).forEach(function (f) { f.hidden = !isCustom; });
      $("[data-lift-days-field]", lift).hidden = multi;
      var ad = Math.max(0, parseInt($("[data-lift-adults]", lift).value, 10) || 0);
      var kd = Math.max(0, parseInt($("[data-lift-kids]", lift).value, 10) || 0);
      var days = multi ? 3 : +$("[data-lift-days]", lift).value;
      var aRate = isCustom ? parseFloat($("[data-lift-custom-adult]", lift).value) : t.adult;
      var cRate = isCustom ? parseFloat($("[data-lift-custom-child]", lift).value) : t.child;
      var out = $("[data-lift-out]", lift);
      if ((ad && isNaN(aRate)) || (kd && isNaN(cRate))) { out.textContent = "Enter a price per day to see a total."; return; }
      var total = multi ? ad * aRate + kd * cRate : days * (ad * (aRate || 0) + kd * (cRate || 0));
      out.innerHTML = "<strong>" + money(total, total % 1 !== 0) + "</strong> estimated lift tickets for " + plural(ad, "adult", "adults") + " and " + plural(kd, "child", "children") + (multi ? " (3-day card)" : " × " + plural(days, "day", "days")) +
        ", before tax." + (isCustom ? " Based on the prices you entered." : " " + esc(t.note) + " Teens, children under 6 and online advance prices differ — <a href=\"" + esc(t.source) + "\" target=\"_blank\" rel=\"noopener\">check Sun Peaks’ current pricing</a>.");
    };
    lift.addEventListener("input", renderLift);
    lift.addEventListener("change", renderLift);
    renderLift();
  }

  window.__spxReady = true;

  // =================================================================
  // INTEREST FORM (multi-step)
  // =================================================================
  var form = $("[data-form]");
  var formBuilder = null;
  if (!form) return;

  var W = CFG.waitlist || {};
  var host = location.hostname;
  var isLocal = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  var MODE = W.endpoint ? "production" : (isLocal && location.protocol.indexOf("http") === 0 ? "dev" : "unconfigured");
  var ENDPOINT = MODE === "production" ? W.endpoint : (MODE === "dev" ? (W.devEndpoint || "/api/waitlist") : null);
  var badge = $("[data-dev-badge]");
  if (MODE === "dev") {
    badge.hidden = false;
    badge.textContent = "Development mode: answers are saved by the local dev server to data/waitlist.jsonl. Set waitlist.endpoint in config.js before going live.";
  } else if (MODE === "unconfigured") {
    console.error("[interest list] No backend configured. Set SPX_CONFIG.waitlist.endpoint in sunpeaks/config.js.");
  }

  // date options from config
  var dateBox = $("[data-date-options]");
  var DATE_OPTS = (CFG.trip || {}).dateOptions || [];
  DATE_OPTS.forEach(function (o) {
    dateBox.insertAdjacentHTML("beforeend", '<label class="chip"><input type="checkbox" name="preferredDates" value="' + esc(o.value) + '" /><span>' + esc(o.label) + "</span></label>");
  });

  var AREAS = $$("#wl-area option").map(function (o) { return o.value; }).filter(Boolean);
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var PHONE_RE = /^[0-9+().\-\s]{7,25}(\s*(x|ext\.?)\s*\d{1,6})?$/i;
  var OPTS = {
    dateFlexibility: ["fixed", "somewhat", "very"],
    skiInterest: ["yes", "some", "maybe", "no"],
    groupActivityInterest: ["most", "some", "independent"],
    priceComfort: ["very-comfortable", "comfortable-depending", "reconsider-price", "just-exploring"],
    likelihood: ["very-likely", "likely", "unsure", "just-exploring"],
    depositReadiness: ["yes", "possibly", "no"],
  };
  var STEP_FIELDS = {
    1: ["adults", "children", "childAges"],
    2: ["preferredDates", "dateFlexibility", "skiInterest", "groupActivityInterest"],
    3: ["priceComfort", "likelihood", "depositReadiness"],
    4: ["name", "email", "phone", "homeArea", "questions"],
  };
  var FIELD_LABELS = {
    adults: "Adults", children: "Children", childAges: "Children’s ages", preferredDates: "Travel windows",
    dateFlexibility: "Date flexibility", skiInterest: "Skiing interest", groupActivityInterest: "Group activities",
    priceComfort: "Price comfort", likelihood: "Likelihood to participate", depositReadiness: "Deposit readiness",
    name: "Name", email: "Email", phone: "Phone", homeArea: "Home city", questions: "Questions",
  };

  var loadedAt = Date.now();
  var started = false, submitting = false, attempted = {}, current = 1;
  var alertBox = $("[data-form-alert]");
  var submitBtn = $("[data-submit]");
  var successBox = $("[data-success]");
  var panels = $$("[data-step-panel]", form);

  function markStart() { if (!started) { started = true; track("interest_form_start", {}); } }
  form.addEventListener("focusin", markStart);
  form.addEventListener("input", markStart);

  var lastQuote = null;
  function renderFormEstimate(v) {
    var q = quote(v);
    lastQuote = q;
    var html;
    if (q.status === "priced") {
      html = '<p class="est-k">Estimated package price for ' + esc(familyLine(v)) + '</p><p class="est-v">' + money(q.total) + ' <span>CAD</span></p><p class="est-s">' +
        (q.supplement ? "Includes an estimated accommodation supplement of " + money(q.supplement) + ". " : money(q.perParticipant) + " per participant. ") +
        "Before any applicable taxes. Lift tickets, rentals, lessons, meals and childcare not included.</p>";
    } else if (q.status === "incomplete") {
      html = '<p class="est-k">' + esc(familyLine(v)) + '</p><p class="est-s">' + esc(q.reasons.join(" ")) + "</p>";
    } else {
      html = '<p class="est-k">' + esc(familyLine(v)) + '</p><p class="est-v est-v-sm">Customized estimate</p><p class="est-s">' + esc((q.reasons || []).join(" ")) + " We’ll prepare an estimate for your family once supplier pricing is confirmed.</p>";
    }
    $("[data-form-est]", form).innerHTML = html;
    $("[data-form-est2]", form).innerHTML = html;
    if (attempted[1]) liveValidate();
  }
  formBuilder = new FamilyBuilder({
    adults: form.elements.adults, children: form.elements.children,
    agesBox: $("[data-form-ages]", form), agesFs: $("[data-ages-fs]", form),
    prefix: "wl", initialAges: [], onChange: renderFormEstimate,
  });
  renderFormEstimate(formBuilder.value());

  var qBox = form.elements.questions, counter = $("[data-count]", form);
  qBox.addEventListener("input", function () { counter.textContent = qBox.value.length + " / 1000"; });

  function radio(name) { var r = form.querySelector("input[name='" + name + "']:checked"); return r ? r.value : ""; }
  function checks(name) { return $$("input[name='" + name + "']:checked", form).map(function (c) { return c.value; }); }
  function readForm() {
    var el = form.elements, fam = formBuilder.value();
    return {
      adults: fam.adults, children: fam.children, childAges: fam.childAges,
      preferredDates: checks("preferredDates"), dateFlexibility: radio("dateFlexibility"),
      skiInterest: radio("skiInterest"), accommodationNeeds: checks("accommodationNeeds"),
      groupActivityInterest: radio("groupActivityInterest"),
      priceComfort: radio("priceComfort"), likelihood: radio("likelihood"), depositReadiness: radio("depositReadiness"),
      name: el.name.value.trim(), email: el.email.value.trim(), phone: el.phone.value.trim(),
      homeArea: el.homeArea.value, questions: el.questions.value.trim(),
      marketingConsent: el.marketingConsent.checked, website: el.website.value,
    };
  }
  function validate(d) {
    var e = {};
    if (isNaN(d.adults) || d.adults < 1 || d.adults > 6) e.adults = "Please choose between 1 and 6 adults.";
    if (isNaN(d.children) || d.children < 0 || d.children > 6) e.children = "Please choose between 0 and 6 children.";
    if (!e.children && d.childAges.some(function (a) { return AGE_BANDS.indexOf(a) === -1; })) e.childAges = "Please choose an age range for each child.";
    if (!d.preferredDates.length) e.preferredDates = "Please choose at least one travel window.";
    Object.keys(OPTS).forEach(function (k) { if (OPTS[k].indexOf(d[k]) === -1) e[k] = "Please choose one option."; });
    if (!d.name) e.name = "Please tell us your name.";
    else if (d.name.length > 80) e.name = "Please keep your name under 80 characters.";
    if (!d.email) e.email = "Please enter your email so we can reach you.";
    else if (!EMAIL_RE.test(d.email) || d.email.length > 254) e.email = "That email doesn’t look quite right — please check it.";
    if (d.phone && !PHONE_RE.test(d.phone)) e.phone = "Please check the phone number, or leave it blank.";
    if (AREAS.indexOf(d.homeArea) === -1) e.homeArea = "Please choose your home city.";
    if (d.questions.length > 1000) e.questions = "Please keep your note under 1,000 characters.";
    return e;
  }

  function groupEl(name) { return form.querySelector("[data-group='" + name + "']"); }
  function focusTarget(name) {
    if (name === "childAges") return $("[data-form-ages] select", form);
    if (groupEl(name)) return form.querySelector("input[name='" + name + "']");
    return form.elements[name];
  }
  function setError(name, msg) {
    var errEl = form.querySelector("[data-err-for='" + name + "']");
    if (errEl) errEl.textContent = msg || "";
    if (name === "childAges") {
      $$("[data-form-ages] select", form).forEach(function (s) {
        if (msg && !s.value) s.setAttribute("aria-invalid", "true"); else s.removeAttribute("aria-invalid");
      });
      return;
    }
    var g = groupEl(name);
    if (g) { g.classList.toggle("is-invalid", !!msg); return; }
    var f = form.elements[name];
    if (!f) return;
    if (msg) f.setAttribute("aria-invalid", "true"); else f.removeAttribute("aria-invalid");
  }
  function showAlert(html, kind) { alertBox.innerHTML = html; alertBox.hidden = false; alertBox.setAttribute("data-kind", kind); }
  function hideAlert() { alertBox.hidden = true; alertBox.innerHTML = ""; }
  function liveValidate() {
    var errs = validate(readForm());
    Object.keys(attempted).forEach(function (step) {
      STEP_FIELDS[step].forEach(function (k) { setError(k, errs[k] || ""); });
    });
    if (alertBox.getAttribute("data-kind") === "validation" && !STEP_FIELDS[current].some(function (k) { return errs[k]; })) hideAlert();
  }
  form.addEventListener("change", liveValidate);
  form.addEventListener("input", liveValidate);

  function checkStep(step) {
    attempted[step] = true;
    var errs = validate(readForm());
    var keys = STEP_FIELDS[step].filter(function (k) { return errs[k]; });
    STEP_FIELDS[step].forEach(function (k) { setError(k, errs[k] || ""); });
    if (!keys.length) { hideAlert(); return true; }
    showAlert("<strong>Almost there — please check " + (keys.length === 1 ? "this field" : "these " + keys.length + " fields") + ":</strong><ul>" +
      keys.map(function (k) { return "<li><a href='#' data-goto='" + k + "'>" + esc(FIELD_LABELS[k]) + "</a></li>"; }).join("") + "</ul>", "validation");
    $$("[data-goto]", alertBox).forEach(function (a) {
      a.addEventListener("click", function (e) { e.preventDefault(); var t = focusTarget(a.getAttribute("data-goto")); if (t) t.focus(); });
    });
    var first = focusTarget(keys[0]);
    if (first) first.focus({ preventScroll: true });
    alertBox.scrollIntoView({ behavior: "smooth", block: "center" });
    track("interest_validation_error", { step: step, fields: keys.join(",") });
    return false;
  }

  function goTo(step) {
    current = step;
    panels.forEach(function (p) { p.hidden = +p.getAttribute("data-step-panel") !== step; });
    $$("[data-progress-step]", form).forEach(function (li) {
      var n = +li.getAttribute("data-progress-step");
      li.classList.toggle("is-done", n < step);
      if (n === step) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    var legend = $("[data-step-panel='" + step + "'] .fs-legend", form);
    $("[data-wl-card]").scrollIntoView({ behavior: "smooth", block: "start" });
    if (legend) { legend.setAttribute("tabindex", "-1"); legend.focus({ preventScroll: true }); }
    track("interest_step_view", { step: step });
  }
  $$("[data-next]", form).forEach(function (b) { b.addEventListener("click", function () { if (checkStep(current)) goTo(current + 1); }); });
  $$("[data-back]", form).forEach(function (b) { b.addEventListener("click", function () { hideAlert(); goTo(current - 1); }); });
  // Enter key in a text field on steps 1–3 should advance, not submit.
  form.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && current < 4 && e.target.tagName === "INPUT") { e.preventDefault(); if (checkStep(current)) goTo(current + 1); }
  });

  function utm() {
    var q = new URLSearchParams(location.search), out = {};
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].forEach(function (k) { if (q.get(k)) out[k] = q.get(k).slice(0, 100); });
    return out;
  }
  function setLoading(on) {
    submitting = on;
    submitBtn.classList.toggle("is-loading", on);
    submitBtn.setAttribute("aria-busy", String(on));
    $(".submit-label", submitBtn).textContent = on ? "Sending your answers…" : "Join the Family Interest List";
  }
  function postJSON(url, payload, timeoutMs) {
    var ctrl = "AbortController" in window ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs) : null;
    // text/plain avoids a CORS preflight (required for Google Apps Script).
    return fetch(url, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload), signal: ctrl ? ctrl.signal : undefined, redirect: "follow",
    }).then(function (res) {
      return res.text().then(function (txt) {
        var body = null; try { body = JSON.parse(txt); } catch (e) { /* not JSON */ }
        return { status: res.status, ok: res.ok, body: body };
      });
    }).finally(function () { if (timer) clearTimeout(timer); });
  }
  var consentText = ($(".consent .check span", form) || {}).textContent || "";
  var contact = ORG.contactEmail || "";

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (submitting) return;
    if (current !== 4) { if (checkStep(current)) goTo(current + 1); return; }
    track("interest_submit_attempt", {});
    for (var s = 1; s <= 4; s++) {
      if (!checkStep(s)) { if (s !== current) { goTo(s); checkStep(s); } return; }
    }
    var d = readForm();
    if (MODE === "unconfigured") {
      showAlert("<strong>Our interest list isn’t accepting online responses just yet.</strong>Your answers have <em>not</em> been saved. Please try again soon, or email us at <a href='mailto:" + esc(contact) + "'>" + esc(contact) + "</a> and we’ll add your family by hand.", "server");
      track("interest_submit_error", { reason: "not_configured" });
      return;
    }
    var q = lastQuote || quote(d);
    var payload = {
      name: d.name, email: d.email, phone: d.phone, homeArea: d.homeArea,
      adults: d.adults, children: d.children, childAges: d.childAges,
      preferredDates: d.preferredDates, dateFlexibility: d.dateFlexibility, skiInterest: d.skiInterest,
      accommodationNeeds: d.accommodationNeeds, groupActivityInterest: d.groupActivityInterest,
      priceComfort: d.priceComfort, likelihood: d.likelihood, depositReadiness: d.depositReadiness,
      questions: d.questions,
      estimate: { status: q.status, total: q.total || null, perParticipant: q.perParticipant ? Math.round(q.perParticipant * 100) / 100 : null,
                  supplement: q.supplement || 0, pricingVersion: CARD.assumptionsVersion || "" },
      marketingConsent: d.marketingConsent, marketingConsentText: d.marketingConsent ? consentText.trim() : "",
      consentVersion: (CFG.privacy || {}).consentVersion || "",
      pageUrl: location.origin + location.pathname, referrer: doc.referrer ? doc.referrer.slice(0, 300) : "",
      utm: utm(), clientSubmittedAt: new Date().toISOString(), elapsedMs: Date.now() - loadedAt,
      website: d.website,
    };
    setLoading(true);
    postJSON(ENDPOINT, payload, 20000).then(function (r) {
      if (r.body && r.body.ok === true) return onSuccess(d, q);
      var serverErrs = (r.body && r.body.errors) || null;
      if (serverErrs && typeof serverErrs === "object" && Object.keys(serverErrs).length) {
        Object.keys(serverErrs).forEach(function (k) { if (FIELD_LABELS[k]) setError(k, serverErrs[k]); });
        throw { reason: "server_validation", message: "Please check the highlighted answers and try again: " + Object.keys(serverErrs).map(function (k) { return FIELD_LABELS[k] || k; }).join(", ") + "." };
      }
      throw { reason: r.status === 429 ? "rate_limited" : "server_error_" + r.status,
              message: r.status === 429 ? "We’ve received a lot of submissions from your connection. Please wait a minute and try again." : null };
    }).catch(function (err) {
      var reason = (err && err.reason) || (err && err.name === "AbortError" ? "timeout" : "network");
      showAlert("<strong>Sorry — we couldn’t save your answers.</strong>" +
        esc((err && err.message) || "This is usually a connection hiccup. Your answers are still here, so please try again.") +
        " If it keeps happening, email <a href='mailto:" + esc(contact) + "'>" + esc(contact) + "</a>.", "server");
      alertBox.scrollIntoView({ behavior: "smooth", block: "center" });
      track("interest_submit_error", { reason: reason });
    }).finally(function () { setLoading(false); });
  });

  function onSuccess(d, q) {
    // Aggregate, non-identifying answers only.
    track("interest_submit_success", {
      adults: d.adults, children: d.children, family_size: d.adults + d.children, estimate_status: q.status,
      price_comfort: d.priceComfort, likelihood: d.likelihood, deposit_readiness: d.depositReadiness,
      ski_interest: d.skiInterest, home_area: d.homeArea, marketing_consent: d.marketingConsent ? "yes" : "no",
    });
    form.hidden = true;
    if (badge) badge.hidden = true;
    successBox.hidden = false;
    successBox.focus({ preventScroll: true });
    successBox.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  var shareBtn = $("[data-share]"), shareMsg = $("[data-share-msg]");
  if (shareBtn) {
    shareBtn.addEventListener("click", function () {
      var url = location.origin + location.pathname + "?utm_source=share&utm_medium=referral";
      var data = { title: "Sun Peaks Family Mountain Escape", text: "Thought your family might like this — a proposed family winter getaway to Sun Peaks from Metro Vancouver. Free interest list:", url: url };
      track("share_click", { method: navigator.share ? "native" : "copy" });
      if (navigator.share) { navigator.share(data).catch(function () {}); return; }
      if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(function () { shareMsg.textContent = "Link copied — paste it into a message to a friend."; },
          function () { shareMsg.textContent = url; });
      } else { shareMsg.textContent = url; }
    });
  }
})();
