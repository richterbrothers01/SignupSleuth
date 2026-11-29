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
  created_at: string;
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
