"use client";

/**
 * Password strength meter: Weak / Fair / Good / Strong.
 *
 * This is only a guide, it never blocks signing up. The checklist next to
 * it is the actual rule (8+ characters, 1 upper, 1 lower, letters and
 * numbers only). Strength rewards longer passwords and mixed character
 * types: a short password that passes the rules can still be Weak, and a
 * long mixed one is Strong.
 */

export interface PasswordStrengthResult {
  /** 0 to 4. */
  score: number;
  label: "Weak" | "Fair" | "Good" | "Strong";
  barClass: string;
  textClass: string;
}

export function passwordStrength(password: string): PasswordStrengthResult {
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);

  let lengthPoints = 0;
  if (password.length >= 16) lengthPoints = 3;
  else if (password.length >= 12) lengthPoints = 2;
  else if (password.length >= 8) lengthPoints = 1;

  const varietyPoint = hasUpper && hasLower && hasDigit ? 1 : 0;
  const score = Math.min(4, lengthPoints + varietyPoint);

  if (score <= 1) {
    return {
      score,
      label: "Weak",
      barClass: "bg-red-500",
      textClass: "text-red-300",
    };
  }
  if (score === 2) {
    return {
      score,
      label: "Fair",
      barClass: "bg-amber-500",
      textClass: "text-amber-300",
    };
  }
  if (score === 3) {
    return {
      score,
      label: "Good",
      barClass: "bg-primary",
      textClass: "text-primary",
    };
  }
  return {
    score,
    label: "Strong",
    barClass: "bg-green-500",
    textClass: "text-green-300",
  };
}

export default function PasswordStrength({
  password,
}: {
  password: string;
}) {
  if (password.length === 0) return null;
  const { score, label, barClass, textClass } = passwordStrength(password);
  return (
    <div className="mt-1 flex flex-col gap-1.5">
      <div className="flex gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
              i < score ? barClass : "bg-white/10"
            }`}
          />
        ))}
      </div>
      <p className={`text-[12px] font-medium ${textClass}`}>
        Password strength: {label}
      </p>
    </div>
  );
}
