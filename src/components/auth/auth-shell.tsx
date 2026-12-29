"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, type Variants } from "motion/react";
import LogoMark from "@/components/landing/logo";
import ThemeToggle from "@/components/theme-toggle";
import { loadB64Asset } from "@/lib/loadB64";

/**
 * Shared Watermelon Auth12 split-screen shell, SignupSleuth dark + lime.
 * Left: pixel-mosaic art panel with the SignupSleuth logo overlay.
 * Right: the form column, max-w 400px.
 * On small phones the art panel is replaced by a slim mosaic top strip.
 *
 * The mosaic WebP (1107x1421) lives as public/auth-mosaic.webp.b64
 * (base64 text) because the GitHub snapshot push rejects binary files;
 * it is decoded to a blob URL at runtime. Until it loads, the panels
 * fall back to a dark gradient.
 */

/** Decode the mosaic .b64 asset to a blob URL, or null while loading. */
function useMosaicUrl(): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    loadB64Asset("/auth-mosaic.webp.b64", "image/webp")
      .then((u) => {
        if (!alive) return;
        objectUrl = u;
        setUrl(u);
      })
      .catch(() => {
        // Keep the gradient fallback; the art panel still renders.
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);
  return url;
}

const mosaicFallback =
  "linear-gradient(135deg, #0a0f0a 0%, #12211a 45%, #1d3a24 75%, #87b027 130%)";

// Entrance kept fast on purpose: no start delay and a spring that
// settles in about 300ms, so the form is visible on first paint instead
// of sitting blank while the page hydrates.
export const authContainerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05, delayChildren: 0 },
  },
};

export const authItemVariants: Variants = {
  hidden: { opacity: 0, y: 15 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 500, damping: 32 },
  },
};

/** One staggered motion row inside the auth form column. */
export function AuthItem({ children, className }: { children: React.ReactNode; className?: string }) {
  return <motion.div variants={authItemVariants} className={className}>{children}</motion.div>;
}

const GoogleIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" {...props} aria-hidden="true">
    <path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      fill="#4285F4"
    />
    <path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.16v2.84C3.99 20.53 7.7 23 12 23z"
      fill="#34A853"
    />
    <path
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.16C1.43 8.55 1 10.22 1 12s.43 3.45 1.16 4.93l3.68-2.84z"
      fill="#FBBC05"
    />
    <path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.16 7.07l3.68 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      fill="#EA4335"
    />
  </svg>
);

/**
 * Google button. Starts Clerk OAuth with Google on click.
 */
export function GoogleButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center justify-center gap-2.5 rounded-md border border-white/10 bg-white/5 py-3 text-[14px] font-medium text-white transition-all duration-200 hover:bg-white/10 active:scale-[0.98] disabled:opacity-50"
    >
      <GoogleIcon className="size-[18px]" />
      {label}
    </button>
  );
}

const AppleIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" {...props} aria-hidden="true">
    <path
      d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2.088-.196-3.91 1.161-4.605 1.161M15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.702"
      fill="currentColor"
    />
  </svg>
);

/**
 * Apple button. Starts Clerk OAuth with Apple on click.
 */
export function AppleButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center justify-center gap-2.5 rounded-md border border-white/10 bg-white/5 py-3 text-[14px] font-medium text-white transition-all duration-200 hover:bg-white/10 active:scale-[0.98] disabled:opacity-50"
    >
      <AppleIcon className="size-[18px]" />
      {label}
    </button>
  );
}

export const inputClassName =
  "w-full rounded-md border border-white/10 bg-white/5 px-4 py-3 text-[14px] text-white placeholder:text-white/40 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary transition-colors";

export const labelClassName = "text-[14px] font-medium text-white/80";

export default function AuthShell({
  title,
  sub,
  children,
}: {
  title: React.ReactNode;
  sub: string;
  children: React.ReactNode;
}) {
  const mosaicUrl = useMosaicUrl();
  const router = useRouter();

  return (
    <div className="ss-auth-root flex min-h-screen w-full flex-col bg-[#101010] font-sans text-white antialiased lg:flex-row">
      {/* Slim mosaic top strip on small phones (art panel is desktop only).
          auth-art marks surfaces that stay dark in both themes, so their
          lime and white text is not flipped by the light theme. */}
      <div
        className="ss-auth-top auth-art relative flex h-14 shrink-0 items-center gap-3 overflow-hidden px-4 lg:hidden"
        style={{
          backgroundImage: mosaicUrl
            ? `url(${mosaicUrl})`
            : mosaicFallback,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <span className="absolute inset-0 bg-black/45" />
        {/* Back button on every phone auth screen (login + signup,
            all steps share this shell). Falls back home with no history. */}
        <button
          type="button"
          aria-label="Go back"
          onClick={() => {
            if (window.history.length > 1) router.back();
            else router.push("/");
          }}
          className="ss-auth-back relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/25 bg-black/25 text-white backdrop-blur-sm transition-transform active:scale-95"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5" />
            <path d="m12 19-7-7 7-7" />
          </svg>
        </button>
        <Link href="/" aria-label="SignupSleuth home" className="ss-auth-logo relative z-10 flex items-center gap-3">
          <LogoMark className="h-8 w-8" />
        </Link>
        <span className="ss-auth-name relative z-10 font-mono text-sm font-bold tracking-widest uppercase">
          SignupSleuth
        </span>
        <span className="ss-auth-hero relative z-10">
          <span className="ss-auth-hero-title">{title}</span>
          <span className="ss-auth-hero-sub">{sub}</span>
        </span>
      </div>

      {/* Left art panel. auth-art marks it as a surface that stays dark in
          both themes, so its lime and white text is not flipped by the
          light theme. */}
      <div className="auth-art relative hidden w-full flex-col p-4 lg:flex lg:min-h-screen lg:w-1/2">
        <div
          className="relative h-full w-full overflow-hidden rounded-[24px] bg-neutral-900 shadow-xl"
          style={mosaicUrl ? undefined : { background: mosaicFallback }}
        >
          {mosaicUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={mosaicUrl}
              alt="Pixel mosaic in lime, teal and cream on near-black"
              width={1107}
              height={1421}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          {/* Logo overlay */}
          <div className="absolute top-8 left-8">
            <LogoMark className="h-10 w-10" />
          </div>
          {/* Short line of copy */}
          <div className="absolute bottom-8 left-8 max-w-sm">
            <p className="font-mono text-xs font-bold tracking-widest text-primary uppercase">
              Know which post brought each signup
            </p>
            <p className="mt-2 font-sans text-2xl font-semibold leading-tight text-white">
              One link per post. A plain list of signups by post.
            </p>
          </div>
        </div>
      </div>

      {/* Right form panel */}
      <div className="ss-auth-sheet relative flex w-full flex-col items-center justify-center p-6 sm:p-12 lg:w-1/2">
        <div className="ss-auth-theme absolute top-4 right-4 sm:top-6 sm:right-6">
          <ThemeToggle />
        </div>
        <motion.div
          variants={authContainerVariants}
          initial="hidden"
          animate="visible"
          className="ss-auth-formwrap w-full max-w-[400px]"
        >
          <AuthItem>
            <div className="ss-auth-titleblock mb-10">
              <h1 className="mb-4 text-[48px] font-semibold leading-[1.05] tracking-tight text-white">
                {title}
              </h1>
              <p className="text-[15px] text-balance text-white/50">{sub}</p>
            </div>
          </AuthItem>
          {children}
        </motion.div>
      </div>
    </div>
  );
}
