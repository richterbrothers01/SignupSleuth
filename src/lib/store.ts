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
 * SQL for the Supabase tables (run in the Supabase SQL editor):
 *
 *   create table if not exists links (
 *     id uuid primary key default gen_random_uuid(),
 *     code text not null unique,
 *     destination text not null,
 *     name text not null default '',
 *     channel text not null default 'Other',
 *     created_at timestamptz not null default now()
 *   );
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
 *   create index if not exists links_code_idx on links (code);
 *   create index if not exists signups_link_code_idx on signups (link_code);
 *   create index if not exists clicks_link_code_idx on clicks (link_code);
 *
 * Clicks are stored as one row per click in `clicks` so the count is real
 * and auditable; signups are one row per signup in `signups`. A signup with
 * link_code NULL is an unknown signup: it came through the "where did you
 * hear about us" field with no traceable link, and it is shown as Unknown,
 * never hidden.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  Channel,
  LinkRecord,
  SignupRecord,
  SignupSource,
} from "./types";

export type { Channel, LinkRecord, SignupRecord, SignupSource } from "./types";

export interface CreateLinkInput {
  destination: string;
  name?: string;
  channel?: Channel;
}

export interface Store {
  createLink(input: CreateLinkInput): Promise<LinkRecord>;
  listLinks(): Promise<LinkRecord[]>;
  getLinkByCode(code: string): Promise<LinkRecord | null>;
  deleteLink(code: string): Promise<boolean>;
  recordClick(code: string): Promise<void>;
  recordSignup(
    code: string | null,
    source: SignupSource
  ): Promise<SignupRecord>;
  listSignups(): Promise<SignupRecord[]>;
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
  created_at: string;
};

type SignupRow = {
  id: string;
  link_code: string | null;
  source: string;
  created_at: string;
};

function toLinkRecord(row: LinkRow, clicks: number): LinkRecord {
  return {
    id: row.id,
    code: row.code,
    destination: row.destination,
    name: row.name,
    channel: (row.channel || "Other") as Channel,
    clicks,
    created_at: row.created_at,
  };
}

function toSignupRecord(row: SignupRow): SignupRecord {
  return {
    id: row.id,
    link_code: row.link_code,
    source: row.source === "field" ? "field" : "link",
    created_at: row.created_at,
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
  async createLink(input) {
    const client = getSupabase();
    if (!client) throw new Error("Supabase is not configured.");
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
      })
      .select()
      .single();
    if (error || !data) {
      throw new Error(error?.message ?? "Could not create link.");
    }
    return toLinkRecord(data as LinkRow, 0);
  },

  async listLinks() {
    const client = getSupabase();
    if (!client) return [];
    const { data, error } = await client
      .from("links")
      .select("*")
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

  async deleteLink(code) {
    const client = getSupabase();
    if (!client) return false;
    // Delete the link's clicks and signups first, then the link itself,
    // so deleting a link removes its history with it (as the privacy
    // policy promises).
    await client.from("clicks").delete().eq("link_code", code);
    await client.from("signups").delete().eq("link_code", code);
    const { data, error } = await client
      .from("links")
      .delete()
      .eq("code", code)
      .select("id");
    if (error) return false;
    return Array.isArray(data) && data.length > 0;
  },

  async recordClick(code) {
    const client = getSupabase();
    if (!client) return;
    await client.from("clicks").insert({ link_code: code });
  },

  async recordSignup(code, source) {
    const client = getSupabase();
    if (!client) throw new Error("Supabase is not configured.");
    const { data, error } = await client
      .from("signups")
      .insert({ link_code: code, source })
      .select()
      .single();
    if (error || !data) {
      throw new Error(error?.message ?? "Could not record signup.");
    }
    return toSignupRecord(data as SignupRow);
  },

  async listSignups() {
    const client = getSupabase();
    if (!client) return [];
    const { data, error } = await client
      .from("signups")
      .select("*")
      .order("created_at", { ascending: false });
    // Throw on error: see listLinks above. A failed read must surface as
    // an error, never as a fake-empty list.
    if (error) throw new Error(error.message);
    if (!data) return [];
    return (data as SignupRow[]).map(toSignupRecord);
  },
};

/* ------------------------------------------------------------------ */
/* In-memory backend (DEV ONLY)                                        */
/*                                                                     */
/* Seeded once per server process with honest demo data: the same five */
/* sample posts shown on the landing page, so the dashboard is useful  */
/* before Supabase is connected. Every demo row is labelled demo in    */
/* the UI. Creating a link, visiting /r/<code>, and watching the click */
/* count rise all work against this store.                             */
/* ------------------------------------------------------------------ */

interface MemoryState {
  links: LinkRecord[];
  signups: SignupRecord[];
  seeded: boolean;
}

const memory: MemoryState = { links: [], signups: [], seeded: false };

function seedMemory(): void {
  if (memory.seeded) return;
  memory.seeded = true;
  const demo = (code: string): string => code;
  const links: LinkRecord[] = [
    {
      id: randomId(),
      code: demo("reel14"),
      destination: "https://example.com/signup",
      name: "Reel 14",
      channel: "Instagram",
      clicks: 84,
      created_at: minutesAgo(60 * 26),
    },
    {
      id: randomId(),
      code: demo("post22"),
      destination: "https://example.com/signup",
      name: "Post 22",
      channel: "X",
      clicks: 61,
      created_at: minutesAgo(60 * 30),
    },
    {
      id: randomId(),
      code: demo("reddit"),
      destination: "https://example.com/signup",
      name: "Reddit thread",
      channel: "Reddit",
      clicks: 47,
      created_at: minutesAgo(60 * 34),
    },
    {
      id: randomId(),
      code: demo("short7"),
      destination: "https://example.com/signup",
      name: "Short 7",
      channel: "YouTube",
      clicks: 39,
      created_at: minutesAgo(60 * 40),
    },
  ];
  memory.links = links;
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
        created_at: minutesAgo(startMin + i * 37),
      });
    }
  };
  addSignups("reel14", "link", 6, 12);
  addSignups("post22", "link", 4, 55);
  addSignups("reddit", "link", 2, 90);
  addSignups("reddit", "field", 1, 130);
  addSignups("short7", "link", 2, 160);
  addSignups(null, "field", 3, 200);
  memory.signups = signups;
}

const memoryStore: Store = {
  async createLink(input) {
    seedMemory();
    let code = randomCode();
    while (memory.links.some((l) => l.code === code)) {
      code = randomCode();
    }
    const link: LinkRecord = {
      id: randomId(),
      code,
      destination: input.destination.trim(),
      name: (input.name ?? "").trim(),
      channel: input.channel ?? "Other",
      clicks: 0,
      created_at: new Date().toISOString(),
    };
    memory.links.unshift(link);
    return link;
  },

  async listLinks() {
    seedMemory();
    return [...memory.links].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  },

  async getLinkByCode(code) {
    seedMemory();
    return memory.links.find((l) => l.code === code) ?? null;
  },

  async deleteLink(code) {
    seedMemory();
    const index = memory.links.findIndex((l) => l.code === code);
    if (index === -1) return false;
    memory.links.splice(index, 1);
    memory.signups = memory.signups.filter((s) => s.link_code !== code);
    return true;
  },

  async recordClick(code) {
    seedMemory();
    const link = memory.links.find((l) => l.code === code);
    if (link) link.clicks += 1;
  },

  async recordSignup(code, source) {
    seedMemory();
    const record: SignupRecord = {
      id: randomId(),
      link_code: code,
      source,
      created_at: new Date().toISOString(),
    };
    memory.signups.unshift(record);
    return record;
  },

  async listSignups() {
    seedMemory();
    return [...memory.signups].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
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
