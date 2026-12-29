"use client";

import { useEffect, useRef, useState } from "react";
import { inputClassName, labelClassName } from "@/components/auth/auth-shell";
import {
  USERNAME_ALLOWED_RE,
  USERNAME_MAX,
  USERNAME_RE,
} from "@/lib/username";

export { USERNAME_ALLOWED_RE, USERNAME_RE } from "@/lib/username";

/**
 * Username field with live availability checking.
 *
 * Rules: 3 to 20 characters, letters and numbers only. Spaces and
 * special characters are stripped as the user types, so they can
 * never be entered, and typing stops at 20 characters.
 * Once the name looks valid, the field asks the server whether it is taken
 * (debounced, stale requests cancelled) and, when it is taken, shows
 * available suggestions the user can tap to fill in.
 */

type Availability = "idle" | "checking" | "available" | "taken" | "error";

interface UsernameFieldProps {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  /** Reports true when the name is confirmed free, false when taken, null while unknown. */
  onAvailabilityChange?: (available: boolean | null) => void;
  autoComplete?: string;
  placeholder?: string;
  /** The signed-in user's own username: never reported as taken. */
  currentUsername?: string;
}

export default function UsernameField({
  id,
  label = "Username",
  value,
  onChange,
  onAvailabilityChange,
  autoComplete = "username",
  placeholder = "Pick a username",
  currentUsername,
}: UsernameFieldProps) {
  const [status, setStatus] = useState<Availability>("idle");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const availabilityRef = useRef(onAvailabilityChange);
  availabilityRef.current = onAvailabilityChange;

  useEffect(() => {
    if (currentUsername && value === currentUsername) {
      setStatus("available");
      setSuggestions([]);
      availabilityRef.current?.(true);
      return;
    }
    if (!USERNAME_RE.test(value)) {
      setStatus("idle");
      setSuggestions([]);
      availabilityRef.current?.(null);
      return;
    }
    setStatus("checking");
    availabilityRef.current?.(null);
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/username-check?username=${encodeURIComponent(value)}`,
          { signal: ctrl.signal }
        );
        const data = (await res.json()) as {
          available?: boolean;
          suggestions?: string[];
        };
        if (!res.ok) {
          setStatus("error");
          availabilityRef.current?.(null);
          return;
        }
        setStatus(data.available ? "available" : "taken");
        setSuggestions(data.suggestions ?? []);
        availabilityRef.current?.(data.available === true);
      } catch {
        if (!ctrl.signal.aborted) {
          setStatus("error");
          availabilityRef.current?.(null);
        }
      }
    }, 500);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [value, currentUsername]);

  const handleChange = (raw: string) => {
    // Strip anything that is not a letter or number, and cap at 20
    // characters, so an invalid username can never be typed in.
    onChange(raw.replace(USERNAME_ALLOWED_RE, "").slice(0, USERNAME_MAX));
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={labelClassName}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        maxLength={USERNAME_MAX}
        spellCheck={false}
        className={inputClassName}
      />
      <p className="text-[12px] text-white/40">
        3 to 20 characters, letters and numbers only. No spaces or
        special characters.
      </p>
      {status === "checking" && (
        <p className="text-[12px] text-white/50">Checking…</p>
      )}
      {status === "available" && (
        <p className="text-[12px] font-medium text-primary">
          ✓ {value} {currentUsername && value === currentUsername ? "is yours" : "is available"}
        </p>
      )}
      {status === "taken" && (
        <div className="flex flex-col gap-2">
          <p className="text-[12px] font-medium text-red-300">
            {value} is taken. Try one of these:
          </p>
          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChange(s)}
                  className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-[12px] font-medium text-primary transition-colors duration-200 hover:bg-primary/20 active:scale-[0.97]"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {status === "error" && (
        <p className="text-[12px] text-white/50">
          Could not check this username right now. You can still try it.
        </p>
      )}
    </div>
  );
}
