"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Rolling-digit OTP input.
 *
 * Each slot is a box with a vertical strip of digits (0-9, repeated) inside
 * it. When a digit is typed, the strip rolls UP through the numbers in
 * between, like a dice rolling or a slot machine: type 4 and you see
 * 0, 1, 2, 3, 4 flash past before it lands on 4. The strip only ever moves
 * up, never down.
 *
 * The parent owns the code string; this component only renders it and
 * reports changes. Entry is strictly sequential: the active box is
 * always the next empty one, boxes cannot be clicked/tapped to choose
 * a position, typing fills and auto-advances, backspace deletes and
 * steps back. It never verifies anything itself: verification
 * happens only when the user taps the form's button. (Auto-verify used
 * to fire here and double-submit with the button, which tripped Clerk's
 * rate limit, so it was deleted.)
 */

const SLOT = 3.5; // rem, matches h-14
const STRIP_REPEATS = 10;
const STRIP = Array.from(
  { length: 10 * STRIP_REPEATS },
  (_, i) => i % 10
);

interface OtpInputProps {
  length?: number;
  value: string;
  onChange: (code: string) => void;
  /** Fired when the user tries to type a letter (or other non-digit). */
  onInvalidInput?: () => void;
  disabled?: boolean;
  autoFocus?: boolean;
}

export default function OtpInput({
  length = 6,
  value,
  onChange,
  onInvalidInput,
  disabled = false,
  autoFocus = false,
}: OtpInputProps) {
  // rolls[i] is the strip position for slot i. It only ever increases, so
  // the strip always rolls up. The digit shown is rolls[i] % 10.
  const [rolls, setRolls] = useState<number[]>(() =>
    Array.from({ length }, () => 0)
  );
  // instant[i] disables the transition for one paint, used when a slot is
  // cleared (or the strip is normalised) so the reset is invisible.
  const [instant, setInstant] = useState<boolean[]>(() =>
    Array.from({ length }, () => false)
  );
  const [focusIndex, setFocusIndex] = useState<number>(-1);

  const rollsRef = useRef<number[]>(rolls);
  const prevValueRef = useRef<string>(value);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  // Focus target queued until after the parent re-renders with the new
  // digit. Focusing synchronously raced React: the next box's onFocus
  // still saw the old activeIndex and bounced focus back to the box
  // just typed in, so the next keypress replaced that digit instead
  // of filling the next box.
  const pendingFocusRef = useRef<number | null>(null);
  const lastKeyRef = useRef<{ i: number; digit: string; at: number } | null>(null);

  const focusSlot = (i: number) => {
    const clamped = Math.max(0, Math.min(length - 1, i));
    inputRefs.current[clamped]?.focus();
  };

  const scheduleFocus = (i: number) => {
    const clamped = Math.max(0, Math.min(length - 1, i));
    pendingFocusRef.current = clamped;
    window.requestAnimationFrame(() => {
      focusSlot(clamped);
      window.setTimeout(() => {
        if (pendingFocusRef.current === clamped) pendingFocusRef.current = null;
      }, 50);
    });
  };

  // The one box the user is "in": next empty slot, or the last slot
  // when the code is full. There is no manual box selection.
  const activeIndex = Math.min(value.length, length - 1);

  // Auto-focus the active box when the OTP step appears, and again
  // when the input re-enables after a verify attempt, so the user
  // never has to tap a box to start typing.
  useEffect(() => {
    if (!autoFocus || disabled) return;
    const id = window.requestAnimationFrame(() => focusSlot(activeIndex));
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus, disabled]);

  // Keep the rolling strips in sync with the code the parent owns.
  useEffect(() => {
    const prev = prevValueRef.current;
    const next = [...rollsRef.current];
    let changed = false;
    const instantNext = [...instant];

    for (let i = 0; i < length; i++) {
      const oldDigit = prev[i] ?? "";
      const newDigit = value[i] ?? "";
      if (oldDigit === newDigit) continue;
      changed = true;
      if (newDigit === "") {
        // Slot cleared: snap the strip back to 0 without animating.
        next[i] = 0;
        instantNext[i] = true;
      } else {
        const digit = Number(newDigit);
        const cur = next[i] % 10;
        let delta = (digit - cur + 10) % 10;
        if (delta === 0) delta = 10;
        const target = next[i] + delta;
        if (target > 90) {
          // Strip nearly used up: snap back to the same digit first,
          // then roll from there on the next paint.
          const base = next[i] % 10;
          next[i] = base;
          instantNext[i] = true;
          window.setTimeout(() => {
            setRolls((p) => {
              const n = [...p];
              n[i] = base + delta;
              return n;
            });
            rollsRef.current[i] = base + delta;
            setInstant((p) => {
              const n = [...p];
              n[i] = false;
              return n;
            });
          }, 60);
        } else {
          next[i] = target;
        }
      }
    }

    prevValueRef.current = value;
    if (changed) {
      rollsRef.current = next;
      setRolls(next);
      setInstant(instantNext);
      // Re-enable transitions right after the instant reset paints.
      window.setTimeout(() => {
        setInstant((p) => (p.some(Boolean) ? p.map(() => false) : p));
      }, 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, length]);

  const setDigit = (i: number, digit: string) => {
    const digits = value.split("");
    while (digits.length < length) digits.push("");
    digits[i] = digit;
    // Drop empty slots at the end so the code stays a clean prefix.
    let end = digits.length;
    while (end > 0 && digits[end - 1] === "") end--;
    onChange(digits.slice(0, end).join(""));
  };

  const handleChange = (i: number, raw: string) => {
    // A letter reaching the input (paste, autocomplete) is rejected with
    // a shake, never silently swallowed.
    if (/[a-zA-Z]/.test(raw)) onInvalidInput?.();
    const cleaned = raw.replace(/\D/g, "");
    // Keydown already handled this exact keypress (some keyboards fire
    // change even after preventDefault): one keypress, one digit.
    const last = lastKeyRef.current;
    if (
      last &&
      last.i === i &&
      Date.now() - last.at < 100 &&
      cleaned.endsWith(last.digit)
    ) {
      return;
    }
    if (cleaned.length === 0) {
      // The user selected and deleted the digit.
      setDigit(i, "");
      return;
    }
    if (cleaned.length > 1 && value[i] === undefined) {
      // Autofill dropped the whole code into one box: spread it.
      const digits = cleaned.slice(0, length - i).split("");
      const next = value.split("");
      while (next.length < length) next.push("");
      digits.forEach((d, j) => { next[i + j] = d; });
      let end = next.length;
      while (end > 0 && next[end - 1] === "") end--;
      onChange(next.slice(0, end).join(""));
      scheduleFocus(i + digits.length);
      return;
    }
    const digit = cleaned.slice(-1);
    setDigit(i, digit);
    if (i < length - 1) scheduleFocus(i + 1);
  };

  const handleKeyDown = (
    i: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    // Letters are not digits: block them and shake, instead of ignoring
    // the keypress and leaving the user wondering why nothing happened.
    if (/^[a-zA-Z]$/.test(e.key)) {
      e.preventDefault();
      onInvalidInput?.();
      return;
    }
    if (/^[0-9]$/.test(e.key)) {
      // Handle the digit here and stop the change event: exactly one
      // digit lands in this box, then focus advances exactly one box
      // after the digit renders.
      e.preventDefault();
      lastKeyRef.current = { i, digit: e.key, at: Date.now() };
      setDigit(i, e.key);
      if (i < length - 1) scheduleFocus(i + 1);
      return;
    }
    if (e.key === "Backspace") {
      e.preventDefault();
      if (value[i]) {
        setDigit(i, "");
      } else if (i > 0) {
        setDigit(i - 1, "");
        scheduleFocus(i - 1);
      }
    } else if (e.key === "Delete") {
      e.preventDefault();
      if (value[i]) setDigit(i, "");
    } else if (
      e.key === "ArrowLeft" ||
      e.key === "ArrowRight" ||
      e.key === "ArrowUp" ||
      e.key === "ArrowDown" ||
      e.key === "Home" ||
      e.key === "End"
    ) {
      // No manual cursor/box selection: entry is sequential only.
      e.preventDefault();
    }
  };

  const handlePaste = (
    i: number,
    e: React.ClipboardEvent<HTMLInputElement>
  ) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text");
    if (/[a-zA-Z]/.test(pasted)) onInvalidInput?.();
    const digits = pasted
      .replace(/\D/g, "")
      .slice(0, length - i)
      .split("");
    if (digits.length === 0) return;
    const next = value.split("");
    while (next.length < length) next.push("");
    digits.forEach((d, j) => {
      next[i + j] = d;
    });
    let end = next.length;
    while (end > 0 && next[end - 1] === "") end--;
    onChange(next.slice(0, end).join(""));
    scheduleFocus(i + digits.length);
  };

  return (
    <div
      className="flex w-full select-none justify-center gap-2.5 sm:gap-3"
      role="group"
      aria-label="One-time code"
      onMouseDown={(e) => {
        // Tapping any box must not select that box; focus always goes
        // to the next empty slot.
        e.preventDefault();
        if (!disabled) focusSlot(activeIndex);
      }}
    >
      {Array.from({ length }, (_, i) => {
        const filled = Boolean(value[i]);
        const focused = focusIndex === i;
        return (
          <div
            key={i}
            className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-md border bg-white/5 text-lg transition-colors duration-200 ${
              focused
                ? "border-primary ring-1 ring-primary"
                : filled
                  ? "border-white/25"
                  : "border-white/10"
            } ${disabled ? "opacity-50" : ""}`}
          >
            {/* Rolling digit strip. opacity 0 while the slot is empty. */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center text-white transition-[transform,opacity] ${
                instant[i] ? "duration-0" : "duration-[280ms]"
              } ease-[cubic-bezier(0.34,1.3,0.64,1)] ${
                filled ? "opacity-100" : "opacity-0"
              }`}
              style={{ transform: `translateY(-${rolls[i] * SLOT}rem)` }}
            >
              {STRIP.map((d, j) => (
                <span
                  key={j}
                  className="flex h-14 w-full shrink-0 items-center justify-center text-lg font-medium"
                >
                  {d}
                </span>
              ))}
            </div>
            <input
              ref={(el) => {
                inputRefs.current[i] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={i === 0 ? "one-time-code" : "off"}
              // No maxLength: typing over a filled slot must reach
              // onChange (the last char wins) so the digit can be replaced.
              value={value[i] ?? ""}
              disabled={disabled}
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              onPaste={(e) => handlePaste(i, e)}
              tabIndex={i === activeIndex ? 0 : -1}
              onFocus={() => {
                setFocusIndex(i);
                // A queued advance is legitimate even if activeIndex
                // has not caught up with the new digit yet.
                if (pendingFocusRef.current === i) return;
                if (i !== activeIndex) focusSlot(activeIndex);
              }}
              onBlur={() => setFocusIndex(-1)}
              aria-label={`Digit ${i + 1} of ${length}`}
              className="absolute inset-0 h-full w-full cursor-text bg-transparent text-center text-transparent caret-transparent outline-none"
            />
          </div>
        );
      })}
    </div>
  );
}
