/**
 * SignupSleuth snippet — ONE line, installed SITE-WIDE, once:
 *
 *   <script src="https://sign.upsleuth.workers.dev/snippet.js"></script>
 *
 * Put it in your root layout / template so it loads on every page.
 * That is the whole integration. Wherever people sign up — a signup
 * page, a modal, an inline form on the homepage, an SPA route — the
 * snippet is already there:
 *
 *   1. It saves the ss_ref code from the URL on ANY landing page
 *      (a visitor who clicked one of your short links lands with
 *      ?ss_ref={code}), and keeps watching SPA route changes.
 *   2. It classifies forms before arming: new-password fields,
 *      confirm-password, name+email, terms checkboxes and signup
 *      wording mean signup; current-password and login wording mean
 *      login, and a returning login is NEVER counted.
 *   3. It watches for success however it happens: success message
 *      appearing (MutationObserver, covers modals), SPA navigation
 *      away from the auth view, a successful fetch/XHR call to a
 *      signup/register/auth endpoint, or a classic form navigation
 *      (sendBeacon, retracted if the page reloads showing an error).
 *   4. OAuth buttons (Google/Apple/GitHub/...) mark the start; the
 *      return is only counted for a brand-new account (see
 *      reportSignupIfNewAccount below).
 *
 * Privacy: the snippet never reads input values — no passwords, no
 * emails, nothing typed. It only looks at field types, autocomplete
 * hints, labels, URLs and response status codes. It never stops,
 * changes or re-sends a form submit. With no stored code it silently
 * does nothing. One stored code reports at most one signup.
 *
 * Manual override, only if auto-detect does not fit your site:
 *   SignupSleuth.reportSignup();
 *   SignupSleuth.reportSignup({ selfReport: "Instagram" });
 * The optional selfReport is your "how did you hear about us" answer,
 * passed by YOUR code — the snippet itself never reads input values.
 *
 * Activation (the second event that matters):
 *   SignupSleuth.reportActivation("created_project");
 * Call it when a signed-up user first does the core action. It is
 * tied to the same post as their signup, so posts can be ranked by
 * activated users, not raw signups.
 *
 * No stored code? A detected signup is still reported as unknown
 * source with just this site's hostname, so the owner can see the
 * unknown share trend. No page path, no personal data.
 *
 * Google/Apple (OAuth) sign-up leaves your site and returns straight
 * to your app. Because the snippet is site-wide it is already on the
 * landing page; call there, with the account's creation time:
 *   SignupSleuth.reportSignupIfNewAccount(user.createdAt);
 * It reports only when the account was created in the last
 * 5 minutes, so a returning user signing in — including from your
 * sign-in page — is never counted as a signup.
 */
(function () {
  if (window.__signupSleuthLoaded) return;
  window.__signupSleuthLoaded = true;

  var CODE_KEY = "ss_ref";
  var PENDING_KEY = "ss_pending";
  var ORIGIN = "https://sign.upsleuth.workers.dev";
  // Legacy capture-only mode (snippet.js?capture=1): store ss_ref and
  // do nothing else. Kept for old installs; new installs are site-wide
  // full snippet — form classification makes that safe on login and
  // dashboard pages.
  var CAPTURE_ONLY = false;
  try {
    if (document.currentScript && document.currentScript.src) {
      var scriptUrl = new URL(document.currentScript.src);
      ORIGIN = scriptUrl.origin;
      CAPTURE_ONLY = scriptUrl.searchParams.get("capture") === "1";
    }
  } catch (e) { /* keep default origin */ }
  var API_URL = ORIGIN + "/api/signups";
  var RETRACT_URL = ORIGIN + "/api/signups/retract";
  var EVENTS_URL = ORIGIN + "/api/events";

  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function lsRemove(k) { try { window.localStorage.removeItem(k); } catch (e) {} }
  function ssGet(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) {} }
  function ssRemove(k) { try { window.sessionStorage.removeItem(k); } catch (e) {} }

  function uuid() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  // Capture ss_ref on any page, and again after SPA navigations that
  // bring a fresh ?ss_ref= into the URL.
  function captureCode() {
    try {
      var code = new URLSearchParams(window.location.search).get(CODE_KEY);
      if (code) {
        // First click time wins for the same code: lag is measured
        // from when they first arrived, not a later re-click.
        if (lsGet(CODE_KEY) !== code || !lsGet("ss_ref_at")) {
          lsSet("ss_ref_at", String(Date.now()));
        }
        lsSet(CODE_KEY, code);
      }
    } catch (e) {}
  }
  captureCode();
  function readCode() { return lsGet(CODE_KEY); }

  function getPending() {
    try { var raw = ssGet(PENDING_KEY); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  }
  function setPending(p) { ssSet(PENDING_KEY, JSON.stringify(p)); }
  function clearPending() { ssRemove(PENDING_KEY); }

  var reported = false;
  function siteHost() {
    try { return window.location.hostname || undefined; } catch (e) { return undefined; }
  }
  function lagMs() {
    var at = Number(lsGet("ss_ref_at") || 0);
    if (!at) return undefined;
    var lag = Date.now() - at;
    return lag >= 0 && lag <= 90 * 86400000 ? lag : undefined;
  }
  function report(attemptId, selfReport) {
    var code = readCode();
    if (!code || reported) return Promise.resolve(false);
    reported = true;
    clearPending();
    return fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: code, source: "link",
        attemptId: attemptId || undefined,
        lagMs: lagMs(),
        selfReport: selfReport || undefined,
        siteHost: siteHost(),
      }),
    }).then(function (res) {
      if (res.ok) {
        // Keep the code for a later activation report, then clear
        // the live attribution so a second signup is never double-tagged.
        lsSet("ss_last_ref", code);
        lsSet("ss_last_ref_at", String(Date.now()));
        lsRemove(CODE_KEY); lsRemove("ss_ref_at"); lsRemove("ss_attempt_id");
        return true;
      }
      reported = false; return false;
    }).catch(function () { reported = false; return false; });
  }
  // Unknown-source signup: no stored code (cross-device, typed URL).
  // Hostname only, once per session, so the owner sees unknown trend.
  function reportUnknown(attemptId) {
    if (reported || ssGet("ss_unknown_reported")) return Promise.resolve(false);
    reported = true;
    ssSet("ss_unknown_reported", "1");
    clearPending();
    return fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "link",
        attemptId: attemptId || undefined,
        siteHost: siteHost(),
      }),
    }).then(function (res) {
      if (!res.ok) { reported = false; ssRemove("ss_unknown_reported"); }
      return res.ok;
    }).catch(function () {
      reported = false; ssRemove("ss_unknown_reported"); return false;
    });
  }
  function reportOrUnknown(attemptId) {
    return readCode() ? report(attemptId) : reportUnknown(attemptId);
  }

  // --- Classification: signup vs login vs neither ---------------------
  // Field types/autocomplete/labels only. Input VALUES are never read.
  var SIGNUP_WORDS = /\b(sign[ -]?up|create (an |your |free )?account|register|join( now| free| us| today)?|get started|start free|free trial)\b/i;
  var LOGIN_WORDS = /\b(log[ -]?in|sign[ -]?in|welcome back)\b/i;
  var SIGNUP_PATH = /\/(sign[-_]?up|register|registration|join|get[-_]?started|create[-_]?account|onboarding)(\/|$)/i;
  var LOGIN_PATH = /\/(log[-_]?in|sign[-_]?in)(\/|$)/i;

  function textOf(el) {
    try { return ((el.innerText || el.textContent || "") + " " +
      (el.getAttribute && (el.getAttribute("aria-label") || "")) + " " +
      (el.id || "") + " " + (typeof el.className === "string" ? el.className : "")).toLowerCase(); }
    catch (e) { return ""; }
  }

  // Returns "signup" | "login" | null for a form or form-like container.
  function classifyAuth(scope) {
    if (!scope || !scope.querySelectorAll) return null;
    var inputs = scope.querySelectorAll("input");
    var passwords = 0, newPassword = false, currentPassword = false,
        email = false, nameField = false, terms = false;
    for (var i = 0; i < inputs.length; i++) {
      var input = inputs[i];
      var type = (input.getAttribute("type") || "text").toLowerCase();
      var auto = (input.getAttribute("autocomplete") || "").toLowerCase();
      var hint = ((input.getAttribute("name") || "") + " " + (input.id || "") + " " +
        (input.getAttribute("placeholder") || "")).toLowerCase();
      if (type === "password") {
        passwords++;
        if (auto.indexOf("new-password") !== -1 || /confirm|new|create|choose/.test(hint)) newPassword = true;
        if (auto.indexOf("current-password") !== -1) currentPassword = true;
      }
      if (type === "email" || auto === "email" || auto === "username") email = true;
      if (auto === "name" || auto === "given-name" || /\b(full[ -]?name|first[ -]?name|your name)\b/.test(hint)) nameField = true;
      if (type === "checkbox" && /terms|privacy|agree|consent/.test(hint + " " + textOf(input.parentElement || input))) terms = true;
    }
    var label = textOf(scope);
    var action = "";
    try { action = (scope.getAttribute && (scope.getAttribute("action") || "")) || ""; } catch (e) {}
    var path = "";
    try { path = window.location.pathname; } catch (e) {}

    // Password reset / change / settings forms are not signups.
    if (/reset|forgot|change password|new password for|settings/.test(label + " " + action + " " + path)) return null;
    var signupScore = 0, loginScore = 0;
    if (newPassword) signupScore += 5;
    if (passwords >= 2) signupScore += 4; // password + confirm
    if (currentPassword && !newPassword) loginScore += 5;
    if (SIGNUP_WORDS.test(label)) signupScore += 3;
    if (LOGIN_WORDS.test(label) && !SIGNUP_WORDS.test(label)) loginScore += 3;
    if (SIGNUP_PATH.test(action) || SIGNUP_PATH.test(path)) signupScore += 3;
    if (LOGIN_PATH.test(action) || LOGIN_PATH.test(path)) loginScore += 3;
    if (email && (nameField || terms)) signupScore += 3;
    if (passwords >= 1 && email) signupScore += 1;

    if (signupScore >= 4 && signupScore > loginScore) return "signup";
    if (loginScore >= 3 && loginScore >= signupScore) return "login";
    // Email-only signup (magic link / OTP): email field + signup wording.
    if (email && SIGNUP_WORDS.test(label) && !LOGIN_WORDS.test(label)) return "signup";
    return null;
  }

  // --- Success / error signals -----------------------------------------
  var SUCCESS_WORDS = [
    "check your email", "verify your email", "confirm your email",
    "account created", "welcome", "you are in", "signed up",
    "registration complete", "successfully created", "thanks for signing up",
  ];
  var ERROR_WORDS = [
    "already exists", "email is already", "invalid", "incorrect",
    "try again", "something went wrong", "an error occurred",
    "could not create", "failed to", "password must", "is required",
  ];
  function bodyText() {
    try { return (document.body && document.body.innerText ? document.body.innerText : "").toLowerCase(); }
    catch (e) { return ""; }
  }
  function pageHasSuccessText() {
    var text = bodyText();
    for (var i = 0; i < SUCCESS_WORDS.length; i++)
      if (text.indexOf(SUCCESS_WORDS[i]) !== -1) return true;
    return false;
  }
  function pageHasError() {
    try { if (document.querySelector('[role="alert"], [data-error]')) return true; } catch (e) {}
    var scope = document.body;
    try {
      var form = document.querySelector("form");
      if (form && form.parentElement) scope = form.parentElement;
    } catch (e) {}
    var text = "";
    try { text = (scope.innerText || "").toLowerCase(); } catch (e) {}
    for (var i = 0; i < ERROR_WORDS.length; i++)
      if (text.indexOf(ERROR_WORDS[i]) !== -1) return true;
    return false;
  }

  function arm() {
    var code = readCode();
    if (reported) return null;
    var existing = getPending();
    if (existing && Date.now() - (existing.time || 0) < 5 * 60 * 1000) return existing;
    var pending = { code: code, attemptId: uuid(), time: Date.now() };
    setPending(pending);
    watchForSuccess(pending);
    return pending;
  }

  // Success text via MutationObserver (modal/inline success included)
  // with a polling fallback, for ~15s after arming.
  var successObserver = null;
  function watchForSuccess(pending) {
    var deadline = Date.now() + 15000;
    function check() {
      if (reported) { stop(); return; }
      if (pageHasSuccessText()) { stop(); reportOrUnknown(pending.attemptId); return; }
      if (Date.now() > deadline) stop();
    }
    function stop() {
      if (successObserver) { successObserver.disconnect(); successObserver = null; }
      clearInterval(timer);
    }
    var timer = setInterval(check, 600);
    try {
      if (window.MutationObserver && document.body) {
        if (successObserver) successObserver.disconnect();
        successObserver = new MutationObserver(check);
        successObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
      }
    } catch (e) { /* polling still runs */ }
  }

  if (!CAPTURE_ONLY) {
    // Retract an optimistic report if the signup page reloaded with an error.
    (function checkRetractOnLoad() {
      var pending = getPending();
      if (!pending || !pending.code) return;
      if (Date.now() - (pending.time || 0) > 30 * 60 * 1000) { clearPending(); return; }
      if (!pageHasError()) return;
      try {
        fetch(RETRACT_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: pending.code, attemptId: pending.attemptId }),
          keepalive: true,
        }).catch(function () {});
      } catch (e) {}
      clearPending();
    })();

    // Form submits anywhere (page, modal, inline): arm only when the
    // form classifies as signup. Login forms never arm.
    document.addEventListener("submit", function (event) {
      try {
        if (reported) return;
        if (classifyAuth(event.target) === "signup") arm();
      } catch (e) {}
    }, true);

    // Button-driven auth with no <form> (div buttons, SPA handlers):
    // a click on a signup-labelled submit-ish button inside a
    // signup-classified container arms the same way.
    document.addEventListener("click", function (event) {
      try {
        if (reported) return;
        var el = event.target;
        var btn = el && el.closest ? el.closest("button, [role='button'], input[type='submit']") : null;
        if (!btn) return;
        var label = textOf(btn) + " " + (btn.getAttribute("value") || "");
        if (!SIGNUP_WORDS.test(label)) return;
        var scope = btn.closest("form, [role='dialog'], dialog, section, main, div");
        // Walk up a few levels to find the container holding the fields.
        for (var depth = 0; scope && depth < 5; depth++) {
          if (classifyAuth(scope) === "signup") { arm(); return; }
          scope = scope.parentElement;
        }
      } catch (e) {}
    }, true);

    // --- fetch/XHR auth endpoints -------------------------------------
    // URL + method + status only; request/response bodies never read.
    var SIGNUP_ENDPOINT = /(sign[-_]?up|register|registration|create[-_]?account|join)(\/|$|\?)/i;
    var LOGIN_ENDPOINT = /(log[-_]?in|sign[-_]?in|oauth\/token|session)(\/|$|\?)/i;
    var AUTH_ENDPOINT = /\/(auth|accounts|identity|users)(\/|$|\?)/i;
    function onAuthResponse(url, method, status) {
      try {
        if (reported || status < 200 || status >= 300) return;
        if ((method || "GET").toUpperCase() === "GET") return;
        var u = String(url || "");
        if (u.indexOf(ORIGIN) === 0) return; // our own reporting
        if (SIGNUP_ENDPOINT.test(u)) {
          var pending = arm() || getPending();
          reportOrUnknown(pending ? pending.attemptId : undefined);
        } else if (AUTH_ENDPOINT.test(u) && !LOGIN_ENDPOINT.test(u) && getPending()) {
          // Generic auth endpoint succeeded while a signup form was
          // armed: that was the signup completing.
          reportOrUnknown(getPending().attemptId);
        }
        // Login endpoints: deliberately nothing. Returning users
        // signing in must never be counted.
      } catch (e) {}
    }
    try {
      var nativeFetch = window.fetch;
      if (nativeFetch) {
        window.fetch = function (input, init) {
          var url = typeof input === "string" ? input : (input && input.url) || "";
          var method = (init && init.method) || (input && input.method) || "GET";
          var result = nativeFetch.apply(window, arguments);
          try {
            result.then(function (res) { onAuthResponse(url, method, res && res.status); },
                        function () {});
          } catch (e) {}
          return result;
        };
      }
    } catch (e) {}
    try {
      var xhrOpen = window.XMLHttpRequest && window.XMLHttpRequest.prototype.open;
      var xhrSend = window.XMLHttpRequest && window.XMLHttpRequest.prototype.send;
      if (xhrOpen && xhrSend) {
        window.XMLHttpRequest.prototype.open = function (method, url) {
          this.__ssMethod = method; this.__ssUrl = url;
          return xhrOpen.apply(this, arguments);
        };
        window.XMLHttpRequest.prototype.send = function () {
          var xhr = this;
          try {
            xhr.addEventListener("load", function () {
              onAuthResponse(xhr.__ssUrl, xhr.__ssMethod, xhr.status);
            });
          } catch (e) {}
          return xhrSend.apply(this, arguments);
        };
      }
    } catch (e) {}

    // --- SPA route changes ---------------------------------------------
    var lastPath = "";
    try { lastPath = window.location.pathname; } catch (e) {}
    function onUrlChange() {
      captureCode();
      var now = "";
      try { now = window.location.pathname; } catch (e) {}
      if (!now || now === lastPath) return;
      var wasAuth = SIGNUP_PATH.test(lastPath) || LOGIN_PATH.test(lastPath) || /\/auth(\/|$)/i.test(lastPath);
      lastPath = now;
      var pending = getPending();
      if (!pending || reported) return;
      // Navigated after an armed signup submit: success unless the new
      // view shows an error or is just the login page (failed signup
      // bouncing to sign-in is not a signup).
      if (LOGIN_PATH.test(now) && !wasAuth) return;
      setTimeout(function () {
        if (reported) return;
        if (pageHasError()) { clearPending(); return; }
        reportOrUnknown(pending.attemptId);
      }, 800);
    }
    try {
      var _pushState = window.history.pushState;
      var _replaceState = window.history.replaceState;
      window.history.pushState = function () { _pushState.apply(window.history, arguments); onUrlChange(); };
      window.history.replaceState = function () { _replaceState.apply(window.history, arguments); onUrlChange(); };
      window.addEventListener("popstate", onUrlChange);
      window.addEventListener("hashchange", onUrlChange);
    } catch (e) {}

    // Classic form navigation: optimistic beacon, retracted on error reload.
    window.addEventListener("pagehide", function () {
      var pending = getPending();
      if (!pending || reported) return;
      if (!pending.code && ssGet("ss_unknown_reported")) return;
      try {
        if (navigator.sendBeacon) {
          navigator.sendBeacon(API_URL, new Blob([JSON.stringify({
            code: pending.code || undefined, source: "link",
            attemptId: pending.attemptId,
            lagMs: pending.code ? lagMs() : undefined,
            siteHost: siteHost(),
          })], { type: "application/json" }));
          if (!pending.code) ssSet("ss_unknown_reported", "1");
        }
      } catch (e) {}
    });
  }

  // --- OAuth start marker (any page, any provider) ---------------------
  document.addEventListener("click", function (event) {
    try {
      if (!readCode() || reported) return;
      var el = event.target;
      var btn = el && el.closest ? el.closest("button, a, [role='button']") : null;
      if (!btn) return;
      var label = (textOf(btn) + " " + (btn.getAttribute("href") || "")).toLowerCase();
      var isOAuth = /(continue|sign[ -]?(up|in)|log[ -]?in|join)[^<]{0,24}(google|apple|github|microsoft|discord|facebook|gitlab|bitbucket)/.test(label) ||
        /(accounts\.google\.com|appleid\.apple\.com|github\.com\/login\/oauth|login\.microsoftonline\.com)/.test(label);
      if (!isOAuth) return;
      lsSet("ss_oauth_started", String(Date.now()));
      if (!lsGet("ss_attempt_id")) lsSet("ss_attempt_id", uuid());
    } catch (e) {}
  }, true);
  try {
    var oauthStarted = Number(lsGet("ss_oauth_started") || 0);
    if (oauthStarted && Date.now() - oauthStarted > 30 * 60 * 1000) lsRemove("ss_oauth_started");
  } catch (e) {}

  window.SignupSleuth = {
    reportSignup: function (arg) {
      var attemptId = typeof arg === "string" ? arg : arg && arg.attemptId;
      var selfReport = arg && typeof arg === "object" ? arg.selfReport : undefined;
      if (!readCode()) return reportUnknown(attemptId || undefined);
      return report(attemptId || lsGet("ss_attempt_id") || undefined, selfReport);
    },
    reportActivation: function (eventName) {
      var code = readCode() || lsGet("ss_last_ref");
      if (!code) return Promise.resolve(false);
      var name = typeof eventName === "string" && /^[a-z][a-z0-9_]{0,39}$/.test(eventName)
        ? eventName : "activated";
      // Double-fire guard: same event inside 10s reports once.
      var guardKey = "ss_activation_" + name;
      var last = Number(ssGet(guardKey) || 0);
      if (Date.now() - last < 10000) return Promise.resolve(false);
      ssSet(guardKey, String(Date.now()));
      return fetch(EVENTS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code, event: name, attemptId: uuid() }),
      }).then(function (res) { return res.ok; })
        .catch(function () { return false; });
    },
    reportSignupIfNewAccount: function (createdAt) {
      var createdMs = createdAt instanceof Date ? createdAt.getTime()
        : typeof createdAt === "number" ? createdAt
        : Date.parse(String(createdAt || ""));
      lsRemove("ss_oauth_started");
      if (!readCode()) return Promise.resolve(false);
      var age = Date.now() - createdMs;
      if (!isFinite(createdMs) || age < -60000 || age > 5 * 60 * 1000) {
        lsRemove(CODE_KEY);
        lsRemove("ss_attempt_id");
        return Promise.resolve(false);
      }
      if (!lsGet("ss_attempt_id")) lsSet("ss_attempt_id", uuid());
      return report(lsGet("ss_attempt_id"));
    },
  };
})();
