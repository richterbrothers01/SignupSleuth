import { cn } from "@/lib/utils";

/**
 * SignupSleuth logo: an S formed by a dotted trail of footprints,
 * ending in a magnifying glass. The mark lives at /public/logo-s-trail.svg
 * (drawn by make_logo.py) so it stays sharp at any size.
 */
export default function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex h-8 w-8 items-center justify-center overflow-hidden",
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo-s-trail.svg"
        alt="SignupSleuth logo"
        className="logo-mark-img h-full w-full object-contain"
      />
    </span>
  );
}
