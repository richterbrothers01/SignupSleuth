"use client";

/**
 * The password rules for SignupSleuth accounts:
 *  - at least 8 characters
 *  - at least 1 uppercase letter
 *  - at least 1 lowercase letter
 *  - letters and numbers only, no special characters (and no spaces)
 *
 * The checklist shows live, as the user types, so a password that fails
 * never reaches the server with a mystery error.
 */

export interface PasswordCheck {
  length: boolean;
  upper: boolean;
  lower: boolean;
  onlyLettersAndDigits: boolean;
}

export function checkPassword(password: string): PasswordCheck {
  return {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    onlyLettersAndDigits: /^[A-Za-z0-9]*$/.test(password),
  };
}

export function passwordValid(password: string): boolean {
  const c = checkPassword(password);
  return c.length && c.upper && c.lower && c.onlyLettersAndDigits;
}

/** Human-readable list of the rules a password still breaks. */
export function failedPasswordRules(password: string): string[] {
  const c = checkPassword(password);
  const failed: string[] = [];
  if (!c.length) failed.push("at least 8 characters");
  if (!c.upper) failed.push("1 uppercase letter");
  if (!c.lower) failed.push("1 lowercase letter");
  if (!c.onlyLettersAndDigits)
    failed.push("letters and numbers only, no special characters");
  return failed;
}

const RULES: Array<{ key: keyof PasswordCheck; label: string }> = [
  { key: "length", label: "At least 8 characters" },
  { key: "upper", label: "1 uppercase letter (A-Z)" },
  { key: "lower", label: "1 lowercase letter (a-z)" },
  {
    key: "onlyLettersAndDigits",
    label: "Letters and numbers only, no special characters",
  },
];

export default function PasswordRules({ password }: { password: string }) {
  const check = checkPassword(password);
  return (
    <ul className="mt-1 flex flex-col gap-1">
      {RULES.map((rule) => {
        const ok = check[rule.key];
        return (
          <li
            key={rule.key}
            className={`flex items-center gap-2 text-[12px] transition-colors duration-200 ${
              ok ? "text-primary" : "text-white/40"
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex size-4 shrink-0 items-center justify-center rounded-full border text-[10px] leading-none ${
                ok ? "border-primary bg-primary/15" : "border-white/25"
              }`}
            >
              {ok ? "✓" : ""}
            </span>
            {rule.label}
          </li>
        );
      })}
    </ul>
  );
}
