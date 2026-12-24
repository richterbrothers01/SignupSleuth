/**
 * SignupSleuth link + signup store.
 *
 * Two backends, one interface:
 *  (a) Neon Postgres, when DATABASE_URL is set. Uses the
 *      @neondatabase/serverless HTTP driver (neon() tagged-template SQL).
 *      Neon was chosen over Supabase (24 Dec 2026) because its free plan
 *      never pauses a project for inactivity: idle compute scales to
 *      zero after 5 minutes and wakes on the next query, so there is no
 *      dashboard restore step after a quiet week.
 *  (b) In-memory fallback when DATABASE_URL is missing. DEV ONLY: data
 *      lives in this server process, resets on restart, and is never
 *      shared between deploys. The dashboard labels it "Demo data" until
 *      Neon is connected, so nobody mistakes it for real persistence.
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
 * SQL for the Neon tables (run once in the Neon SQL editor):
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
 *
 *   create table if not exists links (
 *     id uuid primary key default gen_random_uuid(),
 *     code text not null unique,
 *     destination text not null,
 *     name text not null default '',
 *     channel text not null default 'Other',
 *     user_id text not null,
 *     group_id uuid references groups(id) on delete set null,
 *     created_at timestamptz not null default now()
 *   );
 *   create index if not exists links_code_idx on links (code);
 *   create index if not exists links_user_idx on links (user_id);
 *   create index if not exists links_group_idx on links (group_id);
 *
 *   -- One-line snippet, auto-detect (29 Nov 2026): each snippet attempt
 *   -- carries a random attempt_id so a failed classic-form signup (page
 *   -- reloaded with an error) can be retracted again by code + attempt.
 *   create table if not exists signups (
 *     id uuid primary key default gen_random_uuid(),
 *     link_code text,
 *     source text not null default 'link',
 *     attempt_id text,
 *     created_at timestamptz not null default now()
 *   );
 *   create index if not exists signups_link_code_idx on signups (link_code);
 *   create index if not exists signups_attempt_idx on signups (attempt_id);
 *
 *   create table if not exists clicks (
 *     id uuid primary key default gen_random_uuid(),
 *     link_code text not null,
 *     created_at timestamptz not null default now()
 *   );
 *   create index if not exists clicks_link_code_idx on clicks (link_code);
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
 *
 * Clicks are stored as one row per click in `clicks` so the count is real
 * and auditable; signups are one row per signup in `signups`.
 */

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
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

/** True when the Neon backend is configured. False means dev-only demo mode. */
export function isNeonConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

type Sql = NeonQueryFunction<false, false>;

let neonClient: Sql | null | undefined;

function getSql(): Sql | null {
  if (neonClient !== undefined) return neonClient;
  const url = process.env.DATABASE_URL;
  if (!url) {
    neonClient = null;
    return null;
  }
  neonClient = neon(url);
  return neonClient;
}

/* ------------------------------------------------------------------ */
/* Neon backend                                                        */
/* ------------------------------------------------------------------ */

type LinkRow = {
  id: string;
  code: string;
  destination: string;
  name: string;
  channel: string;
  user_id: string;
  group_id: string | null;
  created_at: string | Date;
};

type GroupRow = {
  id: string;
  user_id: string;
  name: string;
  site: string;
  created_at: string | Date;
};

type SignupRow = {
  id: string;
  link_code: string | null;
  source: string;
  attempt_id: string | null;
  created_at: string | Date;
};

type SettingsRow = {
  user_id: string;
  subdomain: string;
  email_ping: boolean;
  slack_ping: boolean;
};

/** Neon may return timestamptz as a Date; callers always get an ISO string. */
function toIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : value;
}

function toLinkRecord(row: LinkRow, clicks: number): LinkRecord {
  return {
    id: row.id,
    code: row.code,
    destination: row.destination,
    name: row.name,
    channel: (row.channel || "Other") as Channel,
    clicks,
    group_id: row.group_id ?? null,
    created_at: toIso(row.created_at),
  };
}

function toGroupRecord(row: GroupRow, linkCount: number): GroupRecord {
  return {
    id: row.id,
    name: row.name,
    site: row.site ?? "",
    linkCount,
    created_at: toIso(row.created_at),
  };
}

function toSignupRecord(row: SignupRow): SignupRecord {
  return {
    id: row.id,
    link_code: row.link_code,
    source: row.source === "field" ? "field" : "link",
    attempt_id: row.attempt_id ?? null,
    created_at: toIso(row.created_at),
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
  sql: Sql,
  codes: string[]
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (codes.length === 0) return counts;
  try {
    const rows = (await sql`
      select link_code, count(*)::int as n
      from clicks
      where link_code = any(${codes})
      group by link_code
    `) as { link_code: string; n: number }[];
    for (const row of rows) {
      counts.set(row.link_code, row.n);
    }
  } catch {
    // A failed count read shows 0 clicks rather than failing the list,
    // matching the old backend's behaviour.
    return counts;
  }
  return counts;
}

const neonStore: Store = {
  async createLink(input, userId) {
    const sql = getSql();
    if (!sql) throw new Error("Neon is not configured.");
    // A link may only join a group its owner owns. Attaching to someone
    // else's group would leak the group's existence, so this is checked
    // here, not just in the route.
    let groupId: string | null = null;
    if (input.groupId) {
      let group: unknown[] = [];
      try {
        group = await sql`
          select id from groups
          where id = ${input.groupId} and user_id = ${userId}
        `;
      } catch {
        group = [];
      }
      if (group.length === 0) throw new Error("That group does not exist.");
      groupId = input.groupId;
    }
    let code = randomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = await sql`
        select id from links where code = ${code}
      `;
      if (existing.length === 0) break;
      code = randomCode();
    }
    let rows: LinkRow[];
    try {
      rows = (await sql`
        insert into links (code, destination, name, channel, user_id, group_id)
        values (
          ${code},
          ${input.destination.trim()},
          ${(input.name ?? "").trim()},
          ${input.channel ?? "Other"},
          ${userId},
          ${groupId}
        )
        returning *
      `) as LinkRow[];
    } catch (error) {
      throw new Error(
        error instanceof Error ? error.message : "Could not create link."
      );
    }
    if (rows.length === 0) throw new Error("Could not create link.");
    return toLinkRecord(rows[0], 0);
  },

  async moveLink(code, groupId, userId) {
    const sql = getSql();
    if (!sql) return null;
    // Ownership first, on both sides: the link must be the caller's, and
    // a target group must be the caller's too. A miss on either side
    // returns null (the route answers 404), never revealing what exists.
    try {
      const owned = await sql`
        select id from links
        where code = ${code} and user_id = ${userId}
      `;
      if (owned.length === 0) return null;
      if (groupId) {
        const group = await sql`
          select id from groups
          where id = ${groupId} and user_id = ${userId}
        `;
        if (group.length === 0) return null;
      }
      const rows = (await sql`
        update links set group_id = ${groupId}
        where code = ${code} and user_id = ${userId}
        returning *
      `) as LinkRow[];
      if (rows.length === 0) return null;
      const counts = await clickCounts(sql, [code]);
      return toLinkRecord(rows[0], counts.get(code) ?? 0);
    } catch {
      return null;
    }
  },

  async createGroup(input, userId) {
    const sql = getSql();
    if (!sql) throw new Error("Neon is not configured.");
    let rows: GroupRow[];
    try {
      rows = (await sql`
        insert into groups (user_id, name, site)
        values (${userId}, ${input.name.trim()}, ${(input.site ?? "").trim()})
        returning *
      `) as GroupRow[];
    } catch (error) {
      throw new Error(
        error instanceof Error ? error.message : "Could not create group."
      );
    }
    if (rows.length === 0) throw new Error("Could not create group.");
    return toGroupRecord(rows[0], 0);
  },

  async listGroups(userId) {
    const sql = getSql();
    if (!sql) return [];
    // Throw on error: a failed read must surface as an error, never as a
    // fake-empty list (see listLinks).
    const rows = (await sql`
      select * from groups
      where user_id = ${userId}
      order by created_at asc
    `) as GroupRow[];
    const counts = new Map<string, number>();
    try {
      const linkRows = (await sql`
        select group_id from links where user_id = ${userId}
      `) as { group_id: string | null }[];
      for (const r of linkRows) {
        if (!r.group_id) continue;
        counts.set(r.group_id, (counts.get(r.group_id) ?? 0) + 1);
      }
    } catch {
      // Counts fall back to 0, as before; the group list itself is real.
    }
    return rows.map((r) => toGroupRecord(r, counts.get(r.id) ?? 0));
  },

  async deleteGroup(id, userId) {
    const sql = getSql();
    if (!sql) return false;
    try {
      const owned = await sql`
        select id from groups
        where id = ${id} and user_id = ${userId}
      `;
      if (owned.length === 0) return false;
      // The links.group_id foreign key is ON DELETE SET NULL, so the
      // group's links survive as Ungrouped — only the group itself goes.
      const rows = await sql`
        delete from groups
        where id = ${id} and user_id = ${userId}
        returning id
      `;
      return rows.length > 0;
    } catch {
      return false;
    }
  },

  async listLinks(userId) {
    const sql = getSql();
    if (!sql) return [];
    // Throw on error: silently returning [] makes the dashboard show an
    // empty list when the database is actually unreachable, which hides
    // the real problem (this masked a missing table permission).
    const rows = (await sql`
      select * from links
      where user_id = ${userId}
      order by created_at desc
    `) as LinkRow[];
    const counts = await clickCounts(
      sql,
      rows.map((r) => r.code)
    );
    return rows.map((r) => toLinkRecord(r, counts.get(r.code) ?? 0));
  },

  async getLinkByCode(code) {
    const sql = getSql();
    if (!sql) return null;
    try {
      const rows = (await sql`
        select * from links where code = ${code}
      `) as LinkRow[];
      if (rows.length === 0) return null;
      const counts = await clickCounts(sql, [code]);
      return toLinkRecord(rows[0], counts.get(code) ?? 0);
    } catch {
      return null;
    }
  },

  async deleteLink(code, userId) {
    const sql = getSql();
    if (!sql) return false;
    // Ownership first: only delete when this exact user owns this exact
    // code. A code owned by someone else returns false (the route
    // answers 404), never revealing that the link exists.
    let owned: unknown[];
    try {
      owned = await sql`
        select id from links
        where code = ${code} and user_id = ${userId}
      `;
    } catch {
      return false;
    }
    if (owned.length === 0) return false;
    // Delete the link's clicks and signups first, then the link itself,
    // so deleting a link removes its history with it (as the privacy
    // policy promises).
    try {
      await sql`delete from clicks where link_code = ${code}`;
    } catch {
      // Best effort, as before: the link delete below still runs.
    }
    try {
      await sql`delete from signups where link_code = ${code}`;
    } catch {
      // Best effort, as before: the link delete below still runs.
    }
    try {
      const rows = await sql`
        delete from links
        where code = ${code} and user_id = ${userId}
        returning id
      `;
      return rows.length > 0;
    } catch {
      return false;
    }
  },

  async recordClick(code) {
    const sql = getSql();
    if (!sql) return;
    try {
      await sql`insert into clicks (link_code) values (${code})`;
    } catch {
      // A failed click record must never break the redirect.
    }
  },

  async recordSignup(code, source, attemptId) {
    const sql = getSql();
    if (!sql) throw new Error("Neon is not configured.");
    let rows: SignupRow[];
    try {
      rows = (await sql`
        insert into signups (link_code, source, attempt_id)
        values (${code}, ${source}, ${attemptId ?? null})
        returning *
      `) as SignupRow[];
    } catch (error) {
      throw new Error(
        error instanceof Error ? error.message : "Could not record signup."
      );
    }
    if (rows.length === 0) throw new Error("Could not record signup.");
    return toSignupRecord(rows[0]);
  },

  async retractSignup(code, attemptId) {
    const sql = getSql();
    if (!sql) return false;
    // BOTH must match: a code alone never deletes anything.
    try {
      const rows = await sql`
        delete from signups
        where link_code = ${code} and attempt_id = ${attemptId}
        returning id
      `;
      return rows.length > 0;
    } catch {
      return false;
    }
  },

  async listSignups(userId) {
    const sql = getSql();
    if (!sql) return [];
    // Scope through the links this user owns: fetch their codes first,
    // then only signups carrying one of those codes. A signup with a
    // NULL link_code belongs to no account, so it is never listed to
    // anyone — `= any(...)` never matches NULL.
    // Throw on error: see listLinks above. A failed read must surface as
    // an error, never as a fake-empty list.
    const linkRows = (await sql`
      select code from links where user_id = ${userId}
    `) as { code: string }[];
    const codes = linkRows.map((r) => r.code);
    if (codes.length === 0) return [];
    const rows = (await sql`
      select * from signups
      where link_code = any(${codes})
      order by created_at desc
    `) as SignupRow[];
    return rows.map(toSignupRecord);
  },

  async getUserSettings(userId) {
    const sql = getSql();
    if (!sql) return { ...DEFAULT_SETTINGS };
    // Throw on error, never fake the defaults for a real account.
    const rows = (await sql`
      select * from settings where user_id = ${userId}
    `) as SettingsRow[];
    return toUserSettings(rows[0] ?? null);
  },

  async saveUserSettings(userId, settings) {
    const sql = getSql();
    if (!sql) throw new Error("Neon is not configured.");
    let rows: SettingsRow[];
    try {
      rows = (await sql`
        insert into settings (user_id, subdomain, email_ping, slack_ping, updated_at)
        values (
          ${userId},
          ${settings.subdomain.trim().toLowerCase()},
          ${settings.emailPing},
          ${settings.slackPing},
          ${new Date().toISOString()}
        )
        on conflict (user_id) do update set
          subdomain = excluded.subdomain,
          email_ping = excluded.email_ping,
          slack_ping = excluded.slack_ping,
          updated_at = excluded.updated_at
        returning *
      `) as SettingsRow[];
    } catch (error) {
      throw new Error(
        error instanceof Error ? error.message : "Could not save settings."
      );
    }
    if (rows.length === 0) throw new Error("Could not save settings.");
    return toUserSettings(rows[0]);
  },
};

/* ------------------------------------------------------------------ */
/* In-memory backend (DEV ONLY)                                        */
/*                                                                     */
/* Seeded once per user with honest demo data: the same five sample    */
/* posts shown on the landing page, so the dashboard is useful before  */
/* Neon is connected. Every demo row is labelled demo in the UI.   */
/* Each user gets their OWN copy of the demo data, seeded on first     */
/* access, so dev behaviour matches production isolation: one user     */
/* creating or deleting a link never touches another user's data.      */
/* Unknown (NULL-code) signups are recorded in a shared bucket that    */
/* listSignups never returns, mirroring the Neon backend.          */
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

/** The active store: Neon when configured, otherwise the dev-only in-memory store. */
export function getStore(): Store {
  return isNeonConfigured() ? neonStore : memoryStore;
}

/** True while the dashboard is running on demo data (DATABASE_URL not set). */
export function isDemoMode(): boolean {
  return !isNeonConfigured();
}
