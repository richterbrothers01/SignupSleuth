/**
 * SignupSleuth link + signup store.
 *
 * Two backends, one interface:
 *  (a) Supabase, when NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
 *      are set. Uses the @supabase/supabase-js client.
 *  (b) In-memory fallback when those env vars are missing. DEV ONLY: data
 *      lives in this server process, resets on restart, and is never shared
 *      between deploys. The dashboard labels it "Demo data" until Supabase
 *      is connected, so nobody mistakes it for real persistence.
 *
 * Data isolation (28 Nov 2026): every link belongs to exactly one Clerk
 * user (links.user_id). Every read, write and delete is scoped by that
 * user id — a user can only ever see, count or delete their own links
 * and signups. The API routes enforce this with Clerk server-side
 * auth(); the store never trusts a caller that does not pass a user id.
 * Signups and clicks carry no user id of their own: they are scoped by
 * joining through the link codes owned by the user. A signup with
 * link_code NULL (unknown source, no link to trace it to) is recorded
 * but shown to NOBODY — it cannot be tied to any account, so listing
 * it to any user would be a leak in the other direction.
 *
 * SQL for the Supabase tables (run in the Supabase SQL editor):
 *
 *   create table if not exists links (
 *     id uuid primary key default gen_random_uuid(),
 *     code text not null unique,
 *     destination text not null,
 *     name text not null default '',
 *     channel text not null default 'Other',
 *     user_id text not null,
 *     created_at timestamptz not null default now()
 *   );
 *   create index if not exists links_code_idx on links (code);
 *   create index if not exists links_user_idx on links (user_id);
 *
 *   create table if not exists signups (
 *     id uuid primary key default gen_random_uuid(),
 *     link_code text,
 *     source text not null default 'link',
 *     created_at timestamptz not null default now()
 *   );
 *
 *   create table if not exists clicks (
 *     id uuid primary key default gen_random_uuid(),
 *     link_code text not null,
 *     created_at timestamptz not null default now()
 *   );
 *
 *   create index if not exists signups_link_code_idx on signups (link_code);
 *   create index if not exists clicks_link_code_idx on clicks (link_code);
 *
 *   -- One-line snippet, auto-detect (29 Nov 2026): each snippet attempt
 *   -- carries a random attempt_id so a failed classic-form signup (page
 *   -- reloaded with an error) can be retracted again by code + attempt.
 *   alter table public.signups add column if not exists attempt_id text;
 *   create index if not exists signups_attempt_idx on signups (attempt_id);
 *
 *   -- Link groups (29 Nov 2026): one group = one product / startup,
 *   -- named by the user. Links carry a nullable group_id; deleting a
 *   -- group ungroups its links (ON DELETE SET NULL) instead of deleting
 *   -- them. Groups are per-user like links, and the API routes enforce
 *   -- Clerk auth() + ownership on every group call.
 *   create table if not exists groups (
 *     id uuid primary key default gen_random_uuid(),
 *     user_id text not null,
 *     name text not null,
 *     site text not null default '',
 *     created_at timestamptz not null default now()
 *   );
 *   create index if not exists groups_user_idx on groups (user_id);
 *   alter table public.links add column if not exists group_id uuid
 *     references public.groups(id) on delete set null;
 *   create index if not exists links_group_idx on links (group_id);
 *   grant select, insert, update, delete on public.groups to service_role;
 *
 *   -- Per-account settings (subdomain, signup pings). Keyed by Clerk
 *   -- user id, so a new account always starts from the defaults and
 *   -- never sees another account's settings. (28 Nov 2026: these used
 *   -- to live in the browser's localStorage, which is per-browser, not
 *   -- per-account — a new account in the same browser saw the old
 *   -- account's settings.)
 *   create table if not exists settings (
 *     user_id text primary key,
 *     subdomain text not null default '',
 *     email_ping boolean not null default false,
 *     slack_ping boolean not null default false,
 *     updated_at timestamptz not null default now()
 *   );
 *   grant select, insert, update, delete on public.settings to service_role;
 *
 * Clicks are stored as one row per click in `clicks` so the count is real
 * and auditable; signups are one row per signup in `signups`.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  Channel,
  GroupRecord,
  LinkRecord,
  SignupRecord,
  SignupSource,
} from "./types";

export type {
  Channel,
  GroupRecord,
  LinkRecord,
  SignupRecord,
  SignupSource,
} from "./types";

export interface CreateLinkInput {
  destination: string;
  name?: string;
  channel?: Channel;
  /** The group (product) to put the link in. Null/undefined = Ungrouped. */
  groupId?: string | null;
}

export interface CreateGroupInput {
  name: string;
  site?: string;
}

/** Per-account settings: subdomain + signup pings. Defaults for a new account. */
export interface UserSettings {
  subdomain: string;
  emailPing: boolean;
  slackPing: boolean;
}

export const DEFAULT_SETTINGS: UserSettings = {
  subdomain: "",
  emailPing: false,
  slackPing: false,
};

export interface Store {
  createLink(input: CreateLinkInput, userId: string): Promise<LinkRecord>;
  listLinks(userId: string): Promise<LinkRecord[]>;
  getLinkByCode(code: string): Promise<LinkRecord | null>;
  deleteLink(code: string, userId: string): Promise<boolean>;
  /** Move a link into a group, or back to Ungrouped (groupId null). */
  moveLink(
    code: string,
    groupId: string | null,
    userId: string
  ): Promise<LinkRecord | null>;
  createGroup(
    input: CreateGroupInput,
    userId: string
  ): Promise<GroupRecord>;
  listGroups(userId: string): Promise<GroupRecord[]>;
  /** Deletes the group only; its links become Ungrouped, never deleted. */
  deleteGroup(id: string, userId: string): Promise<boolean>;
  recordClick(code: string): Promise<void>;
  recordSignup(
    code: string | null,
    source: SignupSource,
    attemptId?: string | null
  ): Promise<SignupRecord>;
  /**
   * Delete the signup recorded for one snippet attempt (code + attemptId
   * must BOTH match). Idempotent: false when nothing matched. Only ever
   * deletes rows carrying that attempt id — never by code alone.
   */
  retractSignup(code: string, attemptId: string): Promise<boolean>;
  listSignups(userId: string): Promise<SignupRecord[]>;
  getUserSettings(userId: string): Promise<UserSettings>;
  saveUserSettings(
    userId: string,
    settings: UserSettings
  ): Promise<UserSettings>;
}

/**
 * Short codes are legible on purpose: `{word}-{4 digits}`, all lowercase,
 * e.g. `brave-4821`. People read them out loud and trust them in a bio or
 * a caption, unlike a random jumble of letters and numbers. The words are
 * short, positive, and easy to spell; nothing confusing, nothing rude.
 *
 * Old codes (e.g. `S6NfzB`) keep working: lookups are by exact code
 * string, so existing rows need no migration.
 */
const CODE_WORDS = [
  "brave", "bright", "swift", "lucky", "solar", "mango", "river",
  "comet", "velvet", "amber", "copper", "silver", "golden", "happy",
  "clever", "rapid", "cosmic", "delta", "ember", "frost", "harbor",
  "ivory", "jade", "lunar", "marble", "noble", "onyx", "pearl",
  "quartz", "ruby", "sage", "topaz", "vivid", "willow", "zenith",
  "atlas", "beacon", "drift", "eagle", "falcon", "garden", "island",
  "jungle", "meadow", "nebula", "ocean", "quill", "rocket", "summit",
  "tide", "valley", "wonder", "blossom", "canyon", "flame", "glacier",
  "honey", "iris",
];

function randomCode(): string {
  const word = CODE_WORDS[Math.floor(Math.random() * CODE_WORDS.length)];
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `${word}-${digits}`;
}

function randomId(): string {
  return `${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

function minutesAgo(min: number): string {
  return new Date(Date.now() - min * 60_000).toISOString();
}

/** True when the Supabase backend is configured. False means dev-only demo mode. */
export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

let supabaseClient: SupabaseClient | null | undefined;

function getSupabase(): SupabaseClient | null {
  if (supabaseClient !== undefined) return supabaseClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    supabaseClient = null;
    return null;
  }
  supabaseClient = createClient(url, key, {
    auth: { persistSession: false },
  });
  return supabaseClient;
}

/* ------------------------------------------------------------------ */
/* Supabase backend                                                    */
/* ------------------------------------------------------------------ */

type LinkRow = {
  id: string;
  code: string;
  destination: string;
  name: string;
  channel: string;
  user_id: string;
  group_id: string | null;
  created_at: string;
};

type GroupRow = {
  id: string;
  user_id: string;
  name: string;
  site: string;
  created_at: string;
};

type SignupRow = {
  id: string;
  link_code: string | null;
  source: string;
  attempt_id: string | null;
  created_at: string;
};

type SettingsRow = {
  user_id: string;
  subdomain: string;
  email_ping: boolean;
  slack_ping: boolean;
};

function toLinkRecord(row: LinkRow, clicks: number): LinkRecord {
  return {
    id: row.id,
    code: row.code,
    destination: row.destination,
    name: row.name,
    channel: (row.channel || "Other") as Channel,
    clicks,
    group_id: row.group_id ?? null,
    created_at: row.created_at,
  };
}

function toGroupRecord(row: GroupRow, linkCount: number): GroupRecord {
  return {
    id: row.id,
    name: row.name,
    site: row.site ?? "",
    linkCount,
    created_at: row.created_at,
  };
}

function toSignupRecord(row: SignupRow): SignupRecord {
  return {
    id: row.id,
    link_code: row.link_code,
    source: row.source === "field" ? "field" : "link",
    attempt_id: row.attempt_id ?? null,
    created_at: row.created_at,
  };
}

function toUserSettings(row: SettingsRow | null): UserSettings {
  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    subdomain: row.subdomain ?? "",
    emailPing: row.email_ping ?? false,
    slackPing: row.slack_ping ?? false,
  };
}

async function clickCounts(
  client: SupabaseClient,
  codes: string[]
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (codes.length === 0) return counts;
  const { data, error } = await client
    .from("clicks")
    .select("link_code")
    .in("link_code", codes);
  if (error || !data) return counts;
  for (const row of data as { link_code: string }[]) {
    counts.set(row.link_code, (counts.get(row.link_code) ?? 0) + 1);
  }
  return counts;
}

const supabaseStore: Store = {
  async createLink(input, userId) {
    const client = getSupabase();
    if (!client) throw new Error("Supabase is not configured.");
    // A link may only join a group its owner owns. Attaching to someone
    // else's group would leak the group's existence, so this is checked
    // here, not just in the route.
    let groupId: string | null = null;
    if (input.groupId) {
      const { data: group } = await client
        .from("groups")
        .select("id")
        .eq("id", input.groupId)
        .eq("user_id", userId)
        .maybeSingle();
      if (!group) throw new Error("That group does not exist.");
      groupId = input.groupId;
    }
    let code = randomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data: existing } = await client
        .from("links")
        .select("id")
        .eq("code", code)
        .maybeSingle();
      if (!existing) break;
      code = randomCode();
    }
    const { data, error } = await client
      .from("links")
      .insert({
        code,
        destination: input.destination.trim(),
        name: (input.name ?? "").trim(),
        channel: input.channel ?? "Other",
        user_id: userId,
        group_id: groupId,
      })
      .select()
      .single();
    if (error || !data) {
      throw new Error(error?.message ?? "Could not create link.");
    }
    return toLinkRecord(data as LinkRow, 0);
  },

  async moveLink(code, groupId, userId) {
    const client = getSupabase();
    if (!client) return null;
    // Ownership first, on both sides: the link must be the caller's, and
    // a target group must be the caller's too. A miss on either side
    // returns null (the route answers 404), never revealing what exists.
    const { data: owned } = await client
      .from("links")
      .select("id")
      .eq("code", code)
      .eq("user_id", userId)
      .maybeSingle();
    if (!owned) return null;
    if (groupId) {
      const { data: group } = await client
        .from("groups")
        .select("id")
        .eq("id", groupId)
        .eq("user_id", userId)
        .maybeSingle();
      if (!group) return null;
    }
    const { data, error } = await client
      .from("links")
      .update({ group_id: groupId })
      .eq("code", code)
      .eq("user_id", userId)
      .select()
      .single();
    if (error || !data) return null;
    const counts = await clickCounts(client, [code]);
    return toLinkRecord(data as LinkRow, counts.get(code) ?? 0);
  },

  async createGroup(input, userId) {
    const client = getSupabase();
    if (!client) throw new Error("Supabase is not configured.");
    const { data, error } = await client
      .from("groups")
      .insert({
        user_id: userId,
        name: input.name.trim(),
        site: (input.site ?? "").trim(),
      })
      .select()
      .single();
    if (error || !data) {
      throw new Error(error?.message ?? "Could not create group.");
    }
    return toGroupRecord(data as GroupRow, 0);
  },

  async listGroups(userId) {
    const client = getSupabase();
    if (!client) return [];
    const { data, error } = await client
      .from("groups")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    if (!data) return [];
    const rows = data as GroupRow[];
    const { data: linkRows } = await client
      .from("links")
      .select("group_id")
      .eq("user_id", userId);
    const counts = new Map<string, number>();
    for (const r of (linkRows as { group_id: string | null }[] | null) ??
      []) {
      if (!r.group_id) continue;
      counts.set(r.group_id, (counts.get(r.group_id) ?? 0) + 1);
    }
    return rows.map((r) => toGroupRecord(r, counts.get(r.id) ?? 0));
  },

  async deleteGroup(id, userId) {
    const client = getSupabase();
    if (!client) return false;
    const { data: owned } = await client
      .from("groups")
      .select("id")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!owned) return false;
    // The links.group_id foreign key is ON DELETE SET NULL, so the
    // group's links survive as Ungrouped — only the group itself goes.
    const { data, error } = await client
      .from("groups")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)
      .select("id");
    if (error) return false;
    return Array.isArray(data) && data.length > 0;
  },

  async listLinks(userId) {
    const client = getSupabase();
    if (!client) return [];
    const { data, error } = await client
      .from("links")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    // Throw on error: silently returning [] makes the dashboard show an
    // empty list when the database is actually unreachable, which hides
    // the real problem (this masked a missing table permission).
    if (error) throw new Error(error.message);
    if (!data) return [];
    const rows = data as LinkRow[];
    const counts = await clickCounts(
      client,
      rows.map((r) => r.code)
    );
    return rows.map((r) => toLinkRecord(r, counts.get(r.code) ?? 0));
  },

  async getLinkByCode(code) {
    const client = getSupabase();
    if (!client) return null;
    const { data, error } = await client
      .from("links")
      .select("*")
      .eq("code", code)
      .maybeSingle();
    if (error || !data) return null;
    const counts = await clickCounts(client, [code]);
    return toLinkRecord(data as LinkRow, counts.get(code) ?? 0);
  },

  async deleteLink(code, userId) {
    const client = getSupabase();
    if (!client) return false;
    // Ownership first: only delete when this exact user owns this exact
    // code. A code owned by someone else returns false (the route
    // answers 404), never revealing that the link exists.
    const { data: owned } = await client
      .from("links")
      .select("id")
      .eq("code", code)
      .eq("user_id", userId)
      .maybeSingle();
    if (!owned) return false;
    // Delete the link's clicks and signups first, then the link itself,
    // so deleting a link removes its history with it (as the privacy
    // policy promises).
    await client.from("clicks").delete().eq("link_code", code);
    await client.from("signups").delete().eq("link_code", code);
    const { data, error } = await client
      .from("links")
      .delete()
      .eq("code", code)
      .eq("user_id", userId)
      .select("id");
    if (error) return false;
    return Array.isArray(data) && data.length > 0;
  },

  async recordClick(code) {
    const client = getSupabase();
    if (!client) return;
    await client.from("clicks").insert({ link_code: code });
  },

  async recordSignup(code, source, attemptId) {
    const client = getSupabase();
    if (!client) throw new Error("Supabase is not configured.");
    const { data, error } = await client
      .from("signups")
      .insert({ link_code: code, source, attempt_id: attemptId ?? null })
      .select()
      .single();
    if (error || !data) {
      throw new Error(error?.message ?? "Could not record signup.");
    }
    return toSignupRecord(data as SignupRow);
  },

  async retractSignup(code, attemptId) {
    const client = getSupabase();
    if (!client) return false;
    // BOTH must match: a code alone never deletes anything.
    const { data, error } = await client
      .from("signups")
      .delete()
      .eq("link_code", code)
      .eq("attempt_id", attemptId)
      .select("id");
    if (error) return false;
    return Array.isArray(data) && data.length > 0;
  },

  async listSignups(userId) {
    const client = getSupabase();
    if (!client) return [];
    // Scope through the links this user owns: fetch their codes first,
    // then only signups carrying one of those codes. A signup with a
    // NULL link_code belongs to no account, so it is never listed to
    // anyone — `.in()` never matches NULL.
    const { data: linkRows, error: linkError } = await client
      .from("links")
      .select("code")
      .eq("user_id", userId);
    if (linkError) throw new Error(linkError.message);
    const codes = (linkRows as { code: string }[] | null ?? []).map(
      (r) => r.code
    );
    if (codes.length === 0) return [];
    const { data, error } = await client
      .from("signups")
      .select("*")
      .in("link_code", codes)
      .order("created_at", { ascending: false });
    // Throw on error: see listLinks above. A failed read must surface as
    // an error, never as a fake-empty list.
    if (error) throw new Error(error.message);
    if (!data) return [];
    return (data as SignupRow[]).map(toSignupRecord);
  },

  async getUserSettings(userId) {
    const client = getSupabase();
    if (!client) return { ...DEFAULT_SETTINGS };
    const { data, error } = await client
      .from("settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return toUserSettings(data as SettingsRow | null);
  },

  async saveUserSettings(userId, settings) {
    const client = getSupabase();
    if (!client) throw new Error("Supabase is not configured.");
    const { data, error } = await client
      .from("settings")
      .upsert(
        {
          user_id: userId,
          subdomain: settings.subdomain.trim().toLowerCase(),
          email_ping: settings.emailPing,
          slack_ping: settings.slackPing,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      )
      .select()
      .single();
    if (error || !data) {
      throw new Error(error?.message ?? "Could not save settings.");
    }
    return toUserSettings(data as SettingsRow);
  },
};

/* ------------------------------------------------------------------ */
/* In-memory backend (DEV ONLY)                                        */
/*                                                                     */
/* Seeded once per user with honest demo data: the same five sample    */
/* posts shown on the landing page, so the dashboard is useful before  */
/* Supabase is connected. Every demo row is labelled demo in the UI.   */
/* Each user gets their OWN copy of the demo data, seeded on first     */
/* access, so dev behaviour matches production isolation: one user     */
/* creating or deleting a link never touches another user's data.      */
/* Unknown (NULL-code) signups are recorded in a shared bucket that    */
/* listSignups never returns, mirroring the Supabase backend.          */
/* ------------------------------------------------------------------ */

interface MemoryUserState {
  links: LinkRecord[];
  groups: GroupRecord[];
  signups: SignupRecord[];
  settings: UserSettings;
  seeded: boolean;
}

const memoryUsers = new Map<string, MemoryUserState>();
const memoryUnknownSignups: SignupRecord[] = [];

function seedMemoryUser(state: MemoryUserState): void {
  if (state.seeded) return;
  state.seeded = true;
  const links: LinkRecord[] = [
    {
      id: randomId(),
      code: "reel14",
      destination: "https://example.com/signup",
      name: "Reel 14",
      channel: "Instagram",
      clicks: 84,
      group_id: null,
      created_at: minutesAgo(60 * 26),
    },
    {
      id: randomId(),
      code: "post22",
      destination: "https://example.com/signup",
      name: "Post 22",
      channel: "X",
      clicks: 61,
      group_id: null,
      created_at: minutesAgo(60 * 30),
    },
    {
      id: randomId(),
      code: "reddit",
      destination: "https://example.com/signup",
      name: "Reddit thread",
      channel: "Reddit",
      clicks: 47,
      group_id: null,
      created_at: minutesAgo(60 * 34),
    },
    {
      id: randomId(),
      code: "short7",
      destination: "https://example.com/signup",
      name: "Short 7",
      channel: "YouTube",
      clicks: 39,
      group_id: null,
      created_at: minutesAgo(60 * 40),
    },
  ];
  state.links = links;
  const signups: SignupRecord[] = [];
  const addSignups = (
    code: string | null,
    source: SignupSource,
    count: number,
    startMin: number
  ) => {
    for (let i = 0; i < count; i++) {
      signups.push({
        id: randomId(),
        link_code: code,
        source,
        attempt_id: null,
        created_at: minutesAgo(startMin + i * 37),
      });
    }
  };
  addSignups("reel14", "link", 6, 12);
  addSignups("post22", "link", 4, 55);
  addSignups("reddit", "link", 2, 90);
  addSignups("reddit", "field", 1, 130);
  addSignups("short7", "link", 2, 160);
  state.signups = signups;
}

function getMemoryUser(userId: string): MemoryUserState {
  let state = memoryUsers.get(userId);
  if (!state) {
    state = {
      links: [],
      groups: [],
      signups: [],
      settings: { ...DEFAULT_SETTINGS },
      seeded: false,
    };
    memoryUsers.set(userId, state);
  }
  seedMemoryUser(state);
  return state;
}

function findMemoryLink(code: string): { userId: string; link: LinkRecord } | null {
  for (const [userId, state] of memoryUsers) {
    const link = state.links.find((l) => l.code === code);
    if (link) return { userId, link };
  }
  return null;
}

const memoryStore: Store = {
  async createLink(input, userId) {
    const state = getMemoryUser(userId);
    if (input.groupId) {
      const group = state.groups.find((g) => g.id === input.groupId);
      if (!group) throw new Error("That group does not exist.");
    }
    let code = randomCode();
    while (findMemoryLink(code)) {
      code = randomCode();
    }
    const link: LinkRecord = {
      id: randomId(),
      code,
      destination: input.destination.trim(),
      name: (input.name ?? "").trim(),
      channel: input.channel ?? "Other",
      clicks: 0,
      group_id: input.groupId ?? null,
      created_at: new Date().toISOString(),
    };
    state.links.unshift(link);
    return link;
  },

  async moveLink(code, groupId, userId) {
    const state = getMemoryUser(userId);
    const link = state.links.find((l) => l.code === code);
    if (!link) return null;
    if (groupId) {
      const group = state.groups.find((g) => g.id === groupId);
      if (!group) return null;
    }
    link.group_id = groupId;
    return { ...link };
  },

  async createGroup(input, userId) {
    const state = getMemoryUser(userId);
    const group: GroupRecord = {
      id: randomId(),
      name: input.name.trim(),
      site: (input.site ?? "").trim(),
      linkCount: 0,
      created_at: new Date().toISOString(),
    };
    state.groups.push(group);
    return { ...group };
  },

  async listGroups(userId) {
    const state = getMemoryUser(userId);
    return state.groups.map((g) => ({
      ...g,
      linkCount: state.links.filter((l) => l.group_id === g.id).length,
    }));
  },

  async deleteGroup(id, userId) {
    const state = getMemoryUser(userId);
    const index = state.groups.findIndex((g) => g.id === id);
    if (index === -1) return false;
    state.groups.splice(index, 1);
    // The group's links survive as Ungrouped, never deleted.
    for (const link of state.links) {
      if (link.group_id === id) link.group_id = null;
    }
    return true;
  },

  async listLinks(userId) {
    const state = getMemoryUser(userId);
    return [...state.links].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  },

  async getLinkByCode(code) {
    return findMemoryLink(code)?.link ?? null;
  },

  async deleteLink(code, userId) {
    const state = getMemoryUser(userId);
    const index = state.links.findIndex((l) => l.code === code);
    if (index === -1) return false;
    state.links.splice(index, 1);
    state.signups = state.signups.filter((s) => s.link_code !== code);
    return true;
  },

  async recordClick(code) {
    const found = findMemoryLink(code);
    if (found) found.link.clicks += 1;
  },

  async recordSignup(code, source, attemptId) {
    const record: SignupRecord = {
      id: randomId(),
      link_code: code,
      source,
      attempt_id: attemptId ?? null,
      created_at: new Date().toISOString(),
    };
    if (code === null) {
      // Unknown signup: recorded, never listed to anyone.
      memoryUnknownSignups.unshift(record);
      return record;
    }
    const found = findMemoryLink(code);
    if (found) {
      getMemoryUser(found.userId).signups.unshift(record);
    }
    return record;
  },

  async retractSignup(code, attemptId) {
    let removed = false;
    for (const state of memoryUsers.values()) {
      const before = state.signups.length;
      state.signups = state.signups.filter(
        (s) => !(s.link_code === code && s.attempt_id === attemptId)
      );
      if (state.signups.length !== before) removed = true;
    }
    const beforeUnknown = memoryUnknownSignups.length;
    for (let i = memoryUnknownSignups.length - 1; i >= 0; i--) {
      const s = memoryUnknownSignups[i];
      if (s.link_code === code && s.attempt_id === attemptId) {
        memoryUnknownSignups.splice(i, 1);
      }
    }
    if (memoryUnknownSignups.length !== beforeUnknown) removed = true;
    return removed;
  },

  async listSignups(userId) {
    const state = getMemoryUser(userId);
    return [...state.signups].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  },

  async getUserSettings(userId) {
    return { ...getMemoryUser(userId).settings };
  },

  async saveUserSettings(userId, settings) {
    const state = getMemoryUser(userId);
    state.settings = { ...settings, subdomain: settings.subdomain.trim().toLowerCase() };
    return { ...state.settings };
  },
};

/** The active store: Supabase when configured, otherwise the dev-only in-memory store. */
export function getStore(): Store {
  return isSupabaseConfigured() ? supabaseStore : memoryStore;
}

/** True while the dashboard is running on demo data (Supabase not connected). */
export function isDemoMode(): boolean {
  return !isSupabaseConfigured();
}
