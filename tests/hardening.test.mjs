// Integration/unit tests for the 26 Dec 2026 hardening pass.
// Run: npm test  (node:test + type stripping, no extra deps)
import { test } from "node:test";
import assert from "node:assert/strict";

const { validatedUsername, normalizeUsername, usernameError, nameError } = await import(
  "../src/lib/username.ts"
);
const { checkRateLimit, clientIp, throttleOnce } = await import(
  "../src/lib/rate-limit.ts"
);
const { checkDestination, detectSignupDestination } = await import("../src/lib/url-check.ts");
const { randomCode, getStore, ATTEMPT_ID_RE } = await import(
  "../src/lib/store.ts"
);

test("username: confusables rejected, case normalized", () => {
  assert.equal(validatedUsername("xforge"), "xforge");
  assert.equal(validatedUsername("XFORGE"), "xforge");
  assert.equal(validatedUsername("xfоrge"), null); // Cyrillic o
  assert.equal(validatedUsername("ｘforge"), null); // fullwidth x
  assert.equal(validatedUsername("ab"), null);
  assert.equal(normalizeUsername("  XForge "), "xforge");
});

test("username/name: 3-20, letters/numbers only, no specials", () => {
  assert.equal(validatedUsername("xforge"), "xforge");
  assert.equal(validatedUsername("ab"), null); // too short
  assert.equal(validatedUsername("a".repeat(20)), "a".repeat(20));
  assert.equal(validatedUsername("a".repeat(21)), null); // too long
  assert.equal(validatedUsername("x_forge"), null); // underscore is a special
  assert.equal(validatedUsername("x-forge"), null);
  assert.equal(validatedUsername("x.forge"), null);
  assert.equal(validatedUsername("x forge"), null);
  assert.equal(validatedUsername("xforge!"), null);
  assert.equal(usernameError("abc123"), null);
  assert.ok(usernameError("ab"));
  assert.ok(usernameError("a".repeat(21)));
  assert.ok(usernameError("bad_name"));
  assert.equal(nameError("Tabsi"), null);
  assert.equal(nameError("John Smith"), null);
  assert.ok(nameError("Jo"));
  assert.ok(nameError("a".repeat(21)));
  assert.ok(nameError("John!"));
  assert.ok(nameError("John_Smith"));
});

test("rate limiter: blocks after limit, IP precedence cf > xff", () => {
  const key = "test:" + Math.random();
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
  const blocked = checkRateLimit(key, 2, 60_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  const req = (h) => ({ headers: new Headers(h) });
  assert.equal(
    clientIp(req({ "cf-connecting-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" })),
    "1.2.3.4",
  );
  assert.equal(clientIp(req({ "x-forwarded-for": "9.9.9.9, 8.8.8.8" })), "9.9.9.9");
  assert.equal(clientIp(req({})), "unknown");
});

test("click throttle: second hit inside window throttled", () => {
  const key = "click:" + Math.random();
  assert.equal(throttleOnce(key, 10_000), true);
  assert.equal(throttleOnce(key, 10_000), false);
});

test("SSRF: private/encoded hosts rejected without fetch", async () => {
  const bad = [
    "http://127.0.0.1/",
    "http://2130706433/",
    "http://0x7f000001/",
    "http://0177.0.0.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.1/",
    "http://192.168.1.1/",
    "http://[::1]/",
    "http://[fd00::1]/",
    "http://[fe80::1]/",
    "http://localhost/",
    "file:///etc/passwd",
    "javascript:alert(1)",
  ];
  for (const url of bad) {
    const r = await checkDestination(url);
    assert.equal(r.ok, false, url + " should be rejected");
  }
});

test("short codes: word-6digits format, high uniqueness", () => {
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const code = randomCode();
    assert.match(code, /^[a-z]+-\d{6}$/);
    seen.add(code);
  }
  assert.ok(seen.size > 1990, "codes should be near-unique");
});

test("attemptId format: UUID only", () => {
  assert.ok(ATTEMPT_ID_RE.test(crypto.randomUUID()));
  assert.ok(!ATTEMPT_ID_RE.test("../../etc/passwd"));
  assert.ok(!ATTEMPT_ID_RE.test("short"));
});

test("store ownership + dedupe + wipe (in-memory backend)", async () => {
  delete process.env.DATABASE_URL;
  const store = getStore();
  const a = await store.createLink(
    { destination: "https://example.com", name: "A", channel: "Other" },
    "user-a",
  );
  // Other user cannot see/delete A's link (IDOR guard)
  const bLinks = await store.listLinks("user-b");
  assert.ok(!bLinks.some((l) => l.code === a.code));
  // Dedupe: same attemptId recorded once
  const attemptId = crypto.randomUUID();
  await store.recordSignup(a.code, "link", attemptId);
  await store.recordSignup(a.code, "link", attemptId);
  const signups = await store.listSignups("user-a", { limit: 1000, offset: 0 });
  const rows = Array.isArray(signups) ? signups : signups.signups;
  assert.equal(rows.filter((s) => s.attemptId === attemptId || s.attempt_id === attemptId).length <= 1, true);
  // Wipe removes A's data
  await store.deleteAllUserData("user-a");
  const after = await store.listLinks("user-a");
  assert.ok(!after.some((l) => l.code === a.code));
});

const { friendlyClerkError, isRateLimited, clerkRetryAfterSeconds, isVerificationExhausted } = await import(
  "../src/lib/clerk.ts"
);

test("clerk errors: no-password account and exhausted OTP mapped", () => {
  const strategy = {
    errors: [{
      code: "strategy_for_user_invalid",
      message: "The verification strategy is not valid for this account",
    }],
  };
  assert.match(friendlyClerkError(strategy), /doesn't have a password/);
  assert.match(friendlyClerkError(strategy), /Google or Apple/);
  assert.equal(isVerificationExhausted({ errors: [{ code: "verification_failed" }] }), true);
  assert.equal(isVerificationExhausted({ errors: [{ code: "form_code_incorrect" }] }), false);
  assert.match(
    friendlyClerkError({ errors: [{ code: "verification_failed", message: "failed" }] }),
    /Resend code/
  );
  // Clerk's per-verification attempt cap surfaces as a rate limit after
  // only a few wrong tries: verify paths auto-resend on this.
  assert.equal(isRateLimited({ errors: [{ code: "too_many_requests" }] }), true);
  assert.equal(isRateLimited({ errors: [{ code: "form_code_incorrect" }] }), false);
  assert.equal(clerkRetryAfterSeconds({ retryAfter: 42 }), 42);
  assert.equal(clerkRetryAfterSeconds({}), null);
  assert.match(
    friendlyClerkError({ retryAfter: 42, errors: [{ code: "too_many_requests" }] }),
    /after 42 seconds/
  );
  assert.doesNotMatch(
    friendlyClerkError({ errors: [{ code: "too_many_requests" }] }),
    /Wait a minute, then tap Resend/
  );
});

test("link limit: atomic in store, parallel creates cannot exceed", async () => {
  delete process.env.DATABASE_URL;
  const store = getStore();
  const user = "limit-user-" + Math.random();
  const results = await Promise.allSettled(
    Array.from({ length: 20 }, (_, i) =>
      store.createLink({ destination: "https://example.com/" + i, channel: "Other" }, user, 15)
    )
  );
  // Demo seed adds 4 links, so only 11 of 20 may succeed.
  const ok = results.filter((r) => r.status === "fulfilled").length;
  assert.equal(ok, 11);
  assert.equal((await store.listLinks(user)).length, 15);
});

test("SSRF: hostname resolving to private IP rejected (DoH guard)", async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes("cloudflare-dns.com")) {
      return new Response(JSON.stringify({ Answer: [{ type: 1, data: "169.254.169.254" }] }), { headers: { "content-type": "application/dns-json" } });
    }
    throw new Error("destination fetch must not happen");
  };
  try {
    const r = await checkDestination("https://rebind.example.com/");
    assert.equal(r.ok, false);
  } finally { globalThis.fetch = orig; }
});

// Mock fetch for detection tests: DoH answers empty (public), page
// responses come from the supplied map of url -> status/html.
function mockFetch(pages) {
  const orig = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("cloudflare-dns.com")) {
      return new Response(JSON.stringify({ Answer: [] }), { headers: { "content-type": "application/dns-json" } });
    }
    const page = pages[u];
    if (!page) return new Response("not found", { status: 404, headers: { "content-type": "text/html" } });
    return new Response(page.html ?? "<html><head><title>T</title></head></html>", {
      status: page.status ?? 200,
      headers: { "content-type": "text/html" },
    });
  };
  return () => { globalThis.fetch = orig; };
}

test("detect: probe 404s ignored, homepage fallback when no signup page", async () => {
  const restore = mockFetch({ "https://example.com/": {} });
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.ok, true);
    assert.equal(r.destination, "https://example.com/");
    assert.equal(r.detected, false);
    assert.ok(r.warning);
  } finally { restore(); }
});

test("detect: homepage 404 but /signup loads -> signup destination", async () => {
  const restore = mockFetch({ "https://example.com/signup": { html: '<html><head><title>Sign up</title></head><body><form><input type="email"><input type="password"></form></body></html>' } });
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.ok, true);
    assert.equal(r.destination, "https://example.com/signup");
    assert.equal(r.detected, true);
  } finally { restore(); }
});

test("detect: own workers.dev host verified via mirror, lands on /signup", async () => {
  // Self-fetch would 404; only the mirror host answers in this mock.
  const restore = mockFetch({ "https://signupsleuth.vercel.app/signup": {} });
  try {
    const r = await detectSignupDestination("sign.upsleuth.workers.dev");
    assert.equal(r.ok, true);
    assert.equal(r.destination, "https://sign.upsleuth.workers.dev/signup");
    assert.equal(r.detected, true);
  } finally { restore(); }
});

test("detect: dead site still rejected after probes fail", async () => {
  const restore = mockFetch({});
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.ok, false);
    assert.match(r.error, /404/);
  } finally { restore(); }
});

test("detect: SPA fallback shell on /signup is not a signup page", async () => {
  const shell = '<html><head><title>xforge.git</title></head><body><div id="root"></div><script src="/assets/index.js"></script></body></html>';
  const pages = { "https://example.com/": { html: shell } };
  for (const path of ["/signup", "/sign-up", "/register", "/join", "/get-started", "/auth/signup"]) {
    pages["https://example.com" + path] = { html: shell };
  }
  const restore = mockFetch(pages);
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.ok, true);
    assert.equal(r.destination, "https://example.com/");
    assert.equal(r.detected, false);
    assert.match(r.warning, /No separate authorization page found/);
  } finally { restore(); }
});

test("detect: real probed signup form counts, shell-only paths skipped", async () => {
  const shell = '<html><head><title>App</title></head><body><div id="root"></div></body></html>';
  const restore = mockFetch({
    "https://example.com/": { html: shell },
    "https://example.com/signup": { html: shell },
    "https://example.com/register": { html: '<html><head><title>Create account</title></head><body><h1>Sign up</h1><form><input type="email"></form></body></html>' },
  });
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.ok, true);
    assert.equal(r.destination, "https://example.com/register");
    assert.equal(r.detected, true);
  } finally { restore(); }
});

const { oauthAttributionDecision } = await import(
  "../src/lib/oauth-attribution.ts"
);

test("oauth attribution: brand-new Google/Apple account reports", () => {
  const now = 1_800_000_000_000;
  // Created 30s ago (OAuth return), code stored, never reported.
  assert.equal(
    oauthAttributionDecision({
      code: "brave-123456",
      userId: "user_new",
      createdAt: new Date(now - 30_000),
      reportedForUserId: null,
      now,
    }),
    "report"
  );
});

test("oauth attribution: returning sign-in never counts, code cleared", () => {
  const now = 1_800_000_000_000;
  // Account created 30 days ago, clicked link, signed in with Google
  // from the sign-in page: not a signup.
  assert.equal(
    oauthAttributionDecision({
      code: "brave-123456",
      userId: "user_old",
      createdAt: now - 30 * 24 * 60 * 60 * 1000,
      reportedForUserId: null,
      now,
    }),
    "clear"
  );
  // Already reported for this user: never twice.
  assert.equal(
    oauthAttributionDecision({
      code: "brave-123456",
      userId: "user_new",
      createdAt: now - 30_000,
      reportedForUserId: "user_new",
      now,
    }),
    "clear"
  );
  // No code: nothing to do.
  assert.equal(
    oauthAttributionDecision({
      code: null,
      userId: "user_new",
      createdAt: now,
      reportedForUserId: null,
      now,
    }),
    "ignore"
  );
});

// --- General detection: JS shells, bot-blocks, redirects, evidence ---
function mockFetch2(pages) {
  const orig = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("cloudflare-dns.com")) {
      return new Response(JSON.stringify({ Answer: [] }), { headers: { "content-type": "application/dns-json" } });
    }
    const page = pages[u];
    if (!page) return new Response("not found", { status: 404, headers: { "content-type": "text/html" } });
    return new Response(page.html ?? "<html><head><title>T</title></head></html>", {
      status: page.status ?? 200,
      headers: { "content-type": page.contentType ?? "text/html", ...(page.location ? { location: page.location } : {}) },
    });
  };
  return () => { globalThis.fetch = orig; };
}
const shellHome = '<html><head><title>App</title></head><body><div id="root">loading</div><script src="/app.js"></script></body></html>';
const jsShell = (t) => `<html><head><title>${t}</title></head><body><div id="root"></div><script src="/chunk-signup.js"></script></body></html>`;

test("detect: JS-rendered /auth shell (no form) counts", async () => {
  const restore = mockFetch2({ "https://example.com/": { html: shellHome }, "https://example.com/auth": { html: jsShell("App") } });
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.detected, true);
    assert.equal(r.destination, "https://example.com/auth");
  } finally { restore(); }
});

test("detect: bot-blocked strong signup path is probable", async () => {
  const restore = mockFetch2({ "https://example.com/": { html: shellHome }, "https://example.com/signup": { status: 403, html: "<html><title>Just a moment</title></html>" } });
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.detected, true);
    assert.equal(r.destination, "https://example.com/signup");
  } finally { restore(); }
});

test("detect: /signup redirecting to external auth signup counts", async () => {
  const restore = mockFetch2({
    "https://example.com/": { html: shellHome },
    "https://example.com/signup": { status: 302, location: "https://accounts.google.com/lifecycle/steps/signup/start" },
    "https://accounts.google.com/lifecycle/steps/signup/start": { html: jsShell("Create your account") },
  });
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.detected, true);
    assert.equal(r.destination, "https://example.com/signup");
  } finally { restore(); }
});

test("detect: get-started anchor wording wins over probes", async () => {
  const restore = mockFetch2({
    "https://example.com/": { html: '<html><head><title>App</title></head><body><a href="/welcome">Start free trial</a></body></html>' },
    "https://example.com/welcome": { html: jsShell("Welcome") },
  });
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.detected, true);
    assert.equal(r.destination, "https://example.com/welcome");
  } finally { restore(); }
});

test("detect: sitemap hint finds nonstandard signup path", async () => {
  const restore = mockFetch2({
    "https://example.com/": { html: shellHome },
    "https://example.com/sitemap.xml": { html: "<urlset><url><loc>https://example.com/members/register</loc></url></urlset>", contentType: "application/xml" },
    "https://example.com/members/register": { html: jsShell("Join") },
  });
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.detected, true);
    assert.equal(r.destination, "https://example.com/members/register");
  } finally { restore(); }
});

test("detect: soft-404 site, /sign-up shell rejected, canonical /signup redirect home wins", async () => {
  const bundles = '<script src="/a.js"></script><script src="/b.js"></script><script src="/c.js"></script>';
  const softShell = `<html><head></head><body><div id="root"></div>${bundles}</body></html>`;
  const home = `<html><head><title>PinApp</title></head><body>feed<script src="/home.js"></script>${bundles}</body></html>`;
  const restore = mockFetch2({
    "https://example.com/": { html: home },
    "https://example.com/ss-probe-not-found-9f3k7/": { html: softShell },
    "https://example.com/signup": { status: 302, location: "https://example.com/" },
    "https://example.com/sign-up": { html: softShell },
    "https://example.com/register": { html: softShell },
  });
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.detected, true);
    assert.equal(r.destination, "https://example.com/signup");
  } finally { restore(); }
});

test("detect: canonical /signup preferred over /sign-up when both real", async () => {
  const restore = mockFetch2({
    "https://example.com/": { html: shellHome },
    "https://example.com/signup": { html: jsShell("Join") },
    "https://example.com/sign-up": { html: jsShell("Join") },
  });
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.destination, "https://example.com/signup");
  } finally { restore(); }
});

// --- Site-wide snippet + evidence analyzer (28 Dec 2026) ---
const { analyzeHomepageAuth, signupHtmlSignals } = await import("../src/lib/url-check.ts");
import { readFileSync } from "node:fs";

test("analyzer: inline signup form on homepage detected", () => {
  const a = analyzeHomepageAuth('<html><body><form><input type="email" autocomplete="email"><input type="password" autocomplete="new-password"><button>Create account</button></form></body></html>');
  assert.equal(a.inlineSignup, true);
});

test("analyzer: modal trigger button with no href detected", () => {
  const a = analyzeHomepageAuth('<html><body><button onclick="openModal()">Sign up free</button></body></html>');
  assert.equal(a.modalTrigger, true);
  assert.equal(a.inlineSignup, false);
});

test("analyzer: auth provider fingerprints", () => {
  const a = analyzeHomepageAuth('<script src="https://clerk.accounts.dev/npm/@clerk/clerk-js"></script><button>Continue with Google</button>');
  assert.ok(a.providers.includes("Clerk"));
});

test("analyzer: new-password outscores current-password (login)", () => {
  const signup = signupHtmlSignals('<input type="password" autocomplete="new-password">');
  const login = signupHtmlSignals('<input type="password" autocomplete="current-password">');
  assert.ok(signup > login);
});

test("detect: modal-only site falls back to main site with exact message", async () => {
  const restore = mockFetch2({
    "https://example.com/": { html: '<html><head><title>App</title></head><body><button onclick="m()">Sign up free</button></body></html>' },
  });
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.ok, true);
    assert.equal(r.destination, "https://example.com/");
    assert.equal(r.detected, false);
    assert.match(r.warning, /No separate authorization page found/);
    assert.match(r.warning, /redirects to the main site/);
    assert.match(r.warning, /site-wide/);
  } finally { restore(); }
});

test("detect: protected route redirect to auth is evidence", async () => {
  const restore = mockFetch2({
    "https://example.com/": { html: shellHome },
    "https://example.com/dashboard": { status: 302, location: "https://example.com/auth" },
    "https://example.com/auth": { html: jsShell("Auth") },
  });
  try {
    const r = await detectSignupDestination("example.com");
    assert.equal(r.detected, true);
    assert.equal(r.destination, "https://example.com/auth");
  } finally { restore(); }
});

test("snippet: site-wide, classifies, never reads input values", () => {
  const src = readFileSync(new URL("../public/snippet.js", import.meta.url), "utf8");
  assert.match(src, /SITE-WIDE/);
  assert.match(src, /new-password/);
  assert.match(src, /current-password/);
  assert.match(src, /MutationObserver/);
  assert.match(src, /XMLHttpRequest/);
  assert.match(src, /classifyAuth/);
  // No reading typed values anywhere.
  assert.doesNotMatch(src, /\.value\b(?!\s*\|\|)/);
  assert.doesNotMatch(src, /password[^\n]*\.value/);
});

test("snippet connection markers: strong only", async () => {
  const { snippetMarkersIn } = await import("../src/lib/url-check.ts");
  assert.equal(snippetMarkersIn('<script src="https://sign.upsleuth.workers.dev/snippet.js"></script>'), true);
  assert.equal(snippetMarkersIn("window.__signupSleuthLoaded = true"), true);
  assert.equal(snippetMarkersIn("SignupSleuth.reportSignup()"), true);
  assert.equal(snippetMarkersIn("const ss_ref = 1; // signupsleuth"), true);
  assert.equal(snippetMarkersIn("const ss_ref = 1;"), false);
  assert.equal(snippetMarkersIn("<html>hello</html>"), false);
  assert.equal(snippetMarkersIn(undefined), false);
});

// --- Insights: 8 features, deterministic, no AI (29 Dec 2026) ---
const insights = await import("../src/lib/insights.ts");
const { validTag } = await import("../src/lib/types.ts");

const mkLink = (code, extra = {}) => ({
  id: code, code, destination: "https://example.com/signup", name: code,
  channel: "Instagram", clicks: 100, group_id: null, angle: "", format: "",
  created_at: "2026-12-20T00:00:00.000Z", ...extra,
});
const mkSignup = (code, extra = {}) => ({
  id: Math.random().toString(36), link_code: code, source: "link",
  attempt_id: null, lag_ms: null, self_report: null, site_host: null,
  created_at: new Date().toISOString(), ...extra,
});

test("insights: angle/format breakdown ranks by signups with conversion", () => {
  const links = [
    mkLink("a", { angle: "Rant", format: "Reel", clicks: 200 }),
    mkLink("b", { angle: "Tutorial", format: "Reel", clicks: 50 }),
  ];
  const signups = [mkSignup("a"), mkSignup("a"), mkSignup("b"), mkSignup("b"), mkSignup("b")];
  const angles = insights.angleBreakdown(links, signups, []);
  assert.equal(angles[0].tag, "Tutorial");
  assert.equal(angles[0].signups, 3);
  assert.equal(angles[0].conversion, 3 / 50);
  const formats = insights.formatBreakdown(links, signups, []);
  assert.equal(formats[0].tag, "Reel");
  assert.equal(formats[0].signups, 5);
  assert.equal(validTag("Pain point"), "Pain point");
  assert.equal(validTag("<script>"), null);
  assert.equal(validTag("x".repeat(41)), null);
});

test("insights: lag median, buckets, formatting", () => {
  const signups = [60_000, 3_600_000, 86_400_000].map((lag_ms) => mkSignup("a", { lag_ms }));
  const lag = insights.lagSummary(signups);
  assert.equal(lag.samples, 3);
  assert.equal(lag.medianMs, 3_600_000);
  assert.equal(insights.formatLag(3_600_000), "1.0h");
  assert.equal(insights.formatLag(null), "—");
  assert.equal(insights.lagSummary([]).medianMs, null);
});

test("insights: unknown trend share per day", () => {
  const now = new Date();
  const signups = [mkSignup("a"), mkSignup(null), mkSignup(null)];
  const trend = insights.unknownTrend(signups, 30, now);
  const today = trend[trend.length - 1];
  assert.equal(today.known, 1);
  assert.equal(today.unknown, 2);
  assert.ok(Math.abs(today.unknownShare - 2 / 3) < 1e-9);
});

test("insights: activation ranking beats raw signups", () => {
  const links = [mkLink("a"), mkLink("b")];
  const signups = [mkSignup("a"), mkSignup("a"), mkSignup("a"), mkSignup("b")];
  const events = [
    { id: "1", link_code: "b", event_name: "activated", created_at: new Date().toISOString() },
  ];
  const ranking = insights.activationRanking(links, signups, events);
  assert.equal(ranking[0].code, "b");
  assert.equal(ranking[0].activationRate, 1);
});

test("insights: mismatch normalizes aliases, counts pairs", () => {
  const links = [mkLink("a", { channel: "Instagram" })];
  const signups = [
    mkSignup("a", { self_report: "IG" }),
    mkSignup("a", { self_report: "Google" }),
    mkSignup("a", {}),
  ];
  const m = insights.mismatchSummary(links, signups);
  assert.equal(m.reported, 2);
  assert.equal(m.matched, 1);
  assert.equal(m.mismatched, 1);
  assert.deepEqual(m.pairs, [{ said: "Other", actual: "Instagram", count: 1 }]);
});

test("insights: bio pick latest and daily rotate", () => {
  const links = [
    mkLink("old", { created_at: "2026-12-01T00:00:00.000Z" }),
    mkLink("new", { created_at: "2026-12-28T00:00:00.000Z" }),
  ];
  assert.equal(insights.pickBioLink(links, "latest").code, "new");
  const day = new Date(86_400_000 * 10);
  assert.ok(["old", "new"].includes(insights.pickBioLink(links, "rotate", day).code));
  assert.equal(insights.pickBioLink([], "latest"), null);
});

test("insights: weekly report counts, dead posts, markdown", () => {
  const links = [mkLink("a", { clicks: 50 }), mkLink("dead", { clicks: 90 })];
  const signups = [mkSignup("a"), mkSignup(null)];
  const report = insights.weeklyReport(links, signups, []);
  assert.equal(report.signups, 2);
  assert.equal(report.unknown, 1);
  assert.equal(report.unknownShare, 0.5);
  assert.equal(report.deadPosts[0].name, "dead");
  assert.match(report.markdown, /weekly report/);
});

test("insights: health classify, bot-block is unknown not down", () => {
  assert.equal(insights.classifyHealth(200), "up");
  assert.equal(insights.classifyHealth(302), "up");
  assert.equal(insights.classifyHealth(500), "down");
  assert.equal(insights.classifyHealth(null), "down");
  assert.equal(insights.classifyHealth(403), "unknown");
  assert.equal(insights.classifyHealth(429), "unknown");
});

test("insights: competitor changes diff", () => {
  const prev = { status: "up", httpStatus: 200, title: "Old", signupUrl: null, checkedAt: "" };
  const next = { status: "up", httpStatus: 200, title: "New", signupUrl: "https://x.com/signup", checkedAt: "" };
  const changes = insights.competitorChanges(prev, next);
  assert.ok(changes.some((c) => /title changed/.test(c)));
  assert.ok(changes.some((c) => /Signup page appeared/.test(c)));
  assert.deepEqual(insights.competitorChanges(next, next), ["No change since last check."]);
});

test("store insights: tags, lag, link-only signups, activation, bio, health", async () => {
  delete process.env.DATABASE_URL;
  const store = getStore();
  const user = "insights-user-" + Math.random();
  const link = await store.createLink(
    { destination: "https://solely-owned.example.com/signup", name: "Rant 1", channel: "Instagram", angle: "Rant", format: "Reel" },
    user
  );
  assert.equal(link.angle, "Rant");
  assert.equal(link.format, "Reel");
  await store.recordSignup(link.code, "link", crypto.randomUUID(), {
    lagMs: 120_000, selfReport: "Google", siteHost: "solely-owned.example.com",
  });
  // Only link-tracked signups: no code / non-link source rejected.
  await assert.rejects(() => store.recordSignup(null, "link", crypto.randomUUID(), {}));
  await assert.rejects(() => store.recordSignup(link.code, "field", crypto.randomUUID(), {}));
  const signups = await store.listSignups(user);
  assert.ok(signups.some((s) => s.lag_ms === 120_000 && s.self_report === "Google"));
  assert.ok(signups.every((s) => s.link_code !== null && s.source === "link"));
  const attempt = crypto.randomUUID();
  await store.recordActivation(link.code, "activated", attempt);
  await store.recordActivation(link.code, "activated", attempt);
  assert.equal((await store.listActivations(user)).length, 1, "activation deduped");
  const bio = await store.createBioLink(user, "testbio-" + Math.floor(Math.random() * 1e6), "latest", null);
  assert.equal((await store.getBioLinkBySlug(bio.slug)).userId, user);
  const health = await store.saveLinkHealth(link.code, "down", 500);
  assert.equal(health.consecutive_failures, 1);
  const health2 = await store.saveLinkHealth(link.code, "down", 500);
  assert.equal(health2.consecutive_failures, 2);
  const competitor = await store.createCompetitor(user, "Rival", "https://rival.example.com");
  await store.saveCompetitorSnapshot(competitor.id, {
    status: "up", http_status: 200, title: "Rival", signup_url: null,
  });
  assert.equal((await store.listCompetitorSnapshots(user)).length, 1);
});

test("snippet: lag, link-only, login never arms, activation, self-report, no input values", () => {
  const src = readFileSync(new URL("../public/snippet.js", import.meta.url), "utf8");
  assert.match(src, /ss_ref_at/);
  assert.doesNotMatch(src, /reportUnknown|ss_unknown_reported/);
  assert.match(src, /if \(!code \|\| reported\) return null;/, "no link code, never arm");
  assert.match(src, /LOGIN_PATH\.test\(path\)\) return "login"/, "login page hard-classified login");
  assert.match(src, /sign\[-_\]\?ins\?/, "sign-in endpoints excluded");
  assert.match(src, /reportActivation/);
  assert.match(src, /selfReport/);
  assert.match(src, /siteHost/);
  assert.doesNotMatch(src, /\.value\b(?!\s*\|\|)/);
});

const { createHintQueue, hintSeenKey } = await import(
  "../src/lib/first-time-hint.ts"
);
const {
  generatedUsername,
  shouldShowOAuthOnboarding,
  passwordSlideReady,
} = await import("../src/lib/oauth-onboarding.ts");

test("first-time hint: one at a time, FIFO queue, seen key", () => {
  const q = createHintQueue();
  assert.equal(q.active(), null);
  assert.equal(q.enqueue("a"), true);
  assert.equal(q.enqueue("b"), true);
  assert.equal(q.enqueue("a"), false, "no duplicate queue entries");
  assert.equal(q.active(), "a", "only front hint shows");
  assert.equal(q.remove("a"), "b", "next hint takes over");
  assert.equal(q.active(), "b");
  assert.equal(q.remove("b"), null);
  assert.equal(hintSeenKey("first-short-link"), "app_hint_seen:first-short-link");
});

test("oauth onboarding: generated username valid, decision gates", () => {
  for (const src of ["pc.purneshwar@gmail.com", "ab@x.com", "", null]) {
    assert.match(generatedUsername(src, 123456), /^[A-Za-z0-9]{3,20}$/);
  }
  const base = {
    hasExternalAccount: true,
    passwordEnabled: false,
    createdAtMs: 1_000_000,
    nowMs: 1_060_000,
    pendingFlag: false,
    doneFlag: false,
  };
  assert.equal(shouldShowOAuthOnboarding(base), true, "brand-new Google");
  assert.equal(
    shouldShowOAuthOnboarding({ ...base, nowMs: base.createdAtMs + 16 * 60_000 }),
    false,
    "returning user, no flag"
  );
  assert.equal(
    shouldShowOAuthOnboarding({ ...base, nowMs: base.createdAtMs + 16 * 60_000, pendingFlag: true }),
    true,
    "pending flag from OAuth finish"
  );
  assert.equal(shouldShowOAuthOnboarding({ ...base, doneFlag: true }), false);
  assert.equal(shouldShowOAuthOnboarding({ ...base, passwordEnabled: true }), false);
  assert.equal(shouldShowOAuthOnboarding({ ...base, hasExternalAccount: false }), false);
});

test("oauth onboarding: password continue needs all three perfect", () => {
  assert.equal(passwordSlideReady({ rulesValid: true, confirmMatches: true, notRobot: true }), true);
  assert.equal(passwordSlideReady({ rulesValid: false, confirmMatches: true, notRobot: true }), false);
  assert.equal(passwordSlideReady({ rulesValid: true, confirmMatches: false, notRobot: true }), false);
  assert.equal(passwordSlideReady({ rulesValid: true, confirmMatches: true, notRobot: false }), false);
});

test("link deletion disabled and first-link hint gates", () => {
  const linksApi = readFileSync(new URL("../src/app/api/links/route.ts", import.meta.url), "utf8");
  assert.match(linksApi, /Short links cannot be deleted/);
  assert.match(linksApi, /status: 405/);
  for (const rel of ["../src/components/dashboard/LinksTable.tsx", "../src/app/(app)/groups/page.tsx"]) {
    const src = readFileSync(new URL(rel, import.meta.url), "utf8");
    assert.doesNotMatch(src, /Confirm delete(?! group)/, rel);
    assert.doesNotMatch(src, /method: "DELETE"[\s\S]{0,120}code: link\.code/, rel);
  }
  const create = readFileSync(new URL("../src/components/dashboard/CreateLinkCard.tsx", import.meta.url), "utf8");
  assert.match(create, /created !== null && createdWasFirst/);
  assert.match(create, /linksUsed === 0/);
  const hint = readFileSync(new URL("../src/components/FirstTimeHint.tsx", import.meta.url), "utf8");
  assert.match(hint, /createPortal/);
  assert.match(hint, /document\.body/);
  const signupsApi = readFileSync(new URL("../src/app/api/signups/route.ts", import.meta.url), "utf8");
  assert.match(signupsApi, /A short link code is required/);
});

test("double-count regression: different attemptIds, same dedupeKey = one signup", async () => {
  delete process.env.DATABASE_URL;
  const store = getStore();
  const user = "dedupe-user-" + Math.random();
  const link = await store.createLink({ destination: "https://example.com/signup", name: "D", channel: "Other" }, user);
  const key = "hash-" + Math.random();
  await store.recordSignup(link.code, "link", crypto.randomUUID(), { dedupeKey: key });
  await store.recordSignup(link.code, "link", crypto.randomUUID(), { dedupeKey: key });
  await store.recordSignup(link.code, "link", null, { dedupeKey: key });
  assert.equal((await store.listSignups(user)).filter((x) => x.link_code === link.code).length, 1);
  const src = readFileSync(new URL("../public/snippet.js", import.meta.url), "utf8");
  assert.match(src, /attemptId: sharedAttemptId\(\)/, "armed pending shares ss_attempt_id");
  assert.doesNotMatch(src, /pending = \{ code: code, attemptId: uuid\(\)/);
});
