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
 *   -- Dedupe (26 Dec 2026): one row per snippet attempt. The partial
 *   -- unique index makes a retried/double-fired report a no-op instead
 *   -- of a second signup. RUN THIS in the Neon SQL editor; until it
 *   -- exists, recordSignup catches the missing-index error, logs it,
 *   -- and falls back to a plain insert (no dedupe, no crash). If index
 *   -- creation fails on duplicate attempt_ids already in the table,
 *   -- delete the duplicate rows first, then re-run.
 *   create unique index if not exists signups_attempt_id_uidx
 *     on signups (attempt_id) where attempt_id is not null;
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
import { logStructured } from "./api-log.ts";
import type {
  Channel,
  GroupRecord,
  LinkRecord,
  SignupRecord,
  SignupSource,
} from "./types.ts";

export type {
  Channel,
  GroupRecord,
  LinkRecord,
  SignupRecord,
  SignupSource,
} from "./types.ts";

export interface CreateLinkInput {
  destination: string;
  name?: string;
  channel?: Channel;
  /** The group (product) to put the link in. Null/undefined = Ungrouped. */
  groupId?: string | null;
  angle?: string;
  format?: string;
}

export interface SignupExtra {
  lagMs?: number | null;
  selfReport?: string | null;
  siteHost?: string | null;
}

export interface ActivationRecord {
  id: string;
  link_code: string;
  event_name: string;
  created_at: string;
}

export interface BioLinkRecord {
  id: string;
  slug: string;
  mode: "latest" | "rotate";
  group_id: string | null;
  created_at: string;
}

export interface CompetitorRecord {
  id: string;
  name: string;
  url: string;
  created_at: string;
}

export interface CompetitorSnapshotRecord {
  id: string;
  competitor_id: string;
  status: string;
  http_status: number | null;
  title: string;
  signup_url: string | null;
  checked_at: string;
}

export interface LinkHealthRecord {
  code: string;
  status: string;
  http_status: number | null;
  checked_at: string;
  consecutive_failures: number;
  last_ok_at: string | null;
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
  /** Webhook POSTed on link-down transitions + weekly report (29 Dec). */
  alertWebhookUrl: string;
  weeklyReport: boolean;
}

export const DEFAULT_SETTINGS: UserSettings = {
  subdomain: "",
  emailPing: false,
  slackPing: false,
  alertWebhookUrl: "",
  weeklyReport: false,
};

export class LinkLimitError extends Error {
  constructor() { super("Link limit reached."); this.name = "LinkLimitError"; }
}


export interface Store {
  createLink(input: CreateLinkInput, userId: string, limit?: number): Promise<LinkRecord>;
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
    attemptId?: string | null,
    extra?: SignupExtra
  ): Promise<SignupRecord>;
  recordActivation(
    code: string,
    eventName: string,
    attemptId?: string | null
  ): Promise<ActivationRecord>;
  listActivations(userId: string): Promise<ActivationRecord[]>;
  createBioLink(
    userId: string,
    slug: string,
    mode: "latest" | "rotate",
    groupId: string | null
  ): Promise<BioLinkRecord>;
  listBioLinks(userId: string): Promise<BioLinkRecord[]>;
  deleteBioLink(id: string, userId: string): Promise<boolean>;
  /** Public lookup for /bio/[slug]; returns owner scope for link pick. */
  getBioLinkBySlug(
    slug: string
  ): Promise<{ bio: BioLinkRecord; userId: string } | null>;
  createCompetitor(
    userId: string,
    name: string,
    url: string
  ): Promise<CompetitorRecord>;
  listCompetitors(userId: string): Promise<CompetitorRecord[]>;
  deleteCompetitor(id: string, userId: string): Promise<boolean>;
  saveCompetitorSnapshot(
    competitorId: string,
    snap: Omit<CompetitorSnapshotRecord, "id" | "competitor_id" | "checked_at">
  ): Promise<void>;
  listCompetitorSnapshots(
    userId: string
  ): Promise<CompetitorSnapshotRecord[]>;
  saveLinkHealth(
    code: string,
    status: string,
    httpStatus: number | null
  ): Promise<LinkHealthRecord>;
  listLinkHealth(userId: string): Promise<LinkHealthRecord[]>;
  /** Distinct owners, for the cron sweep only. */
  listAllUserIds(): Promise<string[]>;
  /**
   * Delete the signup recorded for one snippet attempt (code + attemptId
   * must BOTH match). Idempotent: false when nothing matched. Only ever
   * deletes rows carrying that attempt id — never by code alone.
   */
  retractSignup(code: string, attemptId: string): Promise<boolean>;
  /**
   * Newest first. Optional limit/offset page the result; without them
   * the full list is returned (internal callers only — the API route
   * always passes a bounded limit).
   */
  listSignups(
    userId: string,
    page?: { limit: number; offset: number }
  ): Promise<SignupRecord[]>;
  /** Total signups across the user's links, for pagination headers. */
  countSignups(userId: string): Promise<number>;
  /**
   * Account deletion: wipe every row this user owns — signups and
   * clicks on their link codes, their links, groups, and settings.
   * Unknown (NULL-code) signups belong to no account and are untouched.
   */
  deleteAllUserData(userId: string): Promise<void>;
  getUserSettings(userId: string): Promise<UserSettings>;
  saveUserSettings(
    userId: string,
    settings: UserSettings
  ): Promise<UserSettings>;
}

/**
 * Short codes are legible on purpose: `{word}-{6 digits}`, all lowercase,
 * e.g. `brave-482913`. People read them out loud and trust them in a bio
 * or a caption, unlike a random jumble of letters and numbers. The words
 * are short, positive, and easy to spell; nothing confusing, nothing rude.
 *
 * 6 digits (26 Dec 2026, up from 4): ~58 words × 900,000 numbers ≈ 52M
 * codes instead of ~0.5M, so guessing/enumerating live codes is ~100x
 * harder while staying readable. Drawn from crypto.getRandomValues,
 * never Math.random.
 *
 * Old codes (e.g. `S6NfzB`, `brave-4821`) keep working: lookups are by
 * exact code string, so existing rows need no migration.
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

/**
 * Snippet attempt ids are UUIDs (crypto.randomUUID in public/snippet.js).
 * The API routes enforce this exact shape server-side: anything else is
 * ignored on record and rejected on retract, so the dedupe/retract key
 * space stays unguessable and bounded.
 */
export const ATTEMPT_ID_RE =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** Uniform integer in [0, bound) from crypto.getRandomValues (rejection-sampled, no modulo bias). */
function randomBelow(bound: number): number {
  const limit = Math.floor(0x1_0000_0000 / bound) * bound;
  const buf = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % bound;
}

/** Exported for tests. New codes only; existing codes are unaffected. */
export function randomCode(): string {
  const word = CODE_WORDS[randomBelow(CODE_WORDS.length)];
  const digits = 100000 + randomBelow(900000);
  return `${word}-${digits}`;
}

function randomId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Constant-time string equality for attempt-id comparison in the
 * in-memory backend, so a retract probe cannot binary-search a valid
 * attemptId by response timing. (The Neon path is an indexed equality
 * lookup in Postgres; there is no application-level compare to make
 * constant-time, and the attemptId is an unguessable UUID either way.)
 */
function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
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
  angle?: string | null;
  format?: string | null;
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
  lag_ms?: number | string | null;
  self_report?: string | null;
  site_host?: string | null;
  created_at: string | Date;
};

type SettingsRow = {
  user_id: string;
  subdomain: string;
  email_ping: boolean;
  slack_ping: boolean;
  alert_webhook_url?: string | null;
  weekly_report?: boolean | null;
};

/**
 * Auto-migration (29 Dec 2026): the 8 insights features need new
 * columns/tables. DDL is idempotent (IF NOT EXISTS everywhere) and
 * runs once per isolate, lazily, so deploying the code is the whole
 * migration — no manual Neon SQL step to forget. If DDL fails the
 * core tracker keeps working on the old schema and only the new
 * fields degrade (logged, never silent).
 */
let schemaReady: Promise<boolean> | null = null;
function ensureSchema(sql: Sql): Promise<boolean> {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    try {
      const statements = [
        `alter table links add column if not exists angle text not null default ''`,
        `alter table links add column if not exists format text not null default ''`,
        `alter table signups add column if not exists lag_ms bigint`,
        `alter table signups add column if not exists self_report text`,
        `alter table signups add column if not exists site_host text`,
        `alter table settings add column if not exists alert_webhook_url text not null default ''`,
        `alter table settings add column if not exists weekly_report boolean not null default false`,
        `create table if not exists activations (
           id uuid primary key default gen_random_uuid(),
           link_code text not null,
           event_name text not null default 'activated',
           attempt_id text,
           created_at timestamptz not null default now())`,
        `create index if not exists activations_link_idx on activations (link_code)`,
        `create unique index if not exists activations_attempt_uidx
           on activations (attempt_id) where attempt_id is not null`,
        `create table if not exists bio_links (
           id uuid primary key default gen_random_uuid(),
           user_id text not null,
           slug text not null unique,
           mode text not null default 'latest',
           group_id uuid,
           created_at timestamptz not null default now())`,
        `create index if not exists bio_links_user_idx on bio_links (user_id)`,
        `create table if not exists competitors (
           id uuid primary key default gen_random_uuid(),
           user_id text not null,
           name text not null,
           url text not null,
           created_at timestamptz not null default now())`,
        `create index if not exists competitors_user_idx on competitors (user_id)`,
        `create table if not exists competitor_snapshots (
           id uuid primary key default gen_random_uuid(),
           competitor_id uuid not null references competitors(id) on delete cascade,
           status text not null,
           http_status int,
           title text not null default '',
           signup_url text,
           checked_at timestamptz not null default now())`,
        `create index if not exists competitor_snap_idx
           on competitor_snapshots (competitor_id, checked_at desc)`,
        `create table if not exists link_health (
           code text primary key,
           status text not null,
           http_status int,
           checked_at timestamptz not null default now(),
           consecutive_failures int not null default 0,
           last_ok_at timestamptz)`,
      ];
      for (const stmt of statements) {
        // Fixed literal DDL only — no user input ever reaches this.
        await sql.query(stmt);
      }
      return true;
    } catch (err) {
      logStructured(
        "warn",
        "store.ensureSchema",
        `insights DDL failed, core tracker unaffected: ${err instanceof Error ? err.message : "unknown"}`
      );
      schemaReady = null;
      return false;
    }
  })();
  return schemaReady;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Hosts this user alone points links at. Unknown-source signups
 * (NULL code) carrying one of these hosts are shown to this user —
 * and only then: if two accounts link to the same host, the signup
 * cannot be assigned honestly, so it stays shown to nobody.
 */
async function solelyOwnedHosts(sql: Sql, userId: string): Promise<string[]> {
  try {
    const rows = (await sql`
      select user_id, destination from links
    `) as { user_id: string; destination: string }[];
    const owners = new Map<string, Set<string>>();
    for (const r of rows) {
      const host = hostOf(r.destination);
      if (!host) continue;
      if (!owners.has(host)) owners.set(host, new Set());
      owners.get(host)!.add(r.user_id);
    }
    return [...owners.entries()]
      .filter(([, users]) => users.size === 1 && users.has(userId))
      .map(([host]) => host);
  } catch {
    return [];
  }
}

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
    angle: row.angle ?? "",
    format: row.format ?? "",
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
    lag_ms: row.lag_ms == null ? null : Number(row.lag_ms),
    self_report: row.self_report ?? null,
    site_host: row.site_host ?? null,
    created_at: toIso(row.created_at),
  };
}

function toUserSettings(row: SettingsRow | null): UserSettings {
  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    subdomain: row.subdomain ?? "",
    emailPing: row.email_ping ?? false,
    slackPing: row.slack_ping ?? false,
    alertWebhookUrl: row.alert_webhook_url ?? "",
    weeklyReport: row.weekly_report ?? false,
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
  async createLink(input, userId, limit) {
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
      // Atomic limit enforcement (CodeRabbit CWE-362): advisory lock +
      // count-guarded insert in ONE transaction. Parallel creators for
      // the same user serialize on the lock; the insert statement's
      // snapshot is taken after the lock is held, so its count includes
      // any creator that committed before it. No separate count check
      // in the route can be raced past the free-plan limit.
      const migrated = await ensureSchema(sql);
      const insert = migrated
        ? sql`
        insert into links (code, destination, name, channel, user_id, group_id, angle, format)
        select
          ${code},
          ${input.destination.trim()},
          ${(input.name ?? "").trim()},
          ${input.channel ?? "Other"},
          ${userId},
          ${groupId},
          ${(input.angle ?? "").trim()},
          ${(input.format ?? "").trim()}
        where ${limit ?? null}::int is null
           or (select count(*) from links where user_id = ${userId}) < ${limit ?? null}::int
        returning *
      `
        : sql`
        insert into links (code, destination, name, channel, user_id, group_id)
        select
          ${code},
          ${input.destination.trim()},
          ${(input.name ?? "").trim()},
          ${input.channel ?? "Other"},
          ${userId},
          ${groupId}
        where ${limit ?? null}::int is null
           or (select count(*) from links where user_id = ${userId}) < ${limit ?? null}::int
        returning *
      `;
      rows = (
        limit === undefined
          ? await insert
          : (
              await sql.transaction([
                sql`select pg_advisory_xact_lock(hashtext(${userId}))`,
                insert,
              ])
            )[1]
      ) as LinkRow[];
    } catch (error) {
      throw new Error(
        error instanceof Error ? error.message : "Could not create link."
      );
    }
    if (rows.length === 0) throw new LinkLimitError();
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

  async recordSignup(code, source, attemptId, extra) {
    const sql = getSql();
    if (!sql) throw new Error("Neon is not configured.");
    const migrated = await ensureSchema(sql);
    const lagMs = extra?.lagMs ?? null;
    const selfReport = extra?.selfReport ?? null;
    const siteHost = extra?.siteHost ?? null;
    const plainInsert = async (): Promise<SignupRow[]> =>
      migrated
        ? ((await sql`
        insert into signups (link_code, source, attempt_id, lag_ms, self_report, site_host)
        values (${code}, ${source}, ${attemptId ?? null}, ${lagMs}, ${selfReport}, ${siteHost})
        returning *
      `) as SignupRow[])
        : ((await sql`
        insert into signups (link_code, source, attempt_id)
        values (${code}, ${source}, ${attemptId ?? null})
        returning *
      `) as SignupRow[]);
    let rows: SignupRow[];
    try {
      if (attemptId) {
        // Dedupe: a retried/double-fired snippet report for the same
        // attempt inserts nothing and returns the original row. Needs
        // the partial unique index in the header SQL comment.
        try {
          rows = migrated
            ? ((await sql`
            insert into signups (link_code, source, attempt_id, lag_ms, self_report, site_host)
            values (${code}, ${source}, ${attemptId}, ${lagMs}, ${selfReport}, ${siteHost})
            on conflict (attempt_id) where attempt_id is not null do nothing
            returning *
          `) as SignupRow[])
            : ((await sql`
            insert into signups (link_code, source, attempt_id)
            values (${code}, ${source}, ${attemptId})
            on conflict (attempt_id) where attempt_id is not null do nothing
            returning *
          `) as SignupRow[]);
        } catch (error) {
          // 42P10 = no unique index matches the ON CONFLICT target,
          // i.e. the index has not been created in Neon yet. Fall back
          // to a plain insert (signup still recorded, dedupe inactive)
          // instead of failing every report until the SQL is run.
          const code42P10 =
            (error as { code?: unknown } | null)?.code === "42P10" ||
            (error instanceof Error &&
              /no unique or exclusion constraint matching/i.test(error.message));
          if (!code42P10) throw error;
          logStructured(
            "warn",
            "store.recordSignup",
            "signups_attempt_id_uidx missing; plain insert fallback (run the header SQL)"
          );
          rows = await plainInsert();
        }
        if (rows.length === 0) {
          // Conflict: this attempt was already recorded. Return the
          // original row so the caller sees the same signup.
          const existing = (await sql`
            select * from signups where attempt_id = ${attemptId}
          `) as SignupRow[];
          if (existing.length > 0) return toSignupRecord(existing[0]);
          // Raced with a retract that deleted it: record it fresh.
          rows = await plainInsert();
        }
      } else {
        rows = await plainInsert();
      }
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
    // BOTH must match: a code alone never deletes anything. Indexed
    // equality lookup in Postgres (signups_attempt_idx) — no
    // application-level string compare, so nothing to make
    // constant-time here; the in-memory backend uses timingSafeEqualStr.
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

  async listSignups(userId, page) {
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
    const migrated = await ensureSchema(sql);
    const hosts = migrated ? await solelyOwnedHosts(sql, userId) : [];
    // Known signups by code + unknown signups on solely-owned hosts.
    if (!migrated) {
      const rows = page
        ? ((await sql`
            select * from signups where link_code = any(${codes})
            order by created_at desc limit ${page.limit} offset ${page.offset}
          `) as SignupRow[])
        : ((await sql`
            select * from signups where link_code = any(${codes})
            order by created_at desc
          `) as SignupRow[]);
      return rows.map(toSignupRecord);
    }
    const rows = page
      ? ((await sql`
          select * from signups
          where link_code = any(${codes})
             or (link_code is null and site_host = any(${hosts}))
          order by created_at desc
          limit ${page.limit} offset ${page.offset}
        `) as SignupRow[])
      : ((await sql`
          select * from signups
          where link_code = any(${codes})
             or (link_code is null and site_host = any(${hosts}))
          order by created_at desc
        `) as SignupRow[]);
    return rows.map(toSignupRecord);
  },

  async countSignups(userId) {
    const sql = getSql();
    if (!sql) return 0;
    const migrated = await ensureSchema(sql);
    const hosts = migrated ? await solelyOwnedHosts(sql, userId) : [];
    const rows = migrated
      ? ((await sql`
      select count(*)::int as n from signups
      where link_code in (select code from links where user_id = ${userId})
         or (link_code is null and site_host = any(${hosts}))
    `) as { n: number }[])
      : ((await sql`
      select count(*)::int as n from signups
      where link_code in (select code from links where user_id = ${userId})
    `) as { n: number }[]);
    return rows[0]?.n ?? 0;
  },

  async recordActivation(code, eventName, attemptId) {
    const sql = getSql();
    if (!sql) throw new Error("Neon is not configured.");
    await ensureSchema(sql);
    let rows = (await sql`
      insert into activations (link_code, event_name, attempt_id)
      values (${code}, ${eventName}, ${attemptId ?? null})
      on conflict (attempt_id) where attempt_id is not null do nothing
      returning *
    `) as { id: string; link_code: string; event_name: string; created_at: string | Date }[];
    if (rows.length === 0 && attemptId) {
      rows = (await sql`
        select * from activations where attempt_id = ${attemptId}
      `) as typeof rows;
    }
    if (rows.length === 0) throw new Error("Could not record activation.");
    const r = rows[0];
    return { id: r.id, link_code: r.link_code, event_name: r.event_name, created_at: toIso(r.created_at) };
  },

  async listActivations(userId) {
    const sql = getSql();
    if (!sql) return [];
    if (!(await ensureSchema(sql))) return [];
    const rows = (await sql`
      select * from activations
      where link_code in (select code from links where user_id = ${userId})
      order by created_at desc limit 1000
    `) as { id: string; link_code: string; event_name: string; created_at: string | Date }[];
    return rows.map((r) => ({
      id: r.id, link_code: r.link_code, event_name: r.event_name,
      created_at: toIso(r.created_at),
    }));
  },

  async createBioLink(userId, slug, mode, groupId) {
    const sql = getSql();
    if (!sql) throw new Error("Neon is not configured.");
    await ensureSchema(sql);
    if (groupId) {
      const group = await sql`
        select id from groups where id = ${groupId} and user_id = ${userId}
      `;
      if (group.length === 0) throw new Error("That group does not exist.");
    }
    const rows = (await sql`
      insert into bio_links (user_id, slug, mode, group_id)
      values (${userId}, ${slug}, ${mode}, ${groupId})
      returning *
    `) as { id: string; slug: string; mode: string; group_id: string | null; created_at: string | Date }[];
    const r = rows[0];
    return { id: r.id, slug: r.slug, mode: r.mode === "rotate" ? "rotate" : "latest", group_id: r.group_id, created_at: toIso(r.created_at) };
  },

  async listBioLinks(userId) {
    const sql = getSql();
    if (!sql || !(await ensureSchema(sql))) return [];
    const rows = (await sql`
      select * from bio_links where user_id = ${userId} order by created_at asc
    `) as { id: string; slug: string; mode: string; group_id: string | null; created_at: string | Date }[];
    return rows.map((r) => ({
      id: r.id, slug: r.slug, mode: r.mode === "rotate" ? "rotate" as const : "latest" as const,
      group_id: r.group_id, created_at: toIso(r.created_at),
    }));
  },

  async deleteBioLink(id, userId) {
    const sql = getSql();
    if (!sql || !(await ensureSchema(sql))) return false;
    const rows = await sql`
      delete from bio_links where id = ${id} and user_id = ${userId} returning id
    `;
    return rows.length > 0;
  },

  async getBioLinkBySlug(slug) {
    const sql = getSql();
    if (!sql || !(await ensureSchema(sql))) return null;
    const rows = (await sql`
      select * from bio_links where slug = ${slug}
    `) as { id: string; user_id: string; slug: string; mode: string; group_id: string | null; created_at: string | Date }[];
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      userId: r.user_id,
      bio: { id: r.id, slug: r.slug, mode: r.mode === "rotate" ? "rotate" as const : "latest" as const, group_id: r.group_id, created_at: toIso(r.created_at) },
    };
  },

  async createCompetitor(userId, name, url) {
    const sql = getSql();
    if (!sql) throw new Error("Neon is not configured.");
    await ensureSchema(sql);
    const rows = (await sql`
      insert into competitors (user_id, name, url)
      values (${userId}, ${name}, ${url}) returning *
    `) as { id: string; name: string; url: string; created_at: string | Date }[];
    const r = rows[0];
    return { id: r.id, name: r.name, url: r.url, created_at: toIso(r.created_at) };
  },

  async listCompetitors(userId) {
    const sql = getSql();
    if (!sql || !(await ensureSchema(sql))) return [];
    const rows = (await sql`
      select * from competitors where user_id = ${userId} order by created_at asc
    `) as { id: string; name: string; url: string; created_at: string | Date }[];
    return rows.map((r) => ({ id: r.id, name: r.name, url: r.url, created_at: toIso(r.created_at) }));
  },

  async deleteCompetitor(id, userId) {
    const sql = getSql();
    if (!sql || !(await ensureSchema(sql))) return false;
    const rows = await sql`
      delete from competitors where id = ${id} and user_id = ${userId} returning id
    `;
    return rows.length > 0;
  },

  async saveCompetitorSnapshot(competitorId, snap) {
    const sql = getSql();
    if (!sql || !(await ensureSchema(sql))) return;
    await sql`
      insert into competitor_snapshots (competitor_id, status, http_status, title, signup_url)
      values (${competitorId}, ${snap.status}, ${snap.http_status}, ${snap.title}, ${snap.signup_url})
    `;
  },

  async listCompetitorSnapshots(userId) {
    const sql = getSql();
    if (!sql || !(await ensureSchema(sql))) return [];
    const rows = (await sql`
      select s.* from competitor_snapshots s
      join competitors c on c.id = s.competitor_id
      where c.user_id = ${userId}
      order by s.checked_at desc limit 200
    `) as { id: string; competitor_id: string; status: string; http_status: number | null; title: string; signup_url: string | null; checked_at: string | Date }[];
    return rows.map((r) => ({
      id: r.id, competitor_id: r.competitor_id, status: r.status,
      http_status: r.http_status, title: r.title, signup_url: r.signup_url,
      checked_at: toIso(r.checked_at),
    }));
  },

  async saveLinkHealth(code, status, httpStatus) {
    const sql = getSql();
    if (!sql) throw new Error("Neon is not configured.");
    await ensureSchema(sql);
    const rows = (await sql`
      insert into link_health (code, status, http_status, checked_at, consecutive_failures, last_ok_at)
      values (${code}, ${status}, ${httpStatus}, now(),
              ${status === "down" ? 1 : 0},
              ${status === "up" ? new Date().toISOString() : null})
      on conflict (code) do update set
        status = excluded.status,
        http_status = excluded.http_status,
        checked_at = now(),
        consecutive_failures = case when excluded.status = 'down'
          then link_health.consecutive_failures + 1 else 0 end,
        last_ok_at = case when excluded.status = 'up'
          then now() else link_health.last_ok_at end
      returning *
    `) as { code: string; status: string; http_status: number | null; checked_at: string | Date; consecutive_failures: number; last_ok_at: string | Date | null }[];
    const r = rows[0];
    return {
      code: r.code, status: r.status, http_status: r.http_status,
      checked_at: toIso(r.checked_at),
      consecutive_failures: r.consecutive_failures,
      last_ok_at: r.last_ok_at ? toIso(r.last_ok_at) : null,
    };
  },

  async listLinkHealth(userId) {
    const sql = getSql();
    if (!sql || !(await ensureSchema(sql))) return [];
    const rows = (await sql`
      select h.* from link_health h
      join links l on l.code = h.code
      where l.user_id = ${userId}
    `) as { code: string; status: string; http_status: number | null; checked_at: string | Date; consecutive_failures: number; last_ok_at: string | Date | null }[];
    return rows.map((r) => ({
      code: r.code, status: r.status, http_status: r.http_status,
      checked_at: toIso(r.checked_at),
      consecutive_failures: r.consecutive_failures,
      last_ok_at: r.last_ok_at ? toIso(r.last_ok_at) : null,
    }));
  },

  async listAllUserIds() {
    const sql = getSql();
    if (!sql) return [];
    const rows = (await sql`
      select distinct user_id from links
    `) as { user_id: string }[];
    return rows.map((r) => r.user_id);
  },

  async deleteAllUserData(userId) {
    const sql = getSql();
    if (!sql) throw new Error("Neon is not configured.");
    // Order matters: signups/clicks are scoped through the user's link
    // codes, so they go before the links. Groups after links (the FK
    // is ON DELETE SET NULL, but the links are gone by then anyway).
    // Settings last. Throws on error so the route can answer 500
    // instead of claiming a wipe that did not happen; every statement
    // is idempotent, so a retry after a partial failure is safe.
    await sql`
      delete from signups
      where link_code in (select code from links where user_id = ${userId})
    `;
    await sql`
      delete from clicks
      where link_code in (select code from links where user_id = ${userId})
    `;
    if (await ensureSchema(sql)) {
      await sql`
        delete from activations
        where link_code in (select code from links where user_id = ${userId})`;
      await sql`
        delete from link_health
        where code in (select code from links where user_id = ${userId})`;
      await sql`delete from bio_links where user_id = ${userId}`;
      await sql`delete from competitors where user_id = ${userId}`;
    }
    await sql`delete from links where user_id = ${userId}`;
    await sql`delete from groups where user_id = ${userId}`;
    await sql`delete from settings where user_id = ${userId}`;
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
      const migrated = await ensureSchema(sql);
      rows = migrated
        ? ((await sql`
        insert into settings (user_id, subdomain, email_ping, slack_ping, alert_webhook_url, weekly_report, updated_at)
        values (
          ${userId},
          ${settings.subdomain.trim().toLowerCase()},
          ${settings.emailPing},
          ${settings.slackPing},
          ${settings.alertWebhookUrl.trim()},
          ${settings.weeklyReport},
          ${new Date().toISOString()}
        )
        on conflict (user_id) do update set
          subdomain = excluded.subdomain,
          email_ping = excluded.email_ping,
          slack_ping = excluded.slack_ping,
          alert_webhook_url = excluded.alert_webhook_url,
          weekly_report = excluded.weekly_report,
          updated_at = excluded.updated_at
        returning *
      `) as SettingsRow[])
        : ((await sql`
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
      `) as SettingsRow[]);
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
  activations: ActivationRecord[];
  bioLinks: BioLinkRecord[];
  competitors: CompetitorRecord[];
  snapshots: CompetitorSnapshotRecord[];
  health: Map<string, LinkHealthRecord>;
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
      angle: "Rant",
      format: "Reel",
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
      angle: "Pain point",
      format: "Thread",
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
      angle: "Story",
      format: "Long post",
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
      angle: "Demo",
      format: "Short",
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
        lag_ms: (i + 1) * 42 * 60_000,
        self_report: i === 0 ? "Instagram" : null,
        site_host: "example.com",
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
      activations: [],
      bioLinks: [],
      competitors: [],
      snapshots: [],
      health: new Map(),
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
  async createLink(input, userId, limit) {
    const state = getMemoryUser(userId);
    // No await between count and insert: atomic in JS event loop.
    if (limit !== undefined && state.links.length >= limit) throw new LinkLimitError();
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
      angle: (input.angle ?? "").trim(),
      format: (input.format ?? "").trim(),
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

  async recordSignup(code, source, attemptId, extra) {
    // Dedupe by attemptId, mirroring the Neon unique index: a retried
    // report returns the original row instead of recording twice.
    if (attemptId) {
      for (const state of memoryUsers.values()) {
        const existing = state.signups.find(
          (s) => s.attempt_id !== null && timingSafeEqualStr(s.attempt_id, attemptId)
        );
        if (existing) return existing;
      }
      const existingUnknown = memoryUnknownSignups.find(
        (s) => s.attempt_id !== null && timingSafeEqualStr(s.attempt_id, attemptId)
      );
      if (existingUnknown) return existingUnknown;
    }
    const record: SignupRecord = {
      id: randomId(),
      link_code: code,
      source,
      attempt_id: attemptId ?? null,
      lag_ms: extra?.lagMs ?? null,
      self_report: extra?.selfReport ?? null,
      site_host: extra?.siteHost ?? null,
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
        (s) =>
          !(
            s.link_code === code &&
            s.attempt_id !== null &&
            timingSafeEqualStr(s.attempt_id, attemptId)
          )
      );
      if (state.signups.length !== before) removed = true;
    }
    const beforeUnknown = memoryUnknownSignups.length;
    for (let i = memoryUnknownSignups.length - 1; i >= 0; i--) {
      const s = memoryUnknownSignups[i];
      if (
        s.link_code === code &&
        s.attempt_id !== null &&
        timingSafeEqualStr(s.attempt_id, attemptId)
      ) {
        memoryUnknownSignups.splice(i, 1);
      }
    }
    if (memoryUnknownSignups.length !== beforeUnknown) removed = true;
    return removed;
  },

  async listSignups(userId, page) {
    const state = getMemoryUser(userId);
    const owners = new Map<string, Set<string>>();
    for (const [uid, st] of memoryUsers) {
      for (const l of st.links) {
        const host = hostOf(l.destination);
        if (!host) continue;
        if (!owners.has(host)) owners.set(host, new Set());
        owners.get(host)!.add(uid);
      }
    }
    const myHosts = new Set(
      [...owners.entries()]
        .filter(([, users]) => users.size === 1 && users.has(userId))
        .map(([host]) => host)
    );
    const unknown = memoryUnknownSignups.filter(
      (s) => s.site_host !== null && myHosts.has(s.site_host)
    );
    const sorted = [...state.signups, ...unknown].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
    return page ? sorted.slice(page.offset, page.offset + page.limit) : sorted;
  },

  async countSignups(userId) {
    return (await this.listSignups(userId)).length;
  },

  async recordActivation(code, eventName, attemptId) {
    if (attemptId) {
      for (const state of memoryUsers.values()) {
        const existing = state.activations.find(
          (a) => (a as { attempt_id?: string }).attempt_id === attemptId
        );
        if (existing) return existing;
      }
    }
    const record: ActivationRecord & { attempt_id?: string } = {
      id: randomId(),
      link_code: code,
      event_name: eventName,
      created_at: new Date().toISOString(),
      attempt_id: attemptId ?? undefined,
    };
    const found = findMemoryLink(code);
    if (found) getMemoryUser(found.userId).activations.unshift(record);
    return record;
  },

  async listActivations(userId) {
    return [...getMemoryUser(userId).activations];
  },

  async createBioLink(userId, slug, mode, groupId) {
    for (const state of memoryUsers.values()) {
      if (state.bioLinks.some((b) => b.slug === slug)) {
        throw new Error("That bio slug is taken.");
      }
    }
    const bio: BioLinkRecord = {
      id: randomId(), slug, mode, group_id: groupId,
      created_at: new Date().toISOString(),
    };
    getMemoryUser(userId).bioLinks.push(bio);
    return { ...bio };
  },

  async listBioLinks(userId) {
    return getMemoryUser(userId).bioLinks.map((b) => ({ ...b }));
  },

  async deleteBioLink(id, userId) {
    const state = getMemoryUser(userId);
    const i = state.bioLinks.findIndex((b) => b.id === id);
    if (i === -1) return false;
    state.bioLinks.splice(i, 1);
    return true;
  },

  async getBioLinkBySlug(slug) {
    for (const [userId, state] of memoryUsers) {
      const bio = state.bioLinks.find((b) => b.slug === slug);
      if (bio) return { bio: { ...bio }, userId };
    }
    return null;
  },

  async createCompetitor(userId, name, url) {
    const competitor: CompetitorRecord = {
      id: randomId(), name, url, created_at: new Date().toISOString(),
    };
    getMemoryUser(userId).competitors.push(competitor);
    return { ...competitor };
  },

  async listCompetitors(userId) {
    return getMemoryUser(userId).competitors.map((c) => ({ ...c }));
  },

  async deleteCompetitor(id, userId) {
    const state = getMemoryUser(userId);
    const i = state.competitors.findIndex((c) => c.id === id);
    if (i === -1) return false;
    state.competitors.splice(i, 1);
    state.snapshots = state.snapshots.filter((s) => s.competitor_id !== id);
    return true;
  },

  async saveCompetitorSnapshot(competitorId, snap) {
    for (const state of memoryUsers.values()) {
      if (state.competitors.some((c) => c.id === competitorId)) {
        state.snapshots.unshift({
          id: randomId(), competitor_id: competitorId,
          status: snap.status, http_status: snap.http_status,
          title: snap.title, signup_url: snap.signup_url,
          checked_at: new Date().toISOString(),
        });
        return;
      }
    }
  },

  async listCompetitorSnapshots(userId) {
    return [...getMemoryUser(userId).snapshots];
  },

  async saveLinkHealth(code, status, httpStatus) {
    const found = findMemoryLink(code);
    const state = found ? getMemoryUser(found.userId) : null;
    const prev = state?.health.get(code);
    const record: LinkHealthRecord = {
      code, status, http_status: httpStatus,
      checked_at: new Date().toISOString(),
      consecutive_failures:
        status === "down" ? (prev?.consecutive_failures ?? 0) + 1 : 0,
      last_ok_at:
        status === "up" ? new Date().toISOString() : prev?.last_ok_at ?? null,
    };
    state?.health.set(code, record);
    return { ...record };
  },

  async listLinkHealth(userId) {
    return [...getMemoryUser(userId).health.values()];
  },

  async listAllUserIds() {
    return [...memoryUsers.keys()];
  },

  async deleteAllUserData(userId) {
    // Clicks live on the link rows in this backend, so dropping the
    // whole per-user state wipes signups, clicks, links, groups and
    // settings in one step. Unknown-bucket signups belong to no
    // account and stay, mirroring the Neon backend. Note: a later
    // access re-seeds demo data for this user id (dev-only backend).
    memoryUsers.delete(userId);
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

/**
 * The active store: Neon when configured, otherwise the dev-only
 * in-memory store.
 *
 * Fail closed in production: if DATABASE_URL is missing there, throw
 * loudly instead of silently serving per-isolate demo data as if it
 * were real (signups would vanish on every isolate recycle and users
 * would see fake seeded links). API routes turn the throw into a
 * generic 500; the structured log names the real cause. Development
 * keeps the demo fallback.
 */
export function getStore(): Store {
  if (isNeonConfigured()) return neonStore;
  if (process.env.NODE_ENV === "production") {
    logStructured(
      "error",
      "store.getStore",
      "DATABASE_URL is not set in production; refusing in-memory demo fallback"
    );
    throw new Error("Database is not configured.");
  }
  return memoryStore;
}

/** True while the dashboard is running on demo data (DATABASE_URL not set). */
export function isDemoMode(): boolean {
  return !isNeonConfigured();
}
