"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Folder01Icon } from "hugeicons-react";
import CreateLinkCard from "@/components/dashboard/CreateLinkCard";
import CopyButton from "@/components/dashboard/CopyButton";
import { usePageReady } from "@/components/dashboard/page-ready";
import { channelBadgeClass } from "@/components/dashboard/LinksTable";
import { shortUrlFor } from "@/lib/short-link";
import {
  FREE_LINK_LIMIT,
  type GroupRecord,
  type LinkRecord,
  type SignupRecord,
} from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Link Groups: one group = one product / startup, named by the user.
 * Inside a group you create links, one per reel/post, each named after
 * the reel so nothing gets mixed up. Links with no group sit under
 * "Ungrouped" — nothing is lost. Groups themselves are unlimited; the
 * 15-link free limit counts links only, across all groups.
 */
function GroupLinkRow({
  link,
  signups,
  groups,
  onChanged,
}: {
  link: LinkRecord;
  signups: number;
  groups: GroupRecord[];
  onChanged: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [moveError, setMoveError] = useState("");

  const move = async (groupId: string | null) => {
    setMoveError("");
    setBusy(true);
    try {
      const res = await fetch("/api/links", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: link.code, groupId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setMoveError(
          typeof data?.error === "string"
            ? data.error
            : "Could not move the link. Try again."
        );
        return;
      }
      onChanged();
    } catch {
      setMoveError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const deleteLink = async () => {
    setMoveError("");
    setBusy(true);
    try {
      const res = await fetch("/api/links", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: link.code }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setMoveError(
          typeof data?.error === "string"
            ? data.error
            : "Could not delete the link. Try again."
        );
        return;
      }
      onChanged();
    } catch {
      setMoveError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="overflow-hidden rounded-xl border border-white/10 bg-black/30 p-3.5 sm:p-4 md:overflow-visible">
      <div className="flex flex-nowrap items-center justify-between gap-2 md:flex-wrap">
        <div className="flex min-w-0 items-center gap-2 max-md:flex-1 max-md:overflow-hidden">
          <p className="min-w-0 truncate text-sm font-bold max-md:whitespace-nowrap">
            {link.name || "Untitled link"}
          </p>
          <span
            className={cn(
              "shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold",
              channelBadgeClass(link.channel)
            )}
          >
            {link.channel}
          </span>
        </div>
        <div className="flex shrink-0 gap-3 font-mono text-[11px] max-md:whitespace-nowrap sm:gap-4 sm:text-xs">
          <span className="text-white/60">
            <span className="font-bold text-white">{link.clicks}</span> clicks
          </span>
          <span className="text-white/60">
            <span className="font-bold text-primary">{signups}</span> signups
          </span>
        </div>
      </div>
      <div className="mt-2.5 flex flex-nowrap items-center gap-2 md:flex-wrap">
        <span className="min-w-0 flex-1 font-mono text-xs text-primary max-md:truncate max-md:whitespace-nowrap md:break-all" title={shortUrlFor(link.code)}>
          {shortUrlFor(link.code)}
        </span>
        <CopyButton text={shortUrlFor(link.code)} label="Copy link" />
        {confirmDelete ? (
          <span className="inline-flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={deleteLink}
              className="inline-flex shrink-0 items-center rounded-md border border-red-500/50 bg-red-500/15 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-red-300 transition-all duration-200 hover:bg-red-500/25 active:scale-[0.97] disabled:opacity-40"
            >
              {busy ? "Deleting..." : "Confirm delete"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="inline-flex shrink-0 items-center rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-white/70 transition-all duration-200 hover:text-white active:scale-[0.97]"
            >
              Keep
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            aria-label={`Delete link ${link.name || link.code}`}
            className="inline-flex shrink-0 items-center rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-white/50 transition-all duration-200 hover:border-red-500/50 hover:text-red-300 active:scale-[0.97]"
          >
            Delete
          </button>
        )}
      </div>
      <p className="mt-1.5 truncate text-xs text-white/40 max-md:whitespace-nowrap" title={link.destination}>
        Goes to: {link.destination}
      </p>
      <div className="mt-3 flex flex-nowrap items-center gap-2 md:flex-wrap">
        <label
          htmlFor={`move-${link.code}`}
          className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase"
        >
          Move to
        </label>
        <select
          id={`move-${link.code}`}
          value={link.group_id ?? ""}
          disabled={busy}
          onChange={(e) => move(e.target.value === "" ? null : e.target.value)}
          className="rounded-lg border border-white/10 bg-[#171717] px-3 py-2 text-xs font-semibold text-white focus:border-primary/60 focus:outline-none disabled:opacity-40"
        >
          <option value="">Ungrouped</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </div>
      {moveError && (
        <p className="mt-2 text-xs leading-relaxed text-red-300">{moveError}</p>
      )}
    </li>
  );
}

export default function GroupsPage() {
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [links, setLinks] = useState<LinkRecord[]>([]);
  const [signups, setSignups] = useState<SignupRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  const [groupName, setGroupName] = useState("");
  const [groupSite, setGroupSite] = useState("");
  const [groupError, setGroupError] = useState("");
  const [groupBusy, setGroupBusy] = useState(false);
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState<string | null>(null);
  const [deleteGroupBusy, setDeleteGroupBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [groupsRes, linksRes, signupsRes] = await Promise.all([
        fetch("/api/groups"),
        fetch("/api/links"),
        fetch("/api/signups?limit=1000", { signal: AbortSignal.timeout(10_000) }),
      ]);
      if (!groupsRes.ok || !linksRes.ok || !signupsRes.ok) {
        setLoadError("Could not load your groups. Try refreshing.");
        return;
      }
      const groupsData = await groupsRes.json();
      const linksData = await linksRes.json();
      const signupsData = await signupsRes.json();
      setGroups(Array.isArray(groupsData.groups) ? groupsData.groups : []);
      setLinks(Array.isArray(linksData.links) ? linksData.links : []);
      setSignups(Array.isArray(signupsData.signups) ? signupsData.signups : []);
      setLoadError("");
    } catch {
      setLoadError("Could not load your groups. Try refreshing.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Shell owns the only skeleton; reveal this page when data lands.
  usePageReady(!loading);

  // Keep a group selected: first group by default, and never point at a
  // group that was just deleted.
  useEffect(() => {
    if (groups.length === 0) {
      if (selectedGroupId !== null) setSelectedGroupId(null);
      return;
    }
    if (!selectedGroupId || !groups.some((g) => g.id === selectedGroupId)) {
      setSelectedGroupId(groups[0].id);
    }
  }, [groups, selectedGroupId]);

  const signupCountByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of signups) {
      if (!s.link_code) continue;
      map.set(s.link_code, (map.get(s.link_code) ?? 0) + 1);
    }
    return map;
  }, [signups]);

  const selectedGroup =
    groups.find((g) => g.id === selectedGroupId) ?? null;
  const selectedLinks = useMemo(
    () =>
      selectedGroup
        ? links.filter((l) => l.group_id === selectedGroup.id)
        : [],
    [links, selectedGroup]
  );
  const ungroupedLinks = useMemo(
    () => links.filter((l) => !l.group_id),
    [links]
  );

  const createGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setGroupError("");
    if (!groupName.trim()) {
      setGroupError("Give the group a name, like the name of your product.");
      return;
    }
    setGroupBusy(true);
    try {
      const res = await fetch("/api/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: groupName.trim(),
          site: groupSite.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setGroupError(
          typeof data?.error === "string"
            ? data.error
            : "Could not create the group. Try again."
        );
        return;
      }
      setGroupName("");
      setGroupSite("");
      await refresh();
      if (data?.group?.id) setSelectedGroupId(data.group.id as string);
    } catch {
      setGroupError("Could not reach the server. Check your connection and try again.");
    } finally {
      setGroupBusy(false);
    }
  };

  const deleteGroup = async (id: string) => {
    setGroupError("");
    setDeleteGroupBusy(true);
    try {
      const res = await fetch("/api/groups", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setGroupError(
          typeof data?.error === "string"
            ? data.error
            : "Could not delete the group. Try again."
        );
        return;
      }
      setConfirmDeleteGroupId(null);
      await refresh();
    } catch {
      setGroupError("Could not reach the server. Check your connection and try again.");
    } finally {
      setDeleteGroupBusy(false);
    }
  };

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Link Groups
        </h1>
        <p className="mt-1 text-sm text-white/50">
          One group per product. Inside a group, one link per post, named
          after the reel — so nothing gets mixed up.
        </p>
        <p className="mt-2 font-mono text-xs text-white/40">
          {groups.length} {groups.length === 1 ? "group" : "groups"} ·{" "}
          {links.length} of {FREE_LINK_LIMIT} links used · groups are free
          and unlimited
        </p>
      </div>

      {loadError && (
        <p className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
          {loadError}
        </p>
      )}

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        aria-label="Create a group"
        className="mb-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6"
      >
        <h2 className="text-lg font-bold tracking-tight">Create a group</h2>
        <p className="mt-1 text-xs leading-relaxed text-white/50">
          Name it after your product, like “startup1”. The site is the page
          your links in this group will point to by default.
        </p>
        <form onSubmit={createGroup} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1.5">
            <span className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
              Group name
            </span>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="startup1"
              maxLength={80}
              className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-white/30 focus:border-primary/60 focus:outline-none"
            />
          </label>
          <label className="flex flex-1 flex-col gap-1.5">
            <span className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
              Site (optional)
            </span>
            <input
              type="url"
              value={groupSite}
              onChange={(e) => setGroupSite(e.target.value)}
              placeholder="https://yoursite.com/signup"
              inputMode="url"
              autoComplete="off"
              className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-white/30 focus:border-primary/60 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={groupBusy}
            className="rounded-lg bg-primary px-6 py-3.5 font-mono text-xs font-bold tracking-widest text-[#101010] uppercase transition-all duration-200 hover:bg-primary/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {groupBusy ? "Creating..." : "Create group"}
          </button>
        </form>
        {groupError && (
          <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
            {groupError}
          </p>
        )}
      </motion.section>

      {loading ? null : groups.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-white/50">
          No groups yet. Create your first group above, then make links
          inside it.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((group, i) => {
            const groupLinks = links.filter((l) => l.group_id === group.id);
            const groupClicks = groupLinks.reduce((s, l) => s + l.clicks, 0);
            const groupSignups = groupLinks.reduce(
              (s, l) => s + (signupCountByCode.get(l.code) ?? 0),
              0
            );
            const isSelected = selectedGroup?.id === group.id;
            return (
              <motion.button
                key={group.id}
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.25,
                  delay: Math.min(i * 0.05, 0.2),
                  ease: "easeOut",
                }}
                onClick={() => setSelectedGroupId(group.id)}
                aria-pressed={isSelected}
                className={cn(
                  "rounded-2xl border p-5 text-left backdrop-blur-sm transition-all duration-200 active:scale-[0.98]",
                  isSelected
                    ? "border-primary/50 bg-primary/5"
                    : "border-white/10 bg-white/[0.03] hover:border-white/25"
                )}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <Folder01Icon className="h-5 w-5 shrink-0 text-primary" />
                    <span className="min-w-0 truncate text-base font-bold max-md:whitespace-nowrap">
                      {group.name}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-xs text-white/50">
                    {group.linkCount} {group.linkCount === 1 ? "link" : "links"}
                  </span>
                </span>
                {group.site && (
                  <span className="mt-2 block truncate text-xs text-white/40 max-md:whitespace-nowrap">
                    {group.site}
                  </span>
                )}
                <span className="mt-3 flex gap-4 font-mono text-xs text-white/60">
                  <span>
                    <span className="font-bold text-white">{groupClicks}</span>{" "}
                    clicks
                  </span>
                  <span>
                    <span className="font-bold text-primary">{groupSignups}</span>{" "}
                    signups
                  </span>
                </span>
              </motion.button>
            );
          })}
        </div>
      )}

      {selectedGroup && (
        <motion.section
          key={selectedGroup.id}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          aria-label={`Links in ${selectedGroup.name}`}
          className="mt-4 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight">
                {selectedGroup.name}
              </h2>
              <p className="mt-1 text-xs text-white/50">
                {selectedLinks.length}{" "}
                {selectedLinks.length === 1 ? "link" : "links"} in this group
                {selectedGroup.site
                  ? ` · links point to ${selectedGroup.site} by default`
                  : ""}
              </p>
            </div>
            {confirmDeleteGroupId === selectedGroup.id ? (
              <span className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={deleteGroupBusy}
                  onClick={() => deleteGroup(selectedGroup.id)}
                  className="inline-flex items-center rounded-md border border-red-500/50 bg-red-500/15 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-red-300 transition-all duration-200 hover:bg-red-500/25 active:scale-[0.97] disabled:opacity-40"
                >
                  {deleteGroupBusy ? "Deleting..." : "Confirm delete group"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteGroupId(null)}
                  className="inline-flex items-center rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-white/70 transition-all duration-200 hover:text-white active:scale-[0.97]"
                >
                  Keep
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteGroupId(selectedGroup.id)}
                className="inline-flex items-center rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-white/50 transition-all duration-200 hover:border-red-500/50 hover:text-red-300 active:scale-[0.97]"
              >
                Delete group
              </button>
            )}
          </div>
          <p className="text-xs leading-relaxed text-white/40">
            Deleting a group never deletes its links — they move back to
            Ungrouped.
          </p>

          <div className="hidden md:block">
          <CreateLinkCard
            key={selectedGroup.id}
            linksUsed={links.length}
            onCreated={refresh}
            groupId={selectedGroup.id}
            defaultDestination={selectedGroup.site || undefined}
          />
          </div>

          {selectedLinks.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-white/50">
              No links in this group yet. Create one above, named after the
              reel or post it is for.
            </p>
          ) : (
            <ul className="space-y-3">
              {selectedLinks.map((link) => (
                <GroupLinkRow
                  key={link.id}
                  link={link}
                  signups={signupCountByCode.get(link.code) ?? 0}
                  groups={groups}
                  onChanged={refresh}
                />
              ))}
            </ul>
          )}
        </motion.section>
      )}

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut", delay: 0.05 }}
        aria-label="Ungrouped links"
        className="mt-8"
      >
        <h2 className="text-lg font-bold tracking-tight">Ungrouped</h2>
        <p className="mt-1 text-xs leading-relaxed text-white/50">
          Links with no group. Move any of them into a group below, or
          create links inside a group above.
        </p>
        {ungroupedLinks.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-white/50">
            No ungrouped links.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {ungroupedLinks.map((link) => (
              <GroupLinkRow
                key={link.id}
                link={link}
                signups={signupCountByCode.get(link.code) ?? 0}
                groups={groups}
                onChanged={refresh}
              />
            ))}
          </ul>
        )}
      </motion.section>
    </>
  );
}
