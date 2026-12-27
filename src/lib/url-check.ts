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
  | { ok: true; title?: string; finalUrl?: string; html?: string }
  | { ok: false; error: string };

/** User types a domain only ("yoursite.com"); https:// is automatic.
 *  A pasted full URL keeps its scheme/path. */
export function normalizeDestinationInput(raw: string): string {
  const value = raw.trim().replace(/\s+/g, "");
  if (!value) return value;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return value;
  return `https://${value.replace(/^\/+/, "")}`;
}

const SIGNUP_PATH_RE =
  /\/(sign[-_]?up|register|registration|join|get[-_]?started|create[-_]?account|auth\/sign[-_]?up)(\/|$)/i;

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
async function dnsResolvesPrivate(hostname: string): Promise<boolean> {
  const h = hostname.toLowerCase().replace(/\.$/, "");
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
  opts: { timeoutMs?: number; maxBodyBytes?: number } = {}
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
            "Mozilla/5.0 (compatible; SignupSleuth/1.0; +https://signupsleuth.vercel.app)",
          Accept: "text/html,application/xhtml+xml",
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

  if (!res.ok) {
    return { ok: false, error: `That page did not load (${res.status}).` };
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html")) {
    return { ok: false, error: "That address is not a web page." };
  }

  const head = await readHead(res.body, opts.maxBodyBytes);
  const match = head.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = match ? decodeTitle(match[1]) : undefined;
  return { ok: true, title: title || undefined, finalUrl: current.toString(), html: head };
}

export type SignupDetectResult =
  | {
      ok: true;
      destination: string;
      detected: boolean;
      title?: string;
      warning?: string;
    }
  | { ok: false; error: string };

const SIGNUP_PROBE_PATHS = [
  "/signup",
  "/sign-up",
  "/register",
  "/join",
  "/get-started",
  "/auth/signup",
];

function rootDomain(hostname: string): string {
  const parts = hostname.toLowerCase().split(".").filter(Boolean);
  return parts.length <= 2 ? parts.join(".") : parts.slice(-2).join(".");
}

/** Signup-looking anchor hrefs from homepage HTML, best first.
 *  Same root domain only, so a random external link never wins. */
export function findSignupAnchors(html: string, base: URL): string[] {
  const scored: Array<{ url: string; score: number }> = [];
  const anchorRe = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = anchorRe.exec(html)) !== null) {
    const href = m[1].replace(/&amp;/g, "&").trim();
    if (!href || href.startsWith("#") || /^(mailto|tel|javascript):/i.test(href))
      continue;
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    if (rootDomain(url.hostname) !== rootDomain(base.hostname)) continue;
    const text = m[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    let score = 0;
    if (isSignupPath(url.pathname)) score += 50;
    if (/\b(sign up|signup|register|create (an )?account|get started|join (now|free)?|start free|try free)\b/.test(text))
      score += 40;
    if (score === 0) continue;
    if (/login|sign[- ]?in/.test(url.pathname) && !isSignupPath(url.pathname))
      continue;
    scored.push({ url: url.toString(), score });
  }
  scored.sort((a, b) => b.score - a.score);
  return [...new Set(scored.map((s) => s.url))].slice(0, 5);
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
    // SPA shells often differ per route only in canonical/og URLs.
    .replace(/https?:\/\/[^\s"'<>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Is this probed page really a signup page, or an SPA fallback shell?
 * Many SPAs answer 200 with the identical homepage shell for every
 * path (xforgegit.vercel.app/signup is byte-identical to its
 * homepage and has no signup at all), so a 200 alone proves
 * nothing. A probed page counts only if its static HTML differs
 * from the homepage AND carries real signup signals: a password /
 * new-password field, a signup form action, or an email field /
 * form alongside sign-up / register / create-account wording.
 * Anchor-linked signup pages are not judged here — the site itself
 * links there, which is evidence a client-rendered route is real.
 */
export function isVerifiedSignupPage(
  html: string | undefined,
  homepageHtml?: string
): boolean {
  if (!html) return false;
  if (homepageHtml && normalizeHtml(html) === normalizeHtml(homepageHtml)) {
    return false; // SPA fallback: same shell as the homepage.
  }
  const h = html.toLowerCase();
  const title = h.match(/<title[^>]*>([^<]*)<\/title>/)?.[1] ?? "";
  const signupWording =
    /\b(sign[ -]?up|register|registration|create (an |your )?account|join (now|free|us)|get started)\b/.test(h);
  const hasPassword =
    /<input[^>]*type\s*=\s*["']?password/.test(h) ||
    /autocomplete\s*=\s*["']new-password/.test(h);
  const hasEmail = /<input[^>]*type\s*=\s*["']?email/.test(h);
  const hasForm = /<form[\s>]/.test(h);
  const formActionSignup =
    /<form[^>]*action\s*=\s*["'][^"']*(sign[-_]?up|register|join)/.test(h);
  const titleSignup =
    /\b(sign[ -]?up|register|create (an |your )?account|join)\b/.test(title);

  if (hasPassword || formActionSignup) return true;
  if (hasEmail && signupWording) return true;
  if (titleSignup && (hasForm || hasEmail)) return true;
  return false;
}

/** Probe common signup paths on an origin. Every probe failure
 *  (404, timeout, unreachable, unverified SPA shell) is ignored — a
 *  missing /register must never reject a site whose homepage or
 *  /signup loads, and a 200 shell must never count as found. */
async function probeSignupPaths(
  origin: string,
  exclude: Set<string> = new Set(),
  homepageHtml?: string
): Promise<{ destination: string; title?: string } | null> {
  for (const path of SIGNUP_PROBE_PATHS) {
    const candidate = new URL(path, origin).toString();
    if (exclude.has(candidate)) continue;
    const check = await checkDestination(candidate, {
      timeoutMs: 4000,
      maxBodyBytes: 256 * 1024,
    });
    if (
      check.ok &&
      check.finalUrl &&
      isSignupPath(new URL(check.finalUrl).pathname) &&
      isVerifiedSignupPage(check.html, homepageHtml)
    ) {
      return { destination: candidate, title: check.title };
    }
  }
  return null;
}

/**
 * Resolve what the user typed to the page people actually sign up on.
 * Domain/root input: fetch the homepage (SSRF-safe checkDestination),
 * follow its signup button if present, else probe common signup
 * paths. Explicit non-root paths are respected as typed. If no
 * signup page is found, the homepage is kept with a warning — the
 * snippet capture is site-wide on our own site, but on customer
 * sites the snippet lives on the signup page, so landing there
 * matters and the user should know.
 *
 * Resilience: anchor/probe failures are always ignored, never a
 * rejection. Even a homepage that fails to load (404, bot-block,
 * timeout) only rejects after the signup probes also fail — if
 * /signup itself loads, that is the destination.
 */
export async function detectSignupDestination(
  raw: string
): Promise<SignupDetectResult> {
  const normalized = normalizeDestinationInput(raw);
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return { ok: false, error: "That is not a valid web address." };
  }

  const explicitPath = url.pathname !== "/" && url.pathname !== "";

  // Own hosts: verify the same path on the mirror deployment (see
  // OWN_HOST_MIRRORS — self-fetch 404s). Root input lands on our
  // known /signup route.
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

  // Explicit path (signup page or anything else): respect it.
  if (explicitPath) {
    const check = await checkDestination(normalized);
    if (!check.ok) return check;
    return {
      ok: true,
      destination: normalized,
      detected: isSignupPath(url.pathname),
      title: check.title,
    };
  }

  const home = await checkDestination(normalized, {
    maxBodyBytes: 256 * 1024,
  });
  if (!home.ok) {
    // Homepage did not load from here, but the signup page might
    // (homepage 404/bot-block/self-fetch quirks). Probe before
    // rejecting; policy errors (private host, bad scheme) skip
    // probing and reject as-is.
    if (/did not load|did not answer|could not be reached/.test(home.error)) {
      const probed = await probeSignupPaths(url.origin);
      if (probed) {
        return { ok: true, destination: probed.destination, detected: true, title: probed.title };
      }
    }
    return home;
  }
  const homeUrl = new URL(home.finalUrl ?? normalized);
  // Homepage redirected straight to a signup page: done.
  if (isSignupPath(homeUrl.pathname)) {
    return {
      ok: true,
      destination: homeUrl.toString(),
      detected: true,
      title: home.title,
    };
  }

  const candidates = findSignupAnchors(home.html ?? "", homeUrl);
  for (const candidate of candidates) {
    const check = await checkDestination(candidate, { timeoutMs: 5000 });
    if (check.ok) {
      return {
        ok: true,
        destination: candidate,
        detected: true,
        title: check.title ?? home.title,
      };
    }
  }

  const probed = await probeSignupPaths(homeUrl.origin, new Set(candidates), home.html);
  if (probed) {
    return {
      ok: true,
      destination: probed.destination,
      detected: true,
      title: probed.title ?? home.title,
    };
  }

  return {
    ok: true,
    destination: homeUrl.toString(),
    detected: false,
    title: home.title,
    warning:
      "No signup page found on that site, so this link lands on the homepage. Signups may not be traced unless your snippet is installed site-wide. Edit the destination to your signup page if you have one.",
  };
}
