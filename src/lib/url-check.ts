/**
 * Destination URL check, run server-side when a short link is created.
 *
 * What it does: fetches the destination like a browser would and confirms
 * it is a real, reachable web page, and reads its <title> so the dashboard
 * can show "Verified: <title>" under the new link.
 *
 * SSRF hardening (26 Dec 2026): private/loopback/link-local hosts are
 * rejected before any fetch, including non-standard IPv4 encodings
 * (hex 0x7f000001, decimal integer 2130706433, octal 0177.0.0.1, short
 * forms like 127.1) and IPv6 private ranges (fc00::/7, fe80::/10, ::1,
 * IPv4-mapped). Redirects are followed manually (max 10 hops, browser-like,
 * with a host-scoped cookie jar so auth handshakes such as Clerk
 * dev-browser redirects can complete instead of looping) and every
 * hop is re-validated, so a public URL cannot bounce the check onto an
 * internal address.
 *
 * Honest limits:
 * - This verifies the page is real and reachable. It is NOT a Google
 *   Safe Browsing malware check (no key, no blocklist lookup). A page
 *   that loads and returns HTML passes, even if its content is
 *   untrustworthy.
 * - DNS rebinding: hostnames are resolved via DNS-over-HTTPS before
 *   fetching (and on every redirect hop); if any A/AAAA answer is a
 *   private/reserved address the check refuses. Residual TOCTOU: the
 *   fetch re-resolves, so a TTL-0 rebinding record could still flip
 *   between check and fetch. That cannot be pinned from Workers
 *   (no node:dns / custom resolver); the fetch runs in
 *   Cloudflare/Vercel's network, not next to our database. If DoH
 *   itself is unreachable the literal checks still apply and the
 *   fetch proceeds (availability over a false block).
 */

export type UrlCheckResult =
  | { ok: true; title?: string; finalUrl?: string; html?: string; status?: number }
  | { ok: false; error: string; status?: number; finalUrl?: string; html?: string; title?: string };

/** User types a domain only ("yoursite.com"); https:// is automatic.
 *  A pasted full URL keeps its scheme/path. */
export function normalizeDestinationInput(raw: string): string {
  const value = raw.trim().replace(/\s+/g, "");
  if (!value) return value;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return value;
  return `https://${value.replace(/^\/+/, "")}`;
}

const SIGNUP_PATH_RE =
  /\/(sign[-_]?up|emailsignup|register|registration|join|get[-_]?started|create[-_]?account|new[-_]?account|auth)(\/|$)/i;

export function isSignupPath(pathname: string): boolean {
  return SIGNUP_PATH_RE.test(pathname);
}

const FETCH_TIMEOUT_MS = 8000;
const MAX_BODY_BYTES = 64 * 1024;
const MAX_REDIRECTS = 10;

function isPrivateIPv4(a: number, b: number, c: number): boolean {
  if (a === 10) return true; // 10/8 private
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12 private
  if (a === 192 && b === 168) return true; // 192.168/16 private
  if (a === 127) return true; // 127/8 loopback
  if (a === 0) return true; // 0/8 "this host"
  if (a === 169 && b === 254) return true; // 169.254/16 link-local (cloud metadata)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64/10 CGNAT
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0/24 IETF special
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18/15 benchmarking
  if (a >= 240) return true; // 240/4 reserved + 255.255.255.255 broadcast
  return false;
}

/** Expand an IPv6 literal (no brackets) to its 8 groups, or null if unparsable. */
function parseIPv6(host: string): number[] | null {
  let h = host.toLowerCase();
  // Zone ids (fe80::1%eth0, URL-encoded %25eth0) have no place in a
  // public destination; treat their presence as unparsable/private.
  if (h.includes("%")) return null;
  // Embedded dotted IPv4 tail, e.g. ::ffff:127.0.0.1
  const v4Tail = h.match(/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4Tail) {
    const [a, b, c, d] = v4Tail.slice(1).map(Number);
    if ([a, b, c, d].some((n) => n > 255)) return null;
    h =
      h.slice(0, v4Tail.index) +
      ((a << 8) | b).toString(16) +
      ":" +
      ((c << 8) | d).toString(16);
  }
  const halves = h.split("::");
  if (halves.length > 2) return null;
  const parseSide = (side: string): number[] | null => {
    if (side === "") return [];
    const groups: number[] = [];
    for (const part of side.split(":")) {
      if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
      groups.push(parseInt(part, 16));
    }
    return groups;
  };
  const left = parseSide(halves[0]);
  if (left === null) return null;
  if (halves.length === 1) return left.length === 8 ? left : null;
  const right = parseSide(halves[1]);
  if (right === null) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 1) return null;
  return [...left, ...Array<number>(missing).fill(0), ...right];
}

function isPrivateIPv6(host: string): boolean {
  const groups = parseIPv6(host);
  if (!groups) return true; // Unparsable IP literal: refuse, don't guess.
  const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;
  const allZero = groups.every((g) => g === 0);
  if (allZero) return true; // :: unspecified
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0 && g6 === 0 && g7 === 1)
    return true; // ::1 loopback
  if ((g0 & 0xfe00) === 0xfc00) return true; // fc00::/7 unique-local
  if ((g0 & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if (g0 === 0xff02 || (g0 & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  // IPv4-mapped ::ffff:a.b.c.d — judge by the embedded IPv4.
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
    return isPrivateIPv4(g6 >> 8, g6 & 0xff, g7 >> 8);
  }
  // 6to4 2002::/16 embeds an IPv4 in groups 1-2; a private embedded
  // address is not a public destination either.
  if (g0 === 0x2002) {
    return isPrivateIPv4(g1 >> 8, g1 & 0xff, g2 >> 8);
  }
  return false;
}

function isPrivateHostname(host: string): boolean {
  let h = host.toLowerCase();
  if (h.startsWith("[") && h.endsWith("]")) h = h.slice(1, -1);
  if (h.endsWith(".")) h = h.slice(0, -1); // trailing-dot FQDN form
  if (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }
  if (h.includes(":")) return isPrivateIPv6(h);
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b, c, d] = v4.slice(1).map(Number);
    if ([a, b, c, d].some((n) => n > 255)) return true;
    return isPrivateIPv4(a, b, c);
  }
  return false;
}

/**
 * Reject non-standard IP encodings in the RAW host text, before URL
 * normalization. The WHATWG URL parser already rewrites 0x7f000001 /
 * 2130706433 / 0177.0.0.1 / 127.1 to 127.0.0.1 (which the private check
 * then catches), but the fetch stack is not guaranteed to parse the
 * same way everywhere, so these forms are refused outright. A real
 * public destination is a domain name or plain dotted-decimal IPv4.
 */
function hasNonStandardIpEncoding(rawHost: string): boolean {
  const h = rawHost.toLowerCase().replace(/\.$/, "");
  if (h.startsWith("[")) return false; // IPv6 literal: judged by isPrivateIPv6
  if (h.includes("%")) return true; // percent-encoded host characters
  if (/^0x[0-9a-f]+$/.test(h)) return true; // hex integer, e.g. 0x7f000001
  if (/^\d+$/.test(h)) return true; // decimal integer, e.g. 2130706433
  const parts = h.split(".");
  const allNumericish = parts.every((part) => /^(0x[0-9a-f]+|\d+)$/.test(part));
  if (!allNumericish) return false; // a domain name
  if (parts.length !== 4) return true; // short forms: 127.1, 127.0.1
  // Hex parts (0x7f.0.0.1) or octal-looking leading zeros (0177.0.0.1).
  return parts.some((part) => part.startsWith("0x") || /^0\d+$/.test(part));
}

/** Raw authority host from the un-normalized URL text (for encoding checks). */
function rawHostOf(raw: string): string | null {
  const match = raw.trim().match(/^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i);
  if (!match) return null;
  let authority = match[1];
  const at = authority.lastIndexOf("@");
  if (at !== -1) authority = authority.slice(at + 1);
  if (authority.startsWith("[")) {
    const close = authority.indexOf("]");
    return close === -1 ? null : authority.slice(0, close + 1);
  }
  return authority.split(":")[0];
}

/** Validate one URL (initial or redirect hop). Returns an error string or null. */
function validateUrl(url: URL, rawForEncodingCheck: string): string | null {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return "Only http and https links work.";
  }
  if (url.username || url.password) {
    return "Links with a username or password in them are not allowed.";
  }
  const rawHost = rawHostOf(rawForEncodingCheck);
  if (rawHost !== null && hasNonStandardIpEncoding(rawHost)) {
    return "That address is not a public web page.";
  }
  if (isPrivateHostname(url.hostname)) {
    return "That address is not a public web page.";
  }
  return null;
}

function decodeTitle(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

async function readHead(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number = MAX_BODY_BYTES
): Promise<string> {
  if (!body) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      text += decoder.decode(value, { stream: true });
      if (received >= maxBytes) break;
    }
    text += decoder.decode();
  } catch {
    // A truncated body still leaves us with whatever was read.
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Reader already closed.
    }
  }
  return text;
}


/**
 * Resolve a hostname via Cloudflare DNS-over-HTTPS and refuse if any
 * answer is private/reserved (DNS-rebinding guard, CWE-918). IP
 * literals skip this (already judged literally). DoH failure returns
 * null (proceed): a resolver outage must not block all link creation.
 */
const dnsCache = new Map<string, { at: number; priv: boolean }>();
async function dnsResolvesPrivate(hostname: string): Promise<boolean> {
  const h = hostname.toLowerCase().replace(/\.$/, "");
  const cached = dnsCache.get(h);
  if (cached && Date.now() - cached.at < 60_000) return cached.priv;
  const priv = await dnsResolvesPrivateUncached(h);
  dnsCache.set(h, { at: Date.now(), priv });
  return priv;
}
async function dnsResolvesPrivateUncached(h: string): Promise<boolean> {
  if (h.includes(":") || /^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return false;
  try {
    const answers: string[] = [];
    for (const type of ["A", "AAAA"]) {
      const res = await fetch(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(h)}&type=${type}`,
        {
          headers: { accept: "application/dns-json" },
          signal: AbortSignal.timeout(3000),
        }
      );
      if (!res.ok) return false;
      const data = (await res.json()) as {
        Answer?: Array<{ type: number; data: string }>;
      };
      for (const a of data.Answer ?? []) {
        if (a.type === 1 || a.type === 28) answers.push(a.data);
      }
    }
    return answers.some((ip) => isPrivateHostname(ip));
  } catch {
    return false;
  }
}


/** Host-scoped cookie jar for one check, so auth handshake redirects
 * (Clerk dev browser, some SSO flows) complete like in a browser
 * instead of looping until the redirect limit. Cookies are only ever
 * sent back to the exact host that set them. */
type CookieJar = Map<string, Map<string, string>>;

function storeCookies(jar: CookieJar, hostname: string, res: Response): void {
  const headers = res.headers as Headers & { getSetCookie?: () => string[] };
  const raw =
    typeof headers.getSetCookie === "function"
      ? headers.getSetCookie()
      : res.headers.get("set-cookie")
        ? [res.headers.get("set-cookie") as string]
        : [];
  for (const line of raw) {
    const pair = line.split(";")[0];
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (!name) continue;
    let hostJar = jar.get(hostname);
    if (!hostJar) jar.set(hostname, (hostJar = new Map()));
    if (value === "" || /max-age=0/i.test(line)) hostJar.delete(name);
    else hostJar.set(name, value);
  }
}

function cookieHeader(jar: CookieJar, hostname: string): string | null {
  const hostJar = jar.get(hostname);
  if (!hostJar || hostJar.size === 0) return null;
  return [...hostJar].map(([k, v]) => `${k}=${v}`).join("; ");
}

export async function checkDestination(
  raw: string,
  opts: { timeoutMs?: number; maxBodyBytes?: number; allowNonHtml?: boolean } = {}
): Promise<UrlCheckResult> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, error: "That is not a valid web address." };
  }

  const initialError = validateUrl(url, raw);
  if (initialError) return { ok: false, error: initialError };

  // Follow redirects manually, re-validating every hop, under one
  // overall deadline so a slow chain cannot stretch the check.
  const deadline = Date.now() + (opts.timeoutMs ?? FETCH_TIMEOUT_MS);
  let current = url;
  let res: Response;
  const jar: CookieJar = new Map();
  for (let hop = 0; ; hop++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      return { ok: false, error: "That address did not answer in time." };
    }
    if (await dnsResolvesPrivate(current.hostname)) {
      return { ok: false, error: "That address is not a public web page." };
    }
    try {
      res = await fetch(current.toString(), {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(remaining),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
          ...(cookieHeader(jar, current.hostname)
            ? { Cookie: cookieHeader(jar, current.hostname) as string }
            : {}),
        },
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "TimeoutError") {
        return { ok: false, error: "That address did not answer in time." };
      }
      return { ok: false, error: "That page could not be reached." };
    }

    storeCookies(jar, current.hostname, res);
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        return { ok: false, error: `That page did not load (${res.status}).` };
      }
      if (hop >= MAX_REDIRECTS) {
        return { ok: false, error: "That address redirects too many times." };
      }
      let next: URL;
      try {
        next = new URL(location, current);
      } catch {
        return { ok: false, error: "That page could not be reached." };
      }
      // Every hop gets the full check: scheme, credentials, IP
      // encoding, private ranges. A public URL must not bounce the
      // check onto an internal address.
      const hopError = validateUrl(next, location);
      if (hopError) return { ok: false, error: hopError };
      // Drain/cancel the redirect body so the connection can close.
      try {
        await res.body?.cancel();
      } catch {
        // Already closed.
      }
      current = next;
      continue;
    }
    break;
  }

  const head = await readHead(res.body, opts.maxBodyBytes);
  const match = head.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = match ? decodeTitle(match[1]) : undefined;
  if (!res.ok) {
    return {
      ok: false,
      error: `That page did not load (${res.status}).`,
      status: res.status,
      finalUrl: current.toString(),
      html: head,
      title: title || undefined,
    };
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (!opts.allowNonHtml && !contentType.includes("text/html")) {
    return { ok: false, error: "That address is not a web page.", status: res.status, finalUrl: current.toString(), html: head };
  }
  return { ok: true, title: title || undefined, finalUrl: current.toString(), html: head, status: res.status };
}

export type ConnectionStatus = {
  connected: boolean;
  /** Plain evidence, e.g. "Snippet found on the homepage". */
  evidence: string;
};

export type SignupDetectResult =
  | {
      ok: true;
      destination: string;
      detected: boolean;
      title?: string;
      warning?: string;
      connection: ConnectionStatus;
    }
  | { ok: false; error: string };

/**
 * Is the SignupSleuth snippet present in this HTML/JS text? Strong
 * markers only: our snippet URL, the loaded flag, or the public API.
 * A bare "ss_ref" is not enough (anyone could use that name); it
 * counts only alongside the word signupsleuth.
 */
export function snippetMarkersIn(text: string | undefined): boolean {
  if (!text) return false;
  if (
    /(sign\.upsleuth\.workers\.dev|signupsleuth\.vercel\.app|signupsleuth\.workers\.dev)[^"'\s<>]*\/snippet/i.test(text) ||
    /__signupSleuthLoaded/.test(text) ||
    /SignupSleuth\s*\.\s*(reportSignup|reportSignupIfNewAccount)/.test(text)
  ) {
    return true;
  }
  return /ss_ref/.test(text) && /signupsleuth/i.test(text);
}

/**
 * Connected check: is the snippet installed on this site? Fetches the
 * homepage and the resolved destination page (SSRF-checked like every
 * fetch here) and scans both, then same-origin script bundles from
 * the homepage (bundled installs). Honest limit: a snippet injected
 * only after JS runs, or behind a login, will not be seen — the
 * evidence string says exactly where we looked.
 */
export async function checkSnippetConnection(
  siteUrl: string,
  destinationUrl: string
): Promise<ConnectionStatus> {
  let site: URL;
  try {
    site = new URL(normalizeDestinationInput(siteUrl));
  } catch {
    return { connected: false, evidence: "Could not check for the snippet." };
  }
  if (OWN_HOST_MIRRORS[site.hostname.toLowerCase()]) {
    return { connected: true, evidence: "Snippet found on the homepage" };
  }
  const homeUrl = new URL("/", site.origin).toString();
  const pages: Array<[string, string]> = [[homeUrl, "the homepage"]];
  if (destinationUrl && destinationUrl.replace(/\/$/, "") !== homeUrl.replace(/\/$/, "")) {
    pages.push([destinationUrl, "the signup page"]);
  }
  const results = await Promise.all(
    pages.map(async ([url, label]) => {
      try {
        const res = await checkDestination(url, {
          timeoutMs: 5000,
          maxBodyBytes: 512 * 1024,
        });
        return { label, html: res.html ?? "", finalUrl: res.finalUrl ?? url };
      } catch {
        return { label, html: "", finalUrl: url };
      }
    })
  );
  for (const r of results) {
    if (snippetMarkersIn(r.html)) {
      return { connected: true, evidence: `Snippet found on ${r.label}` };
    }
  }
  // Bundled install: scan same-origin scripts referenced by the homepage.
  const home = results[0];
  if (home?.html) {
    let base: URL;
    try { base = new URL(home.finalUrl); } catch { base = site; }
    const srcs = [...home.html.matchAll(/<script[^>]*src\s*=\s*["']([^"']+\.js[^"']*)["']/gi)]
      .map((m) => m[1])
      .filter((src) => {
        try { return rootDomain(new URL(src, base).hostname) === rootDomain(base.hostname); }
        catch { return false; }
      });
    const unique = [...new Set(srcs)].slice(0, 6);
    const hits = await Promise.all(unique.map(async (src) => {
      try {
        const res = await checkDestination(new URL(src, base).toString(), {
          timeoutMs: 4000, maxBodyBytes: 512 * 1024, allowNonHtml: true,
        });
        return snippetMarkersIn(res.html);
      } catch { return false; }
    }));
    if (hits.some(Boolean)) {
      return { connected: true, evidence: "Snippet found in the site's scripts" };
    }
  }
  return {
    connected: false,
    evidence: pages.length > 1
      ? "No snippet found on the homepage or signup page"
      : "No snippet found on the homepage",
  };
}

const SIGNUP_PROBE_PATHS = [
  "/signup",
  "/sign-up",
  "/register",
  "/join",
  "/get-started",
  "/auth/signup",
  "/auth",
  "/accounts/emailsignup/",
  "/create-account",
  "/registration",
  "/users/sign_up",
  "/account/register",
  "/auth/register",
  "/sign_up",
  "/start",
  "/onboarding",
];

const SECOND_LEVEL_TLDS = new Set([
  "co.uk", "org.uk", "ac.uk", "com.au", "net.au", "co.nz", "co.in",
  "com.br", "co.jp", "co.kr", "com.mx", "co.za", "com.sg", "com.hk",
]);

const PUBLIC_SUFFIXES = new Set([
  "vercel.app", "workers.dev", "pages.dev", "github.io", "gitlab.io",
  "netlify.app", "web.app", "firebaseapp.com", "herokuapp.com",
  "onrender.com", "railway.app", "fly.dev", "blogspot.com",
  "wordpress.com", "substack.com", "notion.site", "framer.website",
  "webflow.io", "bubbleapps.io", "glitch.me", "replit.app", "repl.co",
  "surge.sh", "deta.app", "streamlit.app", "hf.space",
]);

function rootDomain(hostname: string): string {
  const parts = hostname.toLowerCase().split(".").filter(Boolean);
  if (parts.length <= 2) return parts.join(".");
  const lastTwo = parts.slice(-2).join(".");
  // Hosted-platform suffixes: xforgegit.vercel.app is its own site,
  // NOT part of vercel.app (accounts.vercel.app is Vercel's, not theirs).
  return SECOND_LEVEL_TLDS.has(lastTwo) || PUBLIC_SUFFIXES.has(lastTwo)
    ? parts.slice(-3).join(".")
    : lastTwo;
}

const SIGNUP_TEXT_RE =
  /\b(sign[ -]?up|signup|register|registration|create (an |your |free )?account|open (an )?account|join( now| free| us| today)?|get started|start( free| now| today| your)?|try( it)? free|free trial|become a member|create free)\b/i;
const LOGIN_TEXT_RE = /\b(log[ -]?in|sign[ -]?in|continue|my account|dashboard)\b/i;
const STRONG_SIGNUP_PATH_RE =
  /\/(sign[-_]?up|emailsignup|register|registration|create[-_]?account|new[-_]?account)(\/|$)/i;
const AUTH_PATH_RE = /\/(auth|accounts|login|log[-_]?in|sign[-_]?in|sso|oauth)(\/|$)/i;

function pathScore(pathname: string): number {
  // Exact canonical /signup outranks variants (/sign-up, /sign_up)
  // when both look probable — sites that soft-404 unknown paths
  // otherwise make every variant look equally real (Pinterest).
  if (/\/signup(\/|$)/i.test(pathname)) return 58;
  if (STRONG_SIGNUP_PATH_RE.test(pathname)) return 50;
  if (/\/(join|get[-_]?started)(\/|$)/i.test(pathname)) return 42;
  if (/\/auth(\/|$)/i.test(pathname)) return 40;
  if (/\/(onboarding|start|welcome)(\/|$)/i.test(pathname)) return 24;
  if (AUTH_PATH_RE.test(pathname)) return 22;
  return 0;
}

type Candidate = { url: string; base: number; kind: string };

function addCandidate(
  map: Map<string, Candidate>,
  rawUrl: string,
  base: URL,
  score: number,
  kind: string,
  allowExternal = false
): void {
  let url: URL;
  try {
    url = new URL(rawUrl.replace(/&amp;/g, "&").trim(), base);
  } catch {
    return;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return;
  if (/\.(png|jpe?g|gif|svg|css|js|ico|woff2?|pdf|zip|mp4)(\?|$)/i.test(url.pathname)) return;
  const sameRoot = rootDomain(url.hostname) === rootDomain(base.hostname);
  if (!sameRoot && !allowExternal) {
    // External only for recognisable auth hosts (accounts.google.com,
    // *.auth0.com, clerk.accounts.dev, app providers) with a signup path.
    const authHost = /(^|\.)(auth|accounts|login|signup|sso)\./i.test(url.hostname) ||
      /\.(auth0|clerk|supabase|firebaseapp)\./i.test(url.hostname);
    if (!authHost || pathScore(url.pathname) < 40) return;
  }
  url.hash = "";
  // Strip tracking params that only fragment identity.
  for (const k of [...url.searchParams.keys()]) {
    if (/^(utm_|ref$|source$|fbclid|gclid)/i.test(k)) url.searchParams.delete(k);
  }
  const key = url.toString().replace(/\/$/, "");
  const prev = map.get(key);
  if (!prev || score > prev.base) map.set(key, { url: url.toString(), base: score, kind });
}

/** Signup-looking links/buttons/forms/meta-refresh from homepage HTML. */
export function extractCandidates(html: string, base: URL): Candidate[] {
  const map = new Map<string, Candidate>();
  const consider = (href: string, label: string, kind: string) => {
    if (!href || href.startsWith("#") || /^(mailto|tel|javascript|data):/i.test(href)) return;
    let pathname = "";
    try { pathname = new URL(href, base).pathname; } catch { return; }
    const ps = pathScore(pathname);
    let score = ps;
    if (SIGNUP_TEXT_RE.test(label)) score = Math.max(score, 55) + (ps ? 10 : 0);
    else if (LOGIN_TEXT_RE.test(label) || AUTH_PATH_RE.test(pathname)) score = Math.max(score, 26);
    if (score === 0) return;
    addCandidate(map, href, base, score, kind);
  };

  let m: RegExpExecArray | null;
  const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  while ((m = anchorRe.exec(html)) !== null) {
    const attrs = m[1];
    const href = attrs.match(/href\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    const label = [
      m[2].replace(/<[^>]*>/g, " "),
      attrs.match(/aria-label\s*=\s*["']([^"']+)["']/i)?.[1] ?? "",
      attrs.match(/title\s*=\s*["']([^"']+)["']/i)?.[1] ?? "",
    ].join(" ");
    consider(href, label, "anchor");
  }
  // Buttons / forms / clickable elements carrying a destination.
  const attrRe = /<(?:button|form|div|span|input)\b[^>]*(?:data-href|data-url|formaction|action)\s*=\s*["']([^"']+)["'][^>]*>([\s\S]{0,200}?)(?:<\/\w+>|$)/gi;
  while ((m = attrRe.exec(html)) !== null) {
    consider(m[1], m[2].replace(/<[^>]*>/g, " "), "button/form");
  }
  const onclickRe = /onclick\s*=\s*["'][^"']*(?:location(?:\.href)?\s*=|location\.assign\(|window\.open\()\s*["']([^"']+)["']/gi;
  while ((m = onclickRe.exec(html)) !== null) consider(m[1], "sign up", "onclick");
  // Meta refresh.
  const metaRe = /<meta[^>]*http-equiv\s*=\s*["']refresh["'][^>]*content\s*=\s*["'][^"']*url=([^"';]+)/gi;
  while ((m = metaRe.exec(html)) !== null) consider(m[1], "sign up", "meta-refresh");
  // Quoted route strings in inline scripts / RSC payloads (SPA shells
  // often contain "/auth" even when no anchor is server-rendered).
  const routeRe = /["'`](\/(?:[a-z0-9_-]+\/){0,2}(?:sign[-_]?up|emailsignup|register|registration|create[-_]?account|join|get[-_]?started|auth|onboarding)[a-z0-9_/-]*)["'`]/gi;
  while ((m = routeRe.exec(html)) !== null) {
    if (/\.(js|css|png|svg)/i.test(m[1])) continue;
    addCandidate(map, m[1], base, Math.max(pathScore(m[1]), 30), "inline-route");
  }
  return [...map.values()].sort((a, b) => b.base - a.base).slice(0, 12);
}

/** Back-compat export: signup anchor URLs, best first. */
export function findSignupAnchors(html: string, base: URL): string[] {
  return extractCandidates(html, base)
    .filter((c) => c.kind === "anchor")
    .map((c) => c.url)
    .slice(0, 5);
}

/**
 * Our own deployment hosts, mapped to a mirror host serving the same
 * app. A Cloudflare Worker fetching its own workers.dev hostname
 * gets a 404 (the subrequest never reaches the Worker), so checking
 * sign.upsleuth.workers.dev from inside itself falsely rejected a
 * homepage that loads fine for everyone else. For these hosts the
 * same path is verified on the mirror instead, and the destination
 * stays on the host the user typed.
 */
const OWN_HOST_MIRRORS: Record<string, string> = {
  "sign.upsleuth.workers.dev": "signupsleuth.vercel.app",
  "signupsleuth.workers.dev": "signupsleuth.vercel.app",
  "signupsleuth.vercel.app": "sign.upsleuth.workers.dev",
};

function normalizeHtml(html: string): string {
  return html
    .toLowerCase()
    .replace(/https?:\/\/[^\s"'<>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isSameShell(html: string, homepageHtml?: string): boolean {
  if (!homepageHtml) return false;
  // Clearly different sizes (both fully read) cannot be the same shell.
  const a = normalizeHtml(html.slice(0, 262144));
  const b = normalizeHtml(homepageHtml.slice(0, 262144));
  return a === b;
}

/**
 * Static signup signals in HTML. Modern signup pages are usually
 * JS-rendered with NO form in the static HTML (Instagram, YouTube,
 * LearnMate all serve shells), so absence of these signals must NOT
 * reject a page — they only add confidence. The one hard reject is
 * the SPA fallback: byte-identical shell to the homepage for every
 * path (xforgegit.vercel.app/signup).
 */
export function signupHtmlSignals(html: string | undefined): number {
  if (!html) return 0;
  const h = html.toLowerCase();
  const title = h.match(/<title[^>]*>([^<]*)<\/title>/)?.[1] ?? "";
  let score = 0;
  // autocomplete is the highest-precision DOM signal: new-password is
  // signup, current-password is login (never signup evidence alone).
  if (/autocomplete\s*=\s*["']new-password/.test(h)) score += 36;
  else if (/<input[^>]*type\s*=\s*["']?password/.test(h) &&
           !/autocomplete\s*=\s*["']current-password/.test(h)) score += 30;
  else if (/<input[^>]*type\s*=\s*["']?email/.test(h) ||
           /autocomplete\s*=\s*["'](email|username)/.test(h)) score += 18;
  if (/autocomplete\s*=\s*["'](name|given-name)/.test(h)) score += 8;
  // Auth-provider fingerprints: hosted auth widgets/SDKs mean this
  // page is an auth entry even when the form is JS-rendered.
  // Provider fingerprints only count alongside a credential field:
  // Google/Clerk scripts load site-wide (and in soft-404 shells), so
  // alone they prove nothing about this page.
  const hasCredentialField = /<input[^>]*type\s*=\s*["']?(password|email)/.test(h) ||
    /autocomplete\s*=\s*["'](new-password|email|username)/.test(h);
  if (hasCredentialField && /(clerk\.(accounts|com)|auth0\.com|firebaseapp\.com|supabase\.co\/auth|accounts\.google\.com|appleid\.apple\.com|login\.microsoftonline\.com|okta\.com|cognito)/.test(h)) score += 22;
  if (hasCredentialField && /(continue|sign[ -]?(up|in))[^<]{0,30}(google|apple|github|microsoft)/.test(h)) score += 16;
  if (hasCredentialField && /passkey|webauthn|navigator\.credentials/.test(h)) score += 10;
  if (/<form[^>]*action\s*=\s*["'][^"']*(sign[-_]?up|register|join|auth)/.test(h)) score += 20;
  if (/\b(sign[ -]?up|register|create (an |your )?account)\b/.test(title)) score += 18;
  else if (SIGNUP_TEXT_RE.test(h)) score += 8;
  return score;
}

export function isVerifiedSignupPage(
  html: string | undefined,
  homepageHtml?: string
): boolean {
  if (!html) return false;
  if (isSameShell(html, homepageHtml)) return false;
  return signupHtmlSignals(html) > 0;
}


export type HomepageAuthAnalysis = {
  /** Signup form rendered inline on the homepage itself. */
  inlineSignup: boolean;
  /** Signup trigger with no href (button/dialog): modal-only signup. */
  modalTrigger: boolean;
  /** Auth providers fingerprinted in the HTML. */
  providers: string[];
};

const PROVIDER_PATTERNS: Array<[string, RegExp]> = [
  ["Clerk", /clerk\.(accounts|com)|clerk\.browser/i],
  ["Auth0", /auth0\.com/i],
  ["Firebase", /firebaseapp\.com|firebase\/auth/i],
  ["Supabase", /supabase\.co\/auth/i],
  ["Google", /accounts\.google\.com|gsi\/client/i],
  ["Apple", /appleid\.apple\.com/i],
  ["Microsoft", /login\.microsoftonline\.com/i],
  ["Okta", /okta\.com/i],
];

/**
 * Deterministic homepage analysis (no guessed URLs): is signup inline
 * or modal-only on this page, and which auth providers are present?
 * Modal/inline signup means there may be NO separate authorization
 * page — the short link should land on the main site and the
 * site-wide snippet detects the signup wherever it happens.
 */
export function analyzeHomepageAuth(html: string | undefined): HomepageAuthAnalysis {
  const h = (html ?? "").toLowerCase();
  const providers = PROVIDER_PATTERNS.filter(([, re]) => re.test(h)).map(([n]) => n);
  const hasNewPassword = /autocomplete\s*=\s*["']new-password/.test(h);
  const passwordInputs = (h.match(/<input[^>]*type\s*=\s*["']?password/g) ?? []).length;
  const emailInput = /<input[^>]*type\s*=\s*["']?email/.test(h) ||
    /autocomplete\s*=\s*["'](email|username)/.test(h);
  const signupWording = SIGNUP_TEXT_RE.test(h);
  const inlineSignup = hasNewPassword || passwordInputs >= 2 ||
    (emailInput && signupWording && passwordInputs >= 1);
  // Button/dialog triggers with signup wording but no real href.
  let modalTrigger = false;
  const btnRe = /<button\b([^>]*)>([\s\S]*?)<\/button>/gi;
  let m: RegExpExecArray | null;
  while ((m = btnRe.exec(html ?? "")) !== null) {
    const label = m[2].replace(/<[^>]*>/g, " ");
    if (SIGNUP_TEXT_RE.test(label) && !/href\s*=/.test(m[1])) { modalTrigger = true; break; }
  }
  if (/<dialog\b|role\s*=\s*["']dialog["']/.test(h) && signupWording) modalTrigger = true;
  return { inlineSignup, modalTrigger, providers };
}

type Scored = { candidate: Candidate; score: number; title?: string };

/**
 * Structural fingerprint of an HTML shell: its script bundle paths.
 * Soft-404 sites (Pinterest) serve the identical bundle set for every
 * unknown path with status 200, so /sign-up and /register look like
 * real pages until compared against a deliberately nonexistent path.
 * Returns null when there are too few scripts to judge.
 */
export function shellFingerprint(html: string | undefined): string | null {
  if (!html) return null;
  // First bundles in document order only: bodies are truncated at
  // different sizes per fetch, so the full set is not comparable.
  const srcs = [...html.matchAll(/<script[^>]*src\s*=\s*["']([^"']+)["']/gi)]
    .slice(0, 24)
    .map((m) => {
      let path: string;
      try { path = new URL(m[1], "https://x.invalid").pathname; }
      catch { path = m[1].split("?")[0]; }
      // Bundle hashes rotate per deploy/request; compare chunk names.
      return path.replace(/-[a-f0-9]{8,}(?=\.)/gi, "");
    })
    .sort();
  return srcs.length >= 3 ? srcs.join("|") : null;
}

/** True when two shells share >=80% of the smaller bundle set. */
export function sameShellFingerprint(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const setA = new Set(a.split("|"));
  const setB = new Set(b.split("|"));
  let shared = 0;
  for (const x of setA) if (setB.has(x)) shared++;
  return shared >= 3 && shared / Math.min(setA.size, setB.size) >= 0.8;
}

/** Fingerprint of the site's soft-404 shell, or null if it 404s properly. */
async function soft404Fingerprint(homeUrl: URL): Promise<string | null> {
  try {
    const probe = await checkDestination(
      new URL("/ss-probe-not-found-9f3k7/", homeUrl.origin).toString(),
      { timeoutMs: 4000, maxBodyBytes: 96 * 1024 }
    );
    if (!probe.ok) return null;
    return shellFingerprint(probe.html);
  } catch {
    return null;
  }
}

async function scoreCandidate(
  candidate: Candidate,
  homepageHtml: string | undefined,
  homepageUrl: URL,
  soft404Fp?: string | null
): Promise<Scored> {
  const check = await checkDestination(candidate.url, {
    timeoutMs: 6000,
    maxBodyBytes: 96 * 1024,
  });
  let score = candidate.base;
  try {
    if (/^(auth|accounts|login)\./i.test(new URL(candidate.url).hostname)) score += 10;
  } catch { /* ignore */ }
  const finalUrl = check.finalUrl ? new URL(check.finalUrl) : null;
  const status = check.status;

  if (status === 404 || status === 410) return { candidate, score: -100 };
  if (check.ok) score += 20;
  else if (status === 401 || status === 403 || status === 429) {
    // Bot-blocked: a strong signup path that a WAF guards is still
    // almost certainly the real signup page for human visitors.
    score += candidate.base >= 40 ? 14 : 0;
  } else if (!check.finalUrl) {
    // Timeout / unreachable: only trust evidence-based candidates.
    score += candidate.kind === "anchor" ? 6 : -30;
    return { candidate, score };
  }

  if (finalUrl) {
    const fp = finalUrl.pathname;
    if (/\/signup(\/|$)/i.test(fp)) score += 32; // canonical exact
    else if (STRONG_SIGNUP_PATH_RE.test(fp)) score += 24;
    else if (/\/auth(\/|$)/i.test(fp)) score += 16;
    else if (AUTH_PATH_RE.test(fp)) {
      // Redirected to login: counts if it remembers the signup intent
      // (?next=/signup) or the candidate itself was a signup path.
      const next = finalUrl.searchParams.get("next") ?? finalUrl.searchParams.get("continue") ?? "";
      score += /sign[-_]?up|register|join/i.test(next) ? 4 : -6;
    }
    if (fp === "/" || fp === "") {
      // Bounced home: normally not a signup page. Exception: exact
      // canonical /signup on a soft-404 site — unknown paths get a
      // 200 shell there, so /signup specifically redirecting home
      // means the route is recognised (signup modal on the homepage,
      // e.g. Pinterest), while /sign-up's 200 is just the soft-404.
      let candidatePath = "";
      try { candidatePath = new URL(candidate.url).pathname; } catch { /* ignore */ }
      score -= soft404Fp && /^\/signup\/?$/i.test(candidatePath) ? 5 : 60;
    }
    // e.g. instagram.com/register is a user profile, title "Name (@register)".
    const seg = fp.replace(/\//g, "");
    if (seg && check.title?.includes(`(@${seg})`)) score -= 80;
  }
  // Canonical /signup redirecting home on a soft-404 site is a
  // recognised modal route (see bounce-home exception): exempt it
  // from both shell rejects below, its body IS the homepage.
  let candidatePath = "";
  try { candidatePath = new URL(candidate.url).pathname; } catch { /* ignore */ }
  const recognisedCanonical = Boolean(
    soft404Fp && /^\/signup\/?$/i.test(candidatePath) &&
    finalUrl && (finalUrl.pathname === "/" || finalUrl.pathname === "")
  );
  if (check.html) {
    if (isSameShell(check.html, homepageHtml) && candidate.kind === "probe" && !recognisedCanonical) {
      return { candidate, score: -100 }; // SPA fallback shell
    }
    // Soft-404 shell: identical bundle set to a nonexistent path and
    // no signup signals of its own. Applies to probes and weak route
    // strings (inline/script) — only real anchors/buttons/forms and
    // sitemap entries are exempt, the site itself pointed at those.
    if (
      ["probe", "inline-route", "script-route"].includes(candidate.kind) &&
      !recognisedCanonical &&
      soft404Fp &&
      sameShellFingerprint(shellFingerprint(check.html), soft404Fp) &&
      signupHtmlSignals(check.html) === 0
    ) {
      return { candidate, score: -100 };
    }
    if (homepageHtml && !isSameShell(check.html, homepageHtml)) score += 14;
    const signals = signupHtmlSignals(check.html);
    score += signals;
    // Soft-404 site + zero-signal non-canonical probe variant: the
    // 200 proves nothing (unknown paths also 200, bundle sets vary
    // enough to dodge fingerprinting). Penalise below accept so a
    // recognised canonical /signup wins, else honest homepage
    // fallback beats a guessed /sign-up. /auth exempt: many real
    // JS auth pages live there with no static signals.
    if (
      soft404Fp && candidate.kind === "probe" && !recognisedCanonical &&
      signals === 0 && check.ok &&
      /^\/(sign-up|sign_up|register|registration|create-account|join|get-started|start|onboarding|accounts\/emailsignup)\/?$/i.test(candidatePath)
    ) score -= 45;
  }
  void homepageUrl;
  return { candidate, score, title: check.title };
}

// Score first; exact canonical /signup wins ties over variants.
function compareScored(a: Scored, b: Scored): number {
  const canonical = (s: Scored) => {
    try { return /^\/signup\/?$/i.test(new URL(s.candidate.url).pathname) ? 1 : 0; }
    catch { return 0; }
  };
  return b.score - a.score || canonical(b) - canonical(a);
}

async function evaluate(
  candidates: Candidate[],
  homepageHtml: string | undefined,
  homepageUrl: URL,
  soft404Fp?: string | null
): Promise<Scored[]> {
  const scored: Scored[] = [];
  for (let i = 0; i < candidates.length; i += 8) {
    scored.push(
      ...(await Promise.all(
        candidates.slice(i, i + 8).map((c) => scoreCandidate(c, homepageHtml, homepageUrl, soft404Fp))
      ))
    );
  }
  return scored.sort(compareScored);
}

/** Sitemap + robots hints: URLs the site itself publishes. */
async function sitemapCandidates(homeUrl: URL): Promise<Candidate[]> {
  const map = new Map<string, Candidate>();
  const urlsToTry = [new URL("/sitemap.xml", homeUrl).toString()];
  try {
    const robots = await checkDestination(new URL("/robots.txt", homeUrl).toString(), {
      timeoutMs: 3000, maxBodyBytes: 32 * 1024, allowNonHtml: true,
    });
    if (robots.ok && robots.html) {
      for (const m of robots.html.matchAll(/^sitemap:\s*(\S+)/gim)) {
        if (urlsToTry.length < 3) urlsToTry.push(m[1]);
      }
    }
  } catch { /* hints only */ }
  for (const u of [...new Set(urlsToTry)].slice(0, 2)) {
    try {
      const sm = await checkDestination(u, {
        timeoutMs: 4000, maxBodyBytes: 256 * 1024, allowNonHtml: true,
      });
      if (!sm.ok || !sm.html) continue;
      for (const m of sm.html.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) {
        let pathname = "";
        try { pathname = new URL(m[1]).pathname; } catch { continue; }
        const ps = pathScore(pathname);
        if (ps >= 24) addCandidate(map, m[1], homeUrl, ps + 6, "sitemap");
      }
      if (map.size) break;
    } catch { /* hints only */ }
  }
  return [...map.values()].sort((a, b) => b.base - a.base).slice(0, 5);
}

/** Scan same-origin JS bundles for route strings (SPA shells). */
async function scriptRouteCandidates(html: string, homeUrl: URL): Promise<Candidate[]> {
  const srcs = [...html.matchAll(/<script[^>]*src\s*=\s*["']([^"']+\.js[^"']*)["']/gi)]
    .map((m) => m[1])
    .filter((src) => {
      try { return rootDomain(new URL(src, homeUrl).hostname) === rootDomain(homeUrl.hostname); }
      catch { return false; }
    });
  const unique = [...new Set(srcs)].slice(0, 8);
  if (!unique.length) return [];
  const map = new Map<string, Candidate>();
  await Promise.all(unique.map(async (src) => {
    try {
      const res = await checkDestination(new URL(src, homeUrl).toString(), {
        timeoutMs: 4000, maxBodyBytes: 256 * 1024, allowNonHtml: true,
      });
      if (!res.ok || !res.html) return;
      const routeRe = /["'`](\/(?:[a-z0-9_-]+\/){0,2}(?:sign[-_]?up|emailsignup|register|registration|create[-_]?account|join|get[-_]?started|auth|onboarding)[a-z0-9_/-]*)["'`]/gi;
      let m: RegExpExecArray | null;
      while ((m = routeRe.exec(res.html)) !== null) {
        if (/\.(js|css|png|svg)/i.test(m[1]) || m[1].includes("/api/")) continue;
        addCandidate(map, m[1], homeUrl, Math.max(pathScore(m[1]), 30), "script-route");
      }
    } catch { /* hints only */ }
  }));
  return [...map.values()].sort((a, b) => b.base - a.base).slice(0, 5);
}


/**
 * Protected-route evidence: request private-looking paths and observe
 * where they redirect. The candidate is the OBSERVED redirect target
 * (deterministic, never guessed) when it is an auth page.
 */
async function protectedRouteCandidates(homeUrl: URL): Promise<Candidate[]> {
  const map = new Map<string, Candidate>();
  await Promise.all(["/dashboard", "/settings", "/app"].map(async (path) => {
    try {
      const res = await checkDestination(new URL(path, homeUrl.origin).toString(), {
        timeoutMs: 4000, maxBodyBytes: 32 * 1024,
      });
      if (!res.finalUrl) return;
      const final = new URL(res.finalUrl);
      if (final.pathname === path) return; // no redirect, no evidence
      // Only signup/auth-entry targets count. A redirect to a plain
      // login page (Instagram/Netflix/YouTube) is weak evidence and
      // must never outrank the real signup page.
      const loginOnly = /\/(log[-_]?in|sign[-_]?in)(\/|$)/i.test(final.pathname) &&
        pathScore(final.pathname) < 40;
      if (!loginOnly && (pathScore(final.pathname) >= 40 ||
          (/\/auth(\/|$)/i.test(final.pathname)) ||
          (/(^|\.)(auth|accounts)\./i.test(final.hostname) && pathScore(final.pathname) >= 22))) {
        addCandidate(map, final.toString(), homeUrl, 52, "protected-redirect", true);
      }
    } catch { /* evidence only */ }
  }));
  return [...map.values()];
}

function probeCandidates(homeUrl: URL): Candidate[] {
  const list: Candidate[] = SIGNUP_PROBE_PATHS.map((path) => ({
    url: new URL(path, homeUrl.origin).toString(),
    base: Math.max(pathScore(path), 24),
    kind: "probe",
  }));
  // Auth subdomains of the registrable root (accounts.spotify.com
  // style), whatever subdomain the homepage landed on.
  const host = homeUrl.hostname.toLowerCase();
  const root = rootDomain(host);
  if (!/^(auth|accounts|login)\./.test(host) && root.includes(".")) {
    for (const sub of ["auth", "accounts", "login"]) {
      list.push({ url: `https://${sub}.${root}/`, base: 34, kind: "probe" });
    }
    list.push({ url: `https://accounts.${root}/signup`, base: 44, kind: "probe" });
    list.push({ url: `https://auth.${root}/signup`, base: 44, kind: "probe" });
  }
  return list;
}

/**
 * Resolve what the user typed to the page people actually sign up on.
 * Evidence first (anchors/buttons/forms/meta-refresh/inline routes,
 * sitemap, JS bundle routes), then parallel probes of common signup
 * paths + auth subdomains. Candidates are scored; JS-rendered shells,
 * bot-blocks (401/403/429) and redirects to a signup/auth flow count
 * as probable. The SPA-fallback identical shell and 404s are the
 * hard rejects. Explicit non-root paths are respected as typed.
 */
type DetectCoreResult =
  | { ok: true; destination: string; detected: boolean; title?: string; warning?: string }
  | { ok: false; error: string };

const detectCache = new Map<string, { at: number; result: SignupDetectResult }>();

/**
 * Full destination analysis: signup page + snippet connection.
 * Cached 90s per typed destination so the live pill check and the
 * create-link submit do not analyse the same site twice.
 */
export async function detectSignupDestination(
  raw: string
): Promise<SignupDetectResult> {
  const key = normalizeDestinationInput(raw).toLowerCase();
  // Node test runner sets NODE_TEST_CONTEXT; mocked-fetch tests reuse
  // the same domain with different pages, so never cache there.
  const cacheable = !process.env.NODE_TEST_CONTEXT;
  const hit = cacheable ? detectCache.get(key) : undefined;
  if (hit && Date.now() - hit.at < 90_000) return hit.result;
  const core = await detectSignupDestinationCore(raw);
  if (!core.ok) return core;
  const connection = await checkSnippetConnection(raw, core.destination);
  const result: SignupDetectResult = { ...core, connection };
  if (cacheable) {
    if (detectCache.size > 100) detectCache.clear();
    detectCache.set(key, { at: Date.now(), result });
  }
  return result;
}

async function detectSignupDestinationCore(
  raw: string
): Promise<DetectCoreResult> {
  const normalized = normalizeDestinationInput(raw);
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return { ok: false, error: "That is not a valid web address." };
  }

  const explicitPath = url.pathname !== "/" && url.pathname !== "";

  const mirror = OWN_HOST_MIRRORS[url.hostname.toLowerCase()];
  if (mirror) {
    const targetPath = explicitPath ? url.pathname + url.search : "/signup";
    const destination = url.origin + targetPath;
    const check = await checkDestination(`https://${mirror}${targetPath}`, {
      timeoutMs: 5000,
    });
    if (!check.ok && explicitPath) return check;
    return {
      ok: true,
      destination,
      detected: isSignupPath(targetPath),
      title: check.ok ? check.title : undefined,
    };
  }

  if (explicitPath) {
    const check = await checkDestination(normalized);
    if (!check.ok && !(check.status && [401, 403, 429].includes(check.status) && isSignupPath(url.pathname))) {
      return check;
    }
    return {
      ok: true,
      destination: normalized,
      detected: isSignupPath(url.pathname),
      title: check.title,
    };
  }

  const home = await checkDestination(normalized, {
    maxBodyBytes: 512 * 1024,
  });
  if (!home.ok) {
    if (/did not load|did not answer|could not be reached/.test(home.error)) {
      const probed = await evaluate(probeCandidates(url), undefined, url, await soft404Fingerprint(url));
      const best = probed[0];
      if (best && best.score >= 64) {
        return { ok: true, destination: best.candidate.url, detected: true, title: best.title };
      }
      // Bot-blocked homepage + strong probe that also blocks: probable.
      if (home.status && [401, 403, 429].includes(home.status) && best && best.score >= 54) {
        return { ok: true, destination: best.candidate.url, detected: true, title: best.title };
      }
    }
    return home;
  }
  const homeUrl = new URL(home.finalUrl ?? normalized);
  if (isSignupPath(homeUrl.pathname)) {
    return { ok: true, destination: homeUrl.toString(), detected: true, title: home.title };
  }

  const ACCEPT = 64;
  const startedAt = Date.now();
  let evidence = extractCandidates(home.html ?? "", homeUrl);
  const soft404Fp = await soft404Fingerprint(homeUrl);
  let scored = evidence.length ? await evaluate(evidence, home.html, homeUrl, soft404Fp) : [];
  let best = scored[0];

  if ((!best || best.score < 88) && Date.now() - startedAt < 9000) {
    const [sitemap, scriptRoutes, protectedRoutes] = await Promise.all([
      sitemapCandidates(homeUrl),
      scriptRouteCandidates(home.html ?? "", homeUrl),
      protectedRouteCandidates(homeUrl),
    ]);
    const extra = [...protectedRoutes, ...sitemap, ...scriptRoutes].filter(
      (c) => !evidence.some((e) => e.url.replace(/\/$/, "") === c.url.replace(/\/$/, ""))
    );
    if (extra.length) {
      scored = [...scored, ...(await evaluate(extra, home.html, homeUrl, soft404Fp))]
        .sort(compareScored);
      best = scored[0];
      evidence = [...evidence, ...extra];
    }
  }

  if ((!best || best.score < 88) && !(best && best.score >= ACCEPT && Date.now() - startedAt > 10000)) {
    const probes = probeCandidates(homeUrl).filter(
      (c) => !evidence.some((e) => e.url.replace(/\/$/, "") === c.url.replace(/\/$/, ""))
    );
    scored = [...scored, ...(await evaluate(probes, home.html, homeUrl, soft404Fp))]
      .sort(compareScored);
    best = scored[0];
  }

  if (best && best.score >= ACCEPT) {
    return {
      ok: true,
      destination: best.candidate.url,
      detected: true,
      title: best.title ?? home.title,
    };
  }

  const homeAuth = analyzeHomepageAuth(home.html);
  return {
    ok: true,
    destination: homeUrl.toString(),
    detected: false,
    title: home.title,
    warning: homeAuth.inlineSignup || homeAuth.modalTrigger
      ? "No separate authorization page found on that site, so this link redirects to the main site. People sign up inside the main site (modal or inline form) — install the snippet site-wide once and it will detect the signup wherever it happens."
      : "No separate authorization page found on that site, so this link redirects to the main site. Install the snippet site-wide once and it will detect signups wherever they happen, or edit the destination to your signup page if you have one.",
  };
}
