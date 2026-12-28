export type Channel = "Instagram" | "X" | "Reddit" | "YouTube" | "Other";

export const CHANNELS: Channel[] = [
  "Instagram",
  "X",
  "Reddit",
  "YouTube",
  "Other",
];

export type SignupSource = "link" | "field";

export interface LinkRecord {
  id: string;
  code: string;
  destination: string;
  name: string;
  channel: Channel;
  clicks: number;
  /** The group (product) this link belongs to, or null for Ungrouped. */
  group_id: string | null;
  /** Post angle tag, e.g. "pain", "rant", "tutorial" (29 Dec 2026). */
  angle: string;
  /** Post format tag, e.g. "reel", "carousel", "thread" (29 Dec 2026). */
  format: string;
  created_at: string;
}

export const ANGLE_PRESETS = [
  "Pain point",
  "Rant",
  "Tutorial",
  "Story",
  "Comparison",
  "Demo",
  "Hot take",
  "Build in public",
] as const;

export const FORMAT_PRESETS = [
  "Reel",
  "Carousel",
  "Thread",
  "Short",
  "Long post",
  "Video",
  "Image",
  "Text",
] as const;

/** A tag is short plain text; anything else is rejected, never stored. */
export function validTag(value: unknown): string | null {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const tag = value.trim().replace(/\s+/g, " ");
  if (tag.length > 40) return null;
  if (tag && !/^[\p{L}\p{N}][\p{L}\p{N} \-/&+']*$/u.test(tag)) return null;
  return tag;
}

/** A link group = one product / startup, named by the user. */
export interface GroupRecord {
  id: string;
  name: string;
  /** Default destination URL for links created inside the group. May be "". */
  site: string;
  linkCount: number;
  created_at: string;
}

export interface SignupRecord {
  id: string;
  link_code: string | null;
  source: SignupSource;
  /** The snippet's per-attempt id (29 Nov 2026): lets a failed classic-form
   * signup be retracted again. Null for reports that did not send one. */
  attempt_id: string | null;
  /** Click→signup lag in ms, from the snippet's stored click time. */
  lag_ms: number | null;
  /** "How did you hear about us" answer, only if the site passed it. */
  self_report: string | null;
  /** Host the signup happened on (unknown-source attribution). */
  site_host: string | null;
  created_at: string;
}

export const FREE_LINK_LIMIT = 15;

export function isValidChannel(value: unknown): value is Channel {
  return (
    typeof value === "string" &&
    (CHANNELS as string[]).includes(value)
  );
}

export function isValidDestination(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
