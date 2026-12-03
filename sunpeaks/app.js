/* Sun Peaks Family Mountain Escape — page behaviour, waitlist form and analytics. */
(function () {
  "use strict";

  var CFG = window.SPX_CONFIG || {};
  var P = CFG.pricing || {};
  var doc = document;
  var $ = function (sel, root) { return (root || doc).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); };

  // ---------------------------------------------------------------- helpers
  function money(n) {
    if (n === null || n === undefined || n === "") return null;
    return "$" + Number(n).toLocaleString("en-CA", { maximumFractionDigits: 0 });
  }
  var TBC = "To be confirmed";

  // ------------------------------------------------------------- analytics
  // Every event goes to window.dataLayer (GTM-ready) and, if configured, to
  // Plausible or GA4. Never send names, emails or comments to analytics.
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
  var cfgValues = {
    familyPrice: money(P.familyPackagePrice) || TBC,
    currency: P.currency || "CAD",
    perPerson: money(P.perPersonBasis) || TBC,
    additionalChild: money(P.additionalChildPrice),
    additionalAdult: money(P.additionalAdultPrice),
    maxOccupancy: P.maxFamilyOccupancy ? P.maxFamilyOccupancy + " people" : null,
    datesText: (CFG.trip || {}).datesText,
    organizerName: (CFG.organizer || {}).name,
    organizerLocation: (CFG.organizer || {}).location,
    contactEmail: (CFG.organizer || {}).contactEmail,
    retentionText: (CFG.privacy || {}).retentionText,
  };
  $$("[data-cfg]").forEach(function (el) {
    var key = el.getAttribute("data-cfg");
    var val = cfgValues[key];
    if (key === "additionalChild" || key === "additionalAdult" || key === "maxOccupancy") {
      el.textContent = val || TBC;
      el.classList.toggle("tbc", !val);
      return;
    }
    if (val) el.textContent = val;
  });
  $$("[data-cfg-mailto]").forEach(function (el) { if (cfgValues.contactEmail) el.href = "mailto:" + cfgValues.contactEmail; });
  $$("[data-cfg-href='organizerSite']").forEach(function (el) { if ((CFG.organizer || {}).website) el.href = CFG.organizer.website; });
  $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });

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

  // ------------------------------------------------------------ CTA clicks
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
  var wlSection = $("#waitlist");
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

  // ------------------------------------------------------------- FAQ track
  $$(".faq details").forEach(function (d) {
    d.addEventListener("toggle", function () {
      if (d.open) track("faq_open", { question: ($("summary", d) || {}).textContent });
    });
  });

  window.__spxReady = true;

  // =================================================================
  // WAITLIST FORM
  // =================================================================
  var form = $("[data-form]");
  if (!form) return;

  var W = CFG.waitlist || {};
  var host = location.hostname;
  var isLocal = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  var MODE = W.endpoint ? "production" : (isLocal && location.protocol.indexOf("http") === 0 ? "dev" : "unconfigured");
  var ENDPOINT = MODE === "production" ? W.endpoint : (MODE === "dev" ? (W.devEndpoint || "/api/waitlist") : null);

  var badge = $("[data-dev-badge]");
  if (MODE === "dev") {
    badge.hidden = false;
    badge.textContent = "Development mode: submissions are saved by the local dev server to data/waitlist.jsonl. Set waitlist.endpoint in config.js before going live.";
  } else if (MODE === "unconfigured") {
    console.error("[waitlist] No backend configured. Set SPX_CONFIG.waitlist.endpoint in sunpeaks/config.js.");
  }

  var AREAS = $$("#wl-area option").map(function (o) { return o.value; }).filter(Boolean);
  var AGE_VALUES = ["under-3", "3-5", "6-9", "10-12", "13-plus"];
  var CHOICES = ["yes", "maybe", "no"];
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var loadedAt = Date.now();
  var started = false;
  var submitting = false;

  var alertBox = $("[data-form-alert]");
  var submitBtn = $("[data-submit]");
  var successBox = $("[data-success]");
  var estimate = $("[data-family-est]");
  var commentBox = form.elements.comments;
  var counter = $("[data-count]");
  var agesFs = $("[data-ages-fs]");

  // form-start tracking (first meaningful interaction)
  function markStart() {
    if (started) return;
    started = true;
    track("waitlist_form_start", {});
  }
  form.addEventListener("focusin", markStart);
  form.addEventListener("input", markStart);

  // steppers
  $$("[data-stepper]").forEach(function (st) {
    var input = $("input", st);
    var minus = $("[data-step='-1']", st);
    var plus = $("[data-step='1']", st);
    function clamp() {
      var min = +input.min, max = +input.max;
      var v = parseInt(input.value, 10);
      if (isNaN(v)) return;
      if (v < min) input.value = min;
      if (v > max) input.value = max;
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
        clamp(); sync(); markStart();
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });
    input.addEventListener("input", sync);
    input.addEventListener("blur", function () { clamp(); sync(); updateFamily(); });
    sync();
  });

  // comment counter
  if (commentBox && counter) {
    commentBox.addEventListener("input", function () { counter.textContent = commentBox.value.length + " / 1000"; });
  }

  // live family summary
  function updateFamily() {
    var a = parseInt(form.elements.adults.value, 10);
    var c = parseInt(form.elements.children.value, 10);
    if (isNaN(a) || isNaN(c)) { estimate.textContent = ""; return; }
    agesFs.hidden = c === 0;
    if (c === 0) $$("input[name='childAges']", form).forEach(function (cb) { cb.checked = false; });

    var pa = P.familyPackageAdults || 2, pc = P.familyPackageChildren || 2;
    var base = money(P.familyPackagePrice);
    var size = a + c;
    var parts = [];
    var who = a + (a === 1 ? " adult" : " adults") + " and " + c + (c === 1 ? " child" : " children");
    if (a === pa && c === pc) {
      parts.push("Your family (" + who + ") matches the proposed family-of-four package: " + base + " " + (P.currency || "CAD") + ".");
    } else if (a >= pa && c >= pc) {
      var extra = [];
      if (c > pc) extra.push((c - pc) + " additional " + (c - pc === 1 ? "child" : "children") + " (" + (money(P.additionalChildPrice) ? money(P.additionalChildPrice) + " each" : "price to be confirmed") + ")");
      if (a > pa) extra.push((a - pa) + " additional " + (a - pa === 1 ? "adult" : "adults") + " (" + (money(P.additionalAdultPrice) ? money(P.additionalAdultPrice) + " each" : "price to be confirmed") + ")");
      parts.push("Your family (" + who + "): family-of-four package " + base + " plus " + extra.join(" and ") + ".");
    } else {
      parts.push("Your family (" + who + "): pricing for this family size will be confirmed before bookings open.");
    }
    if (P.maxFamilyOccupancy && size > P.maxFamilyOccupancy) {
      parts.push("Note: the proposed maximum per unit is " + P.maxFamilyOccupancy + " people — we’ll be in touch about options.");
    }
    estimate.textContent = parts.join(" ") + " All prices proposed.";
  }
  form.elements.adults.addEventListener("input", updateFamily);
  form.elements.children.addEventListener("input", updateFamily);
  updateFamily();

  // ----------------------------------------------------------- validation
  function readForm() {
    var el = form.elements;
    var radio = function (name) { var r = form.querySelector("input[name='" + name + "']:checked"); return r ? r.value : ""; };
    return {
      firstName: el.firstName.value.trim(),
      email: el.email.value.trim(),
      homeArea: el.homeArea.value,
      adults: parseInt(el.adults.value, 10),
      children: parseInt(el.children.value, 10),
      childAges: $$("input[name='childAges']:checked", form).map(function (c) { return c.value; }),
      skiInterest: radio("skiInterest"),
      priceInterest: radio("priceInterest"),
      comments: el.comments.value.trim(),
      marketingConsent: el.marketingConsent.checked,
      website: el.website.value,
    };
  }

  function validate(d) {
    var e = {};
    if (!d.firstName) e.firstName = "Please tell us your first name.";
    else if (d.firstName.length > 60) e.firstName = "Please keep your name under 60 characters.";
    if (!d.email) e.email = "Please enter your email so we can reach you.";
    else if (!EMAIL_RE.test(d.email) || d.email.length > 254) e.email = "That email doesn’t look quite right — please check it.";
    if (!d.homeArea || AREAS.indexOf(d.homeArea) === -1) e.homeArea = "Please choose your home city or area.";
    if (isNaN(d.adults) || d.adults < 1 || d.adults > 6) e.adults = "Please enter between 1 and 6 adults.";
    if (isNaN(d.children) || d.children < 0 || d.children > 8) e.children = "Please enter between 0 and 8 children.";
    if (!e.children && d.children > 0) {
      if (!d.childAges.length) e.childAges = "Please select at least one age range.";
      else if (d.childAges.length > d.children) e.childAges = "You’ve selected more age ranges than children — please adjust.";
      else if (d.childAges.some(function (a) { return AGE_VALUES.indexOf(a) === -1; })) e.childAges = "Please choose from the listed age ranges.";
    }
    if (CHOICES.indexOf(d.skiInterest) === -1) e.skiInterest = "Please choose Yes, Maybe or No.";
    if (CHOICES.indexOf(d.priceInterest) === -1) e.priceInterest = "Please choose one option.";
    if (d.comments.length > 1000) e.comments = "Please keep your note under 1,000 characters.";
    return e;
  }

  var FIELD_LABELS = { firstName: "First name", email: "Email", homeArea: "Home city or area", adults: "Number of adults", children: "Number of children", childAges: "Children’s ages", skiInterest: "Skiing interest", priceInterest: "Price question", comments: "Comments" };

  function fieldEls(name) {
    if (name === "childAges") return [agesFs];
    if (name === "skiInterest" || name === "priceInterest") {
      var r = form.querySelector("input[name='" + name + "']");
      return [r.closest("fieldset")];
    }
    return [form.elements[name]];
  }
  function focusTarget(name) {
    if (name === "childAges" || name === "skiInterest" || name === "priceInterest") return form.querySelector("input[name='" + name + "']");
    return form.elements[name];
  }
  function setError(name, msg) {
    var errEl = form.querySelector("[data-err-for='" + name + "']");
    if (errEl) errEl.textContent = msg || "";
    fieldEls(name).forEach(function (f) {
      if (!f) return;
      if (f.tagName === "FIELDSET") f.classList.toggle("is-invalid", !!msg);
      else if (msg) f.setAttribute("aria-invalid", "true"); else f.removeAttribute("aria-invalid");
    });
  }
  function clearErrors() { Object.keys(FIELD_LABELS).forEach(function (k) { setError(k, ""); }); }

  function showAlert(html) { alertBox.innerHTML = html; alertBox.hidden = false; }
  function hideAlert() { alertBox.hidden = true; alertBox.innerHTML = ""; }

  // re-validate individual fields once the user has seen an error
  var attempted = false;
  form.addEventListener("change", function () { if (attempted) liveValidate(); });
  form.addEventListener("input", function () { if (attempted) liveValidate(); });
  function liveValidate() {
    var errs = validate(readForm());
    Object.keys(FIELD_LABELS).forEach(function (k) { setError(k, errs[k] || ""); });
    if (!Object.keys(errs).length && alertBox.getAttribute("data-kind") === "validation") hideAlert();
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function utm() {
    var q = new URLSearchParams(location.search), out = {};
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].forEach(function (k) { if (q.get(k)) out[k] = q.get(k).slice(0, 100); });
    return out;
  }

  function setLoading(on) {
    submitting = on;
    submitBtn.classList.toggle("is-loading", on);
    submitBtn.setAttribute("aria-busy", String(on));
    $(".submit-label", submitBtn).textContent = on ? "Saving your spot…" : "Save my family’s spot on the waitlist";
  }

  function postJSON(url, payload, timeoutMs) {
    var ctrl = "AbortController" in window ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs) : null;
    // text/plain avoids a CORS preflight (required for Google Apps Script).
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined,
      redirect: "follow",
    }).then(function (res) {
      return res.text().then(function (txt) {
        var body = null;
        try { body = JSON.parse(txt); } catch (e) { /* not JSON */ }
        return { status: res.status, ok: res.ok, body: body };
      });
    }).finally(function () { if (timer) clearTimeout(timer); });
  }

  var consentText = ($(".consent .check span") || {}).textContent || "";

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (submitting) return;
    attempted = true;
    hideAlert();
    clearErrors();

    var d = readForm();
    var errs = validate(d);
    var keys = Object.keys(errs);
    track("waitlist_submit_attempt", {});
    if (keys.length) {
      keys.forEach(function (k) { setError(k, errs[k]); });
      alertBox.setAttribute("data-kind", "validation");
      showAlert("<strong>Almost there — please check " + (keys.length === 1 ? "this field" : "these " + keys.length + " fields") + ":</strong><ul>" +
        keys.map(function (k) { return "<li><a href='#' data-goto='" + k + "'>" + esc(FIELD_LABELS[k]) + "</a></li>"; }).join("") + "</ul>");
      $$("[data-goto]", alertBox).forEach(function (a) {
        a.addEventListener("click", function (e) { e.preventDefault(); var t = focusTarget(a.getAttribute("data-goto")); if (t) t.focus(); });
      });
      var first = focusTarget(keys[0]);
      if (first) first.focus({ preventScroll: true });
      alertBox.scrollIntoView({ behavior: "smooth", block: "center" });
      track("waitlist_validation_error", { fields: keys.join(",") });
      return;
    }

    if (MODE === "unconfigured") {
      alertBox.setAttribute("data-kind", "server");
      showAlert("<strong>Our waitlist isn’t accepting online responses just yet.</strong>Your details have <em>not</em> been saved. Please try again soon, or email us at <a href='mailto:" + esc(cfgValues.contactEmail) + "'>" + esc(cfgValues.contactEmail) + "</a> and we’ll add your family by hand.");
      track("waitlist_submit_error", { reason: "not_configured" });
      return;
    }

    var payload = {
      firstName: d.firstName,
      email: d.email,
      homeArea: d.homeArea,
      adults: d.adults,
      children: d.children,
      childAges: d.children > 0 ? d.childAges : [],
      skiInterest: d.skiInterest,
      priceInterest: d.priceInterest,
      comments: d.comments,
      marketingConsent: d.marketingConsent,
      marketingConsentText: d.marketingConsent ? consentText.trim() : "",
      consentVersion: (CFG.privacy || {}).consentVersion || "",
      proposedFamilyPrice: P.familyPackagePrice,
      pageUrl: location.origin + location.pathname,
      referrer: doc.referrer ? doc.referrer.slice(0, 300) : "",
      utm: utm(),
      clientSubmittedAt: new Date().toISOString(),
      elapsedMs: Date.now() - loadedAt,
      website: d.website, // honeypot
    };

    setLoading(true);
    postJSON(ENDPOINT, payload, 20000).then(function (r) {
      if (r.body && r.body.ok === true) return onSuccess(d);
      var serverErrs = (r.body && r.body.errors) || null;
      if (serverErrs && typeof serverErrs === "object" && Object.keys(serverErrs).length) {
        Object.keys(serverErrs).forEach(function (k) { if (FIELD_LABELS[k]) setError(k, serverErrs[k]); });
        throw { reason: "server_validation", message: "Please check the highlighted fields and try again." };
      }
      throw { reason: r.status === 429 ? "rate_limited" : "server_error_" + r.status,
              message: r.status === 429 ? "We’ve received a lot of submissions from your connection. Please wait a minute and try again." : null };
    }).catch(function (err) {
      var reason = (err && err.reason) || (err && err.name === "AbortError" ? "timeout" : "network");
      alertBox.setAttribute("data-kind", "server");
      showAlert("<strong>Sorry — we couldn’t save your spot.</strong>" +
        esc((err && err.message) || "This is usually a connection hiccup. Your answers are still here, so please try again.") +
        " If it keeps happening, email <a href='mailto:" + esc(cfgValues.contactEmail) + "'>" + esc(cfgValues.contactEmail) + "</a>.");
      alertBox.scrollIntoView({ behavior: "smooth", block: "center" });
      track("waitlist_submit_error", { reason: reason });
    }).finally(function () { setLoading(false); });
  });

  function onSuccess(d) {
    track("waitlist_submit_success", {
      price_interest: d.priceInterest,
      ski_interest: d.skiInterest,
      adults: d.adults,
      children: d.children,
      family_size: d.adults + d.children,
      child_ages: d.childAges.join(","),
      home_area: d.homeArea,
      marketing_consent: d.marketingConsent ? "yes" : "no",
    });
    form.hidden = true;
    if (badge) badge.hidden = true;
    successBox.hidden = false;
    successBox.focus({ preventScroll: true });
    successBox.scrollIntoView({ behavior: "smooth", block: "center" });
    try { localStorage.setItem("spx_waitlist_joined", new Date().toISOString()); } catch (e) { /* ignore */ }
  }

  // share
  var shareBtn = $("[data-share]");
  var shareMsg = $("[data-share-msg]");
  if (shareBtn) {
    shareBtn.addEventListener("click", function () {
      var url = location.origin + location.pathname + "?utm_source=share&utm_medium=referral";
      var data = { title: "Sun Peaks Family Mountain Escape", text: "Thought your family might love this — a proposed family winter getaway to Sun Peaks from Metro Vancouver. Free waitlist:", url: url };
      track("share_click", { method: navigator.share ? "native" : "copy" });
      if (navigator.share) { navigator.share(data).catch(function () {}); return; }
      if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(function () { shareMsg.textContent = "Link copied — paste it into a message to a friend."; },
          function () { shareMsg.textContent = url; });
      } else { shareMsg.textContent = url; }
    });
  }
})();
