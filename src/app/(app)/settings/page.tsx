"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useUser, useReverification } from "@clerk/nextjs";
import { isReverificationCancelledError } from "@clerk/nextjs/errors";
import { requestLogout } from "@/components/LogoutWarning";
import SettingsCard from "@/components/dashboard/SettingsCard";
import { usePageReady } from "@/components/dashboard/page-ready";
import { isClerkConfigured, clerkErrorMessage } from "@/lib/clerk";

function SettingsContent() {
  const { user, isLoaded } = useUser();
  // Clerk requires fresh verification before deleting an account when
  // the session is old. Wrapping user.delete() makes Clerk show its
  // verification modal and automatically retry the delete after the
  // user verifies, instead of failing with "additional verification".
  const deleteClerkUser = useReverification(() =>
    user ? user.delete() : Promise.resolve(undefined)
  );
  const [name, setName] = useState("");
  const [nameNote, setNameNote] = useState("");
  const [nameBusy, setNameBusy] = useState(false);
  const [deleteStep, setDeleteStep] = useState<"idle" | "confirm" | "deleting">("idle");
  const [deleteText, setDeleteText] = useState("");
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    if (isLoaded && user) {
      setName(user.firstName ?? "");
    }
  }, [isLoaded, user]);

  // Reveal immediately; Clerk data fills in when loaded. Gating on
  // isLoaded trapped this page behind the skeleton (ready race).
  usePageReady(true);

  if (!isLoaded) {
    return null;
  }

  if (!user) {
    return (
      <p className="text-sm text-white/50">
        You are not signed in. Go to the login page to sign in.
      </p>
    );
  }

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameNote("");
    const next = name.trim();
    if (!next) {
      setNameNote("Type a name first.");
      return;
    }
    setNameBusy(true);
    try {
      await user.update({ firstName: next });
      setNameNote("Name saved.");
    } catch (err) {
      setNameNote(clerkErrorMessage(err));
    } finally {
      setNameBusy(false);
    }
  };

  const deleteAccount = async () => {
    setDeleteError("");
    setDeleteStep("deleting");
    // Delete the SignupSleuth data (links + signups) first, while the
    // Clerk session still exists to authenticate the request. Only if
    // that succeeds do we delete the Clerk user; if it fails, nothing
    // is deleted and the user can retry.
    let dataDeleted = false;
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setDeleteStep("confirm");
        setDeleteError(
          typeof data?.error === "string"
            ? `${data.error} Your account was not deleted.`
            : "Could not delete your links and signups, so your account was not deleted. Try again."
        );
        return;
      }
      dataDeleted = true;
      await deleteClerkUser();
      // Hard navigation to the landing page. A soft router.push("/")
      // keeps stale signed-in state alive, the proxy then bounces "/"
      // to /dashboard, and the dashboard errors because the account
      // and its data are gone. ?home=1 also stops that bounce if a
      // session cookie lingers for a moment.
      window.location.assign("/?home=1");
    } catch (err) {
      setDeleteStep("confirm");
      if (isReverificationCancelledError(err)) {
        setDeleteError(
          "Verification was cancelled, so your sign-in still exists. Your links and signups are already deleted. Tap delete again and finish the verification to remove your account for good."
        );
        return;
      }
      setDeleteError(
        dataDeleted
          ? `${clerkErrorMessage(err)} Your links and signups are deleted, but your sign-in still exists. Try again to finish deleting your account.`
          : "Could not reach the server, so your account was not deleted. Check your connection and try again."
      );
    }
  };

  const email = user.primaryEmailAddress?.emailAddress ?? "";

  return (
    <div className="space-y-4">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        aria-label="Account"
        className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-6"
      >
        <h2 className="text-lg font-bold tracking-tight">Account</h2>
        <p className="mt-1 text-xs leading-relaxed text-white/50">
          Signed in as {email || user.username || "your account"}.
        </p>

        <form onSubmit={saveName} className="mt-5 flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="font-mono text-[10px] font-bold tracking-widest text-white/40 uppercase">
              Your name
            </span>
            <span className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                maxLength={64}
                autoComplete="off"
                className="w-full min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-white/30 focus:border-primary/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={nameBusy}
                className="shrink-0 rounded-lg bg-primary px-5 py-3 font-mono text-xs font-bold tracking-widest text-[#101010] uppercase transition-all duration-200 hover:bg-primary/90 active:scale-[0.98] disabled:opacity-40"
              >
                {nameBusy ? "Saving..." : "Save name"}
              </button>
            </span>
          </label>
          {nameNote && (
            <p className="text-xs leading-relaxed text-white/60">{nameNote}</p>
          )}
        </form>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
          <span className="text-sm font-semibold">Log out</span>
          <span className="flex-1 text-xs leading-relaxed text-white/50">
            Sign out of this account on this device.
          </span>
          <button
              type="button"
              onClick={requestLogout}
              className="rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 font-mono text-xs font-bold tracking-widest text-white uppercase transition-all duration-200 hover:border-white/25 hover:text-white active:scale-[0.98]"
            >
              Log out
          </button>
        </div>
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut", delay: 0.05 }}
        aria-label="Delete account"
        className="rounded-2xl border border-red-500/30 bg-red-500/5 p-5 backdrop-blur-sm sm:p-6"
      >
        <h2 className="text-lg font-bold tracking-tight text-red-300">
          Delete account
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-white/50">
          This deletes your SignupSleuth account for good. Your links and
          their signups go with it. This cannot be undone.
        </p>

        {deleteStep === "idle" && (
          <button
            type="button"
            onClick={() => setDeleteStep("confirm")}
            className="mt-4 rounded-lg border border-red-500/50 bg-red-500/15 px-4 py-2.5 font-mono text-xs font-bold tracking-widest text-red-300 uppercase transition-all duration-200 hover:bg-red-500/25 active:scale-[0.98]"
          >
            Delete account
          </button>
        )}

        {deleteStep !== "idle" && (
          <div className="mt-4 flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs leading-relaxed text-white/60">
                To confirm, type <span className="font-mono font-bold text-red-300">DELETE</span> below.
              </span>
              <input
                type="text"
                value={deleteText}
                onChange={(e) => setDeleteText(e.target.value)}
                placeholder="DELETE"
                autoComplete="off"
                disabled={deleteStep === "deleting"}
                className="w-full rounded-lg border border-red-500/40 bg-white/5 px-4 py-3 font-mono text-sm text-white placeholder:text-white/30 focus:border-red-400/60 focus:outline-none disabled:opacity-40"
              />
            </label>
            {deleteError && (
              <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-300">
                {deleteError}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={deleteText.trim() !== "DELETE" || deleteStep === "deleting"}
                onClick={deleteAccount}
                className="rounded-lg bg-red-500 px-5 py-3 font-mono text-xs font-bold tracking-widest text-white uppercase transition-all duration-200 hover:bg-red-500/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {deleteStep === "deleting" ? "Deleting..." : "Yes, delete my account"}
              </button>
              <button
                type="button"
                disabled={deleteStep === "deleting"}
                onClick={() => {
                  setDeleteStep("idle");
                  setDeleteText("");
                  setDeleteError("");
                }}
                className="rounded-lg border border-white/10 bg-white/5 px-5 py-3 font-mono text-xs font-bold tracking-widest text-white uppercase transition-all duration-200 hover:text-white active:scale-[0.98] disabled:opacity-40"
              >
                Keep my account
              </button>
            </div>
          </div>
        )}
      </motion.section>

      <SettingsCard />
    </div>
  );
}

export default function SettingsPage() {
  usePageReady(true);
  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Settings</h1>
        <p className="mt-1 text-sm text-white/50">
          Your account, your links, your domain, your pings.
        </p>
      </div>
      {isClerkConfigured ? (
        <SettingsContent />
      ) : (
        <p className="text-sm text-white/50">
          Sign-in is not connected, so account settings are not available.
        </p>
      )}
    </>
  );
}
