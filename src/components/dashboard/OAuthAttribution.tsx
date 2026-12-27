"use client";

import { useEffect, useRef } from "react";
import { useUser } from "@clerk/nextjs";
import { oauthAttributionDecision } from "@/lib/oauth-attribution";

/**
 * Dogfood OAuth attribution (27 Dec 2026).
 *
 * Email sign-up reports from /signup (finalizeAndGo). Google/Apple
 * sign-up — from the sign-up page OR the sign-in page — leaves the
 * site and returns straight to the dashboard, so nothing reported.
 * This mounts in the dashboard shell (every app page) and reports
 * the stored ss_ref code only when Clerk says the account was just
 * created. Returning users signing in after a short-link click are
 * never counted; their stored code is cleared so it cannot count
 * later either.
 *
 * Dedupe: one attemptId is generated and kept in localStorage until
 * the report succeeds, so reloads/retries reuse it and the server's
 * unique attempt_id index records exactly one signup. A successful
 * report also stamps ss_reported_for with the user id.
 */
export default function OAuthAttribution() {
  const { user, isLoaded } = useUser();
  const handledFor = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded || !user) return;
    if (handledFor.current === user.id) return;
    handledFor.current = user.id;

    let code: string | null = null;
    let reportedFor: string | null = null;
    try {
      code = window.localStorage.getItem("ss_ref");
      reportedFor = window.localStorage.getItem("ss_reported_for");
    } catch {
      return;
    }

    const decision = oauthAttributionDecision({
      code,
      userId: user.id,
      createdAt: user.createdAt ?? null,
      reportedForUserId: reportedFor,
    });

    const clearStored = () => {
      try {
        window.localStorage.removeItem("ss_ref");
        window.localStorage.removeItem("ss_attempt_id");
      } catch {
        // Storage unavailable; nothing else to do.
      }
    };

    if (decision === "ignore") return;
    if (decision === "clear") {
      clearStored();
      return;
    }

    // Brand-new account (Google/Apple, either auth page): report once.
    void (async () => {
      try {
        let attemptId = window.localStorage.getItem("ss_attempt_id");
        if (!attemptId) {
          attemptId =
            window.crypto?.randomUUID?.() ??
            "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
              const r = (Math.random() * 16) | 0;
              return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
            });
          window.localStorage.setItem("ss_attempt_id", attemptId);
        }
        const res = await fetch("/api/signups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, source: "link", attemptId }),
          keepalive: true,
        });
        if (res.ok) {
          window.localStorage.setItem("ss_reported_for", user.id);
          clearStored();
        }
        // On failure keep code + attemptId: the next app page load
        // retries with the same attemptId, so it still counts once.
      } catch {
        // Attribution must never break the dashboard.
      }
    })();
  }, [isLoaded, user]);

  return null;
}
