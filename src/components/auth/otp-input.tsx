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
 * reports changes. When every slot is filled it calls onComplete after a
 * short pause, so the last digit finishes rolling before anything happens.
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
  onComplete?: (code: string) => void;
  /** Fired when the user tries to type a letter (or other non-digit). */
  onInvalidInput?: () => void;
  disabled?: boolean;
  autoFocus?: boolean;
}

export default function OtpInput({
  length = 6,
  value,
  onChange,
  onComplete,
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
  const completeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Guards the auto-verify: onComplete must fire once per completed code,
  // never again just because the parent re-rendered. (A new function
  // identity for onComplete on every render used to re-arm the timer and
  // re-verify the same code in a loop, which also kept the inputs disabled
  // and made Backspace look broken.)
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const lastCompletedRef = useRef<string>("");

  const focusSlot = (i: number) => {
    const clamped = Math.max(0, Math.min(length - 1, i));
    inputRefs.current[clamped]?.focus();
  };

  useEffect(() => {
    if (autoFocus) focusSlot(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  // Fire onComplete once per completed code, after the last roll lands.
  // The guard below is what stops the same code from being verified over
  // and over on re-renders: once it has fired for a code, it will not fire
  // again until the code itself changes.
  useEffect(() => {
    if (completeTimer.current) clearTimeout(completeTimer.current);
    if (value.length === length && /^\d+$/.test(value)) {
      if (lastCompletedRef.current === value) return;
      completeTimer.current = setTimeout(() => {
        lastCompletedRef.current = value;
        onCompleteRef.current?.(value);
      }, 500);
    } else {
      // Code no longer complete: allow a fresh auto-verify when it is.
      lastCompletedRef.current = "";
    }
    return () => {
      if (completeTimer.current) clearTimeout(completeTimer.current);
    };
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
    if (cleaned.length === 0) {
      // The user selected and deleted the digit.
      setDigit(i, "");
      return;
    }
    const digit = cleaned.slice(-1);
    setDigit(i, digit);
    if (i < length - 1) focusSlot(i + 1);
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
    if (e.key === "Backspace") {
      e.preventDefault();
      if (value[i]) {
        setDigit(i, "");
      } else if (i > 0) {
        setDigit(i - 1, "");
        focusSlot(i - 1);
      }
    } else if (e.key === "Delete") {
      e.preventDefault();
      if (value[i]) setDigit(i, "");
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (i > 0) focusSlot(i - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (i < length - 1) focusSlot(i + 1);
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
    focusSlot(Math.min(length - 1, i + digits.length - 1));
  };

  return (
    <div
      className="flex w-full justify-center gap-2.5 sm:gap-3"
      role="group"
      aria-label="One-time code"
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
                instant[i] ? "duration-0" : "duration-[450ms]"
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
              onFocus={() => setFocusIndex(i)}
              onBlur={() => setFocusIndex(-1)}
              aria-label={`Digit ${i + 1} of ${length}`}
              className="absolute inset-0 h-full w-full cursor-pointer bg-transparent text-center text-transparent caret-transparent outline-none"
            />
          </div>
        );
      })}
    </div>
  );
}
