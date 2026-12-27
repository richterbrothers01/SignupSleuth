/**
 * SignupSleuth snippet — ONE line. Paste this on your signup page and
 * nothing else:
 *
 *   <script src="https://sign.upsleuth.workers.dev/snippet.js"></script>
 *
 * That is the whole integration. The script saves the ss_ref code from
 * the URL (a visitor who clicked one of your short links lands with
 * ?ss_ref={code}), watches the signup form, and reports the signup to
 * SignupSleuth automatically when the signup succeeds.
 *
 * How success is detected — whichever fires first reports once:
 *   1. The page URL changes away from the signup page (single-page apps).
 *   2. A success message appears on the page ("check your email",
 *      "account created", "welcome", ...).
 *   3. The browser leaves the page (classic form submit) — reported
 *      with sendBeacon, then taken back if the signup page reloads
 *      showing an error, so a failed signup is not counted.
 *
 * The script never stops, changes or re-sends a form submit. It only
 * watches. With no stored code it silently does nothing.
 *
 * Manual override, only if auto-detect does not fit your site:
 *   SignupSleuth.reportSignup();
 * Call it after a signup succeeds. It is optional, never required.
 *
 * Google/Apple (OAuth) sign-up leaves your site and returns straight
 * to your app, so the signup page never sees success. For OAuth,
 * also install this line on the page users land on after sign-up
 * and call, with the account's creation time from your auth system:
 *   SignupSleuth.reportSignupIfNewAccount(user.createdAt);
 * It reports only when the account was created in the last
 * 5 minutes, so a returning user signing in with Google/Apple —
 * including from your sign-in page — is never counted as a signup.
 * If the account is older, the stored code is cleared instead.
 */
(function () {
  var CODE_KEY = "ss_ref";
  var PENDING_KEY = "ss_pending";
  // Report back to whichever host served this script, so the
  // workers.dev snippet posts to workers.dev and older vercel.app
  // installs keep posting to vercel.app (same database either way).
  var ORIGIN = "https://sign.upsleuth.workers.dev";
  // Capture-only mode (snippet.js?capture=1): store ss_ref from the URL
  // and do nothing else — no form watching, no auto-report. SignupSleuth
  // itself loads the snippet this way site-wide so a short link landing
  // on the homepage (not /signup) still stores the code; the full
  // snippet on the signup page does the reporting on signup success.
  // Without this, site-wide auto-detect would false-report on login or
  // dashboard form submits. Manual reportSignup() still works.
  var CAPTURE_ONLY = false;
  try {
    if (document.currentScript && document.currentScript.src) {
      var scriptUrl = new URL(document.currentScript.src);
      ORIGIN = scriptUrl.origin;
      CAPTURE_ONLY = scriptUrl.searchParams.get("capture") === "1";
    }
  } catch (e) {
    // Keep the default origin.
  }
  var API_URL = ORIGIN + "/api/signups";
  var RETRACT_URL = ORIGIN + "/api/signups/retract";

  function lsGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }
  function lsSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {
      // Storage unavailable (private mode). Attribution just won't persist.
    }
  }
  function lsRemove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (e) {
      // Ignore.
    }
  }
  function ssGet(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }
  function ssSet(key, value) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch (e) {
      // Ignore.
    }
  }
  function ssRemove(key) {
    try {
      window.sessionStorage.removeItem(key);
    } catch (e) {
      // Ignore.
    }
  }

  function uuid() {
    if (window.crypto && window.crypto.randomUUID) {
      return window.crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  // On load: save ss_ref from the URL, if present.
  try {
    var params = new URLSearchParams(window.location.search);
    var urlCode = params.get(CODE_KEY);
    if (urlCode) lsSet(CODE_KEY, urlCode);
  } catch (e) {
    // URL parsing failed; nothing to save.
  }

  function readCode() {
    return lsGet(CODE_KEY);
  }

  function getPending() {
    try {
      var raw = ssGet(PENDING_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }
  function setPending(attempt) {
    ssSet(PENDING_KEY, JSON.stringify(attempt));
  }
  function clearPending() {
    ssRemove(PENDING_KEY);
  }

  // True once this page has reported — one visit reports one signup.
  var reported = false;

  function report(attemptId) {
    var code = readCode();
    if (!code || reported) return Promise.resolve(false);
    reported = true;
    clearPending();
    return fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: code,
        source: "link",
        attemptId: attemptId || undefined,
      }),
    })
      .then(function (res) {
        if (res.ok) {
          lsRemove(CODE_KEY);
          return true;
        }
        // Report failed (server said no): let another path retry.
        reported = false;
        return false;
      })
      .catch(function () {
        reported = false;
        return false;
      });
  }

  // --- Success / error signals -------------------------------------------

  // Words that mean the signup worked. Checked against the page text.
  var SUCCESS_WORDS = [
    "check your email",
    "verify your email",
    "confirm your email",
    "account created",
    "welcome",
    "you are in",
    "signed up",
    "registration complete",
    "successfully created",
    "thanks for signing up",
  ];

  // Words that mean the signup failed. Only checked near the form, never
  // against the whole page, so help text cannot trigger a retract.
  var ERROR_WORDS = [
    "already exists",
    "email is already",
    "invalid",
    "incorrect",
    "try again",
    "something went wrong",
    "an error occurred",
    "could not create",
    "failed to",
    "password must",
    "is required",
  ];

  function bodyText() {
    try {
      return (document.body && document.body.innerText
        ? document.body.innerText
        : ""
      ).toLowerCase();
    } catch (e) {
      return "";
    }
  }

  function pageHasSuccessText() {
    var text = bodyText();
    for (var i = 0; i < SUCCESS_WORDS.length; i++) {
      if (text.indexOf(SUCCESS_WORDS[i]) !== -1) return true;
    }
    return false;
  }

  function pageHasError() {
    // A clear error marker anywhere on the page.
    try {
      if (document.querySelector('[role="alert"], [data-error]')) return true;
    } catch (e) {
      // querySelector failed; fall through to the text check.
    }
    // Otherwise, error words near the form only.
    var scope = document.body;
    try {
      var form = document.querySelector("form");
      if (form && form.parentElement) scope = form.parentElement;
    } catch (e) {
      // Ignore.
    }
    var text = "";
    try {
      text = (scope.innerText || "").toLowerCase();
    } catch (e) {
      text = "";
    }
    for (var i = 0; i < ERROR_WORDS.length; i++) {
      if (text.indexOf(ERROR_WORDS[i]) !== -1) return true;
    }
    return false;
  }

  if (!CAPTURE_ONLY) {
  // --- Load-time checks ---------------------------------------------------

  // A pending attempt from before this page loaded: if the page now shows
  // a clear error, the last signup failed (classic form reloaded the same
  // page) — take the optimistic report back. If the error is unclear, do
  // nothing: keep a possibly-real signup rather than delete a real one.
  // A pending attempt older than 30 minutes is stale; drop it silently.
  (function checkRetractOnLoad() {
    var pending = getPending();
    if (!pending) return;
    if (Date.now() - (pending.time || 0) > 30 * 60 * 1000) {
      clearPending();
      return;
    }
    if (!pageHasError()) return;
    try {
      fetch(RETRACT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: pending.code,
          attemptId: pending.attemptId,
        }),
        keepalive: true,
      }).catch(function () {
        // Retract failed; the row stays. It is one optimistic signup.
      });
    } catch (e) {
      // Ignore.
    }
    clearPending();
  })();

  // --- Auto-detect: watch the form ----------------------------------------

  // After a submit, poll for a success message for ~10 seconds.
  function watchForSuccessText(pending) {
    var deadline = Date.now() + 10000;
    var timer = setInterval(function () {
      if (reported) {
        clearInterval(timer);
        return;
      }
      if (pageHasSuccessText()) {
        clearInterval(timer);
        report(pending.attemptId);
        return;
      }
      if (Date.now() > deadline) clearInterval(timer);
    }, 500);
  }

  // Passive submit listener (capture phase). Never preventDefault, never
  // hijack the submit, never re-send the form — observation only. On
  // submit, record a pending attempt; success is detected separately.
  document.addEventListener(
    "submit",
    function () {
      var code = readCode();
      if (!code || reported) return;
      var pending = { code: code, attemptId: uuid(), time: Date.now() };
      setPending(pending);
      watchForSuccessText(pending);
    },
    true
  );

  // --- Auto-detect: SPA URL change ----------------------------------------

  var startPath = "";
  try {
    startPath = window.location.pathname;
  } catch (e) {
    startPath = "";
  }

  function onUrlChange() {
    var pending = getPending();
    if (!pending || reported) return;
    var now = "";
    try {
      now = window.location.pathname;
    } catch (e) {
      now = "";
    }
    if (!now || now === startPath) return;
    // The page moved after a submit. Give the new page a moment to show
    // an error; if it does, this was not a success — clear the attempt
    // and report nothing. Otherwise report.
    setTimeout(function () {
      if (reported) return;
      if (pageHasError()) {
        clearPending();
        return;
      }
      report(pending.attemptId);
    }, 800);
  }

  try {
    var _pushState = window.history.pushState;
    var _replaceState = window.history.replaceState;
    window.history.pushState = function () {
      _pushState.apply(window.history, arguments);
      onUrlChange();
    };
    window.history.replaceState = function () {
      _replaceState.apply(window.history, arguments);
      onUrlChange();
    };
    window.addEventListener("popstate", onUrlChange);
  } catch (e) {
    // History wrapping failed; the other two paths still work.
  }

  // --- Auto-detect: classic form navigation -------------------------------

  // The browser is leaving the page after a submit. Report optimistically
  // with sendBeacon: if the signup actually failed, the reloaded page
  // retracts it (see checkRetractOnLoad above).
  window.addEventListener("pagehide", function () {
    var pending = getPending();
    if (!pending || reported || !pending.code) return;
    try {
      if (navigator.sendBeacon) {
        var payload = JSON.stringify({
          code: pending.code,
          source: "link",
          attemptId: pending.attemptId,
        });
        navigator.sendBeacon(
          API_URL,
          new Blob([payload], { type: "application/json" })
        );
      }
    } catch (e) {
      // Beacon failed; nothing else can be done while leaving the page.
    }
  });

  } // end if (!CAPTURE_ONLY)

  // --- OAuth (Google/Apple) start marker --------------------------------
  // Clicking a Continue-with-Google/Apple button leaves the site.
  // Mark the start and pin one attemptId, so the report after the
  // return (reportSignupIfNewAccount on the landing page) dedupes
  // to exactly one signup even across reloads. Marking only: this
  // never reports by itself, because a returning user clicking the
  // same button must not be counted.
  document.addEventListener(
    "click",
    function (event) {
      try {
        if (!readCode() || reported) return;
        var el = event.target;
        var btn =
          el && el.closest ? el.closest("button, a, [role='button']") : null;
        if (!btn) return;
        var label = (
          (btn.innerText || btn.textContent || "") +
          " " +
          (btn.getAttribute("href") || "") +
          " " +
          (btn.getAttribute("aria-label") || "")
        ).toLowerCase();
        var isOAuth =
          label.indexOf("google") !== -1 || label.indexOf("apple") !== -1;
        if (!isOAuth) return;
        lsSet("ss_oauth_started", String(Date.now()));
        if (!lsGet("ss_attempt_id")) lsSet("ss_attempt_id", uuid());
      } catch (e) {
        // Observation only; never break the click.
      }
    },
    true
  );
  // A stale OAuth marker (started over 30 minutes ago) is dropped.
  try {
    var oauthStarted = Number(lsGet("ss_oauth_started") || 0);
    if (oauthStarted && Date.now() - oauthStarted > 30 * 60 * 1000) {
      lsRemove("ss_oauth_started");
    }
  } catch (e) {
    // Ignore.
  }

  window.SignupSleuth = {
    /**
     * Optional manual override. Call after a signup succeeds, only when
     * auto-detect does not fit your site. Returns a promise that resolves
     * to true when the signup was reported, false when there was no
     * stored code or the report failed. The stored code is cleared on
     * success, so one visit reports one signup.
     */
    reportSignup: function (attemptId) {
      return report(attemptId || lsGet("ss_attempt_id") || undefined);
    },
    /**
     * OAuth return: call on the page users land on after Google/
     * Apple sign-up or sign-in, passing the account creation time
     * (Date, epoch ms, or ISO string) from your auth system.
     * Reports only for a brand-new account (created within the
     * last 5 minutes); a returning account clears the stored code
     * and reports nothing. Resolves true only when reported.
     */
    reportSignupIfNewAccount: function (createdAt) {
      var createdMs =
        createdAt instanceof Date
          ? createdAt.getTime()
          : typeof createdAt === "number"
            ? createdAt
            : Date.parse(String(createdAt || ""));
      lsRemove("ss_oauth_started");
      if (!readCode()) return Promise.resolve(false);
      var age = Date.now() - createdMs;
      if (!isFinite(createdMs) || age < -60000 || age > 5 * 60 * 1000) {
        // Returning user (or unknown creation time): never count a
        // sign-in as a signup, and do not keep the code around.
        lsRemove(CODE_KEY);
        lsRemove("ss_attempt_id");
        return Promise.resolve(false);
      }
      if (!lsGet("ss_attempt_id")) lsSet("ss_attempt_id", uuid());
      return report(lsGet("ss_attempt_id")).then(function (ok) {
        if (ok) lsRemove("ss_attempt_id");
        return ok;
      });
    },
  };
})();
