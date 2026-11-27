/**
 * Destination URL check, run server-side when a short link is created.
 *
 * What it does: fetches the destination like a browser would and confirms
 * it is a real, reachable web page, and reads its <title> so the dashboard
 * can show "Verified: <title>" under the new link.
 *
 * Honest limit: this verifies the page is real and reachable. It is NOT a
 * Google Safe Browsing malware check (no key, no blocklist lookup). A page
 * that loads and returns HTML passes, even if its content is untrustworthy.
 */

export type UrlCheckResult =
  | { ok: true; title?: string }
  | { ok: false; error: string };

const FETCH_TIMEOUT_MS = 8000;
const MAX_BODY_BYTES = 64 * 1024;

function isPrivateHostname(host: string): boolean {
  const h = host.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local")) {
    return true;
  }
  if (h === "::1" || h === "[::1]") return true;
  // IPv4: 10/8, 172.16/12, 192.168/16, 127/8, 0/8, 169.254/16.
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const a = Number(v4[1]);
    const b = Number(v4[2]);
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
  }
  return false;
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

async function readHead(body: ReadableStream<Uint8Array> | null): Promise<string> {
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
      if (received >= MAX_BODY_BYTES) break;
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

export async function checkDestination(raw: string): Promise<UrlCheckResult> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, error: "That is not a valid web address." };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, error: "Only http and https links work." };
  }
  if (url.username || url.password) {
    return {
      ok: false,
      error: "Links with a username or password in them are not allowed.",
    };
  }
  if (isPrivateHostname(url.hostname)) {
    return { ok: false, error: "That address is not a public web page." };
  }

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; SignupSleuth/1.0; +https://signupsleuth.vercel.app)",
        Accept: "text/html,application/xhtml+xml",
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      return { ok: false, error: "That address did not answer in time." };
    }
    return { ok: false, error: "That page could not be reached." };
  }

  // A redirect chain could end on a private host; check where we landed.
  try {
    if (isPrivateHostname(new URL(res.url).hostname)) {
      return { ok: false, error: "That address is not a public web page." };
    }
  } catch {
    return { ok: false, error: "That page could not be reached." };
  }

  if (!res.ok) {
    return { ok: false, error: `That page did not load (${res.status}).` };
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html")) {
    return { ok: false, error: "That address is not a web page." };
  }

  const head = await readHead(res.body);
  const match = head.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = match ? decodeTitle(match[1]) : undefined;
  return { ok: true, title: title || undefined };
}
