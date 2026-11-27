/**
 * Short links live on the canonical domain only.
 *
 * SHORT_LINK_HOST is the single place to change when a custom domain is
 * bought: point it at the new domain and every short link built from then
 * on uses it. The `r` in the URL stays.
 *
 * Old codes keep working: /r/[code] looks links up by exact code string,
 * so a code made before this change still resolves.
 */
export const SHORT_LINK_HOST = "https://signupsleuth.vercel.app";

export function shortUrlFor(code: string): string {
  return `${SHORT_LINK_HOST}/r/${code}`;
}
