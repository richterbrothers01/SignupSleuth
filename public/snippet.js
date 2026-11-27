/**
 * SignupSleuth snippet — the one line any site pastes on its signup page.
 *
 * Plain JavaScript, no dependencies. Two steps for the site:
 *
 *   1. Add this script to the signup page:
 *      <script src="https://signupsleuth.vercel.app/snippet.js"></script>
 *   2. After a signup succeeds, call:
 *      SignupSleuth.reportSignup();
 *
 * How it works: when a visitor arrives through a SignupSleuth short link,
 * the redirect appends ?ss_ref={code} to the destination URL. This script
 * saves that code to localStorage, so it survives the visitor navigating
 * around before signing up. reportSignup() sends the stored code to
 * SignupSleuth, which ties the signup to the post the link came from.
 * With no stored code it silently does nothing.
 */
(function () {
  var KEY = "ss_ref";
  var API_URL = "https://signupsleuth.vercel.app/api/signups";

  function readStored() {
    try {
      return window.localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
  }

  function save(code) {
    try {
      window.localStorage.setItem(KEY, code);
    } catch (e) {
      // Storage unavailable (private mode). Attribution just won't persist.
    }
  }

  function clear() {
    try {
      window.localStorage.removeItem(KEY);
    } catch (e) {
      // Ignore.
    }
  }

  // On load: save ss_ref from the URL, if present.
  try {
    var params = new URLSearchParams(window.location.search);
    var code = params.get(KEY);
    if (code) save(code);
  } catch (e) {
    // URL parsing failed; nothing to save.
  }

  window.SignupSleuth = {
    /**
     * Report a signup to SignupSleuth. Call after a signup succeeds.
     * Returns a promise that resolves to true when the signup was
     * reported, false when there was no stored code or the report failed.
     * The stored code is cleared on success, so one visit reports one
     * signup.
     */
    reportSignup: function () {
      var stored = readStored();
      if (!stored) return Promise.resolve(false);
      return fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: stored, source: "link" }),
      })
        .then(function (res) {
          if (res.ok) {
            clear();
            return true;
          }
          return false;
        })
        .catch(function () {
          return false;
        });
    },
  };
})();
