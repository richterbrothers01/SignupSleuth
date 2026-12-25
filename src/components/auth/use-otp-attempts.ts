"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * OTP attempt limit: at most 10 verify tries per minute.
 *
 * Attempts and the lock expiry persist in sessionStorage, so refreshing
 * the page does not reset the limit. When the limit is hit, `locked`
 * is true and `secondsLeft` counts down live (59, 58, 57, …) from the
 * moment the oldest attempt in the window ages out; at zero the lock
 * clears and the verify button re-enables.
 *
 * This is a client-side guard on top of Clerk's own server-side rate
 * limits, which still apply independently. Clerk usually exhausts a
 * code after about 3 wrong tries; callers then use `lockFor(30)` so
 * the user sees one 30-second countdown before a fresh code is sent.
 */

const MAX_TRIES = 10;
const WINDOW_MS = 60_000;

interface StoredState {
  attempts: number[];
  lockedUntil: number;
}

function load(key: string): StoredState {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return { attempts: [], lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    return {
      attempts: Array.isArray(parsed.attempts)
        ? parsed.attempts.filter((n) => typeof n === "number")
        : [],
      lockedUntil:
        typeof parsed.lockedUntil === "number" ? parsed.lockedUntil : 0,
    };
  } catch {
    return { attempts: [], lockedUntil: 0 };
  }
}

function save(key: string, state: StoredState) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Storage unavailable; the in-memory state still applies.
  }
}

export function useOtpAttempts(storageKey: string, onUnlock?: () => void) {
  const onUnlockRef = useRef(onUnlock);
  onUnlockRef.current = onUnlock;
  const wasLockedRef = useRef(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const stateRef = useRef<StoredState>({ attempts: [], lockedUntil: 0 });
  const hydratedRef = useRef(false);

  const tick = useCallback(() => {
    const now = Date.now();
    const state = stateRef.current;
    state.attempts = state.attempts.filter((t) => now - t < WINDOW_MS);
    if (state.lockedUntil > now) {
      wasLockedRef.current = true;
      setSecondsLeft(Math.ceil((state.lockedUntil - now) / 1000));
    } else {
      if (state.lockedUntil !== 0) {
        // Lock expired: clear ALL attempts, not just aged-out ones.
        // Attempts were spread over the minute, so ageing alone left
        // 9 in the window and the next try re-locked instantly.
        state.lockedUntil = 0;
        state.attempts = [];
        save(storageKey, state);
        if (wasLockedRef.current) {
          wasLockedRef.current = false;
          // Clerk's verification is likely exhausted server-side after
          // 10 wrong tries; let the caller prepare a fresh code so
          // retrying actually works.
          onUnlockRef.current?.();
        }
      }
      setSecondsLeft(0);
    }
  }, [storageKey]);

  // Hydrate from sessionStorage once, on mount.
  useEffect(() => {
    stateRef.current = load(storageKey);
    hydratedRef.current = true;
    tick();
  }, [storageKey, tick]);

  // Live countdown while locked.
  const lockedNow = secondsLeft > 0;
  useEffect(() => {
    if (!lockedNow) return;
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [lockedNow, tick]);

  /**
   * Call before each verify attempt. Returns true when the attempt may
   * proceed (and records it); false when locked — the countdown state
   * is updated so the UI can show "Try again after N seconds".
   */
  const recordAttempt = useCallback((): boolean => {
    if (!hydratedRef.current) {
      stateRef.current = load(storageKey);
      hydratedRef.current = true;
    }
    const now = Date.now();
    const state = stateRef.current;
    state.attempts = state.attempts.filter((t) => now - t < WINDOW_MS);
    if (state.lockedUntil > now || state.attempts.length >= MAX_TRIES) {
      // Lock until the oldest attempt in the window ages out (at most
      // one minute from when the limit was hit).
      const oldest = state.attempts[0] ?? now;
      state.lockedUntil = Math.max(state.lockedUntil, oldest + WINDOW_MS);
      save(storageKey, state);
      tick();
      return false;
    }
    state.attempts.push(now);
    // The 10th try is allowed; the lock starts if an 11th is attempted
    // inside the same minute.
    save(storageKey, state);
    return true;
  }, [storageKey, tick]);

  /**
   * Lock verification for a fixed number of seconds. Used when Clerk
   * exhausts a code after about 3 wrong tries: one live countdown is
   * shown, input/button stay disabled, and on expiry `onUnlock` sends
   * a fresh code and clears the boxes.
   */
  const lockFor = useCallback(
    (seconds: number) => {
      if (!hydratedRef.current) {
        stateRef.current = load(storageKey);
        hydratedRef.current = true;
      }
      const state = stateRef.current;
      state.lockedUntil = Math.max(
        state.lockedUntil,
        Date.now() + seconds * 1000
      );
      save(storageKey, state);
      tick();
    },
    [storageKey, tick]
  );

  /** Clear attempts after a successful verification. */
  const resetAttempts = useCallback(() => {
    stateRef.current = { attempts: [], lockedUntil: 0 };
    save(storageKey, stateRef.current);
    setSecondsLeft(0);
  }, [storageKey]);

  return {
    locked: secondsLeft > 0,
    secondsLeft,
    recordAttempt,
    lockFor,
    resetAttempts,
    lockMessage:
      secondsLeft > 0
        ? `Too many tries. Try again after ${secondsLeft} second${secondsLeft === 1 ? "" : "s"}.`
        : "",
  };
}
