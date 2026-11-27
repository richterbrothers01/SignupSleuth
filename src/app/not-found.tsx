import Link from "next/link";
import LogoMark from "@/components/landing/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center overflow-x-hidden bg-[#101010] px-4 font-mono text-white">
      <div className="texture-dot-grid pointer-events-none absolute inset-0" />
      <div className="relative z-10 flex max-w-md flex-col items-center text-center">
        <Link href="/" className="mb-10 flex items-center gap-3">
          <LogoMark />
          <span className="font-mono text-sm font-bold tracking-widest uppercase">
            SignupSleuth
          </span>
        </Link>
        <p className="font-mono text-xs font-bold tracking-widest text-primary uppercase">
          404
        </p>
        <h1 className="mt-4 font-sans text-4xl font-bold tracking-tight text-balance md:text-5xl">
          This page got lost on the trail.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-white/50">
          The link you followed does not lead anywhere. Head back home, or
          jump straight to your dashboard.
        </p>
        <div className="mt-10 flex flex-col gap-4 sm:flex-row">
          <Link
            href="/"
            className="bg-primary px-8 py-3.5 font-mono text-xs font-bold tracking-widest text-[#101010] uppercase transition-all duration-200 hover:bg-primary/90 active:scale-[0.97]"
          >
            Back home
          </Link>
          <Link
            href="/dashboard"
            className="border border-white/10 px-8 py-3.5 font-mono text-xs font-bold tracking-widest text-white uppercase transition-all duration-200 hover:bg-white/5 active:scale-[0.97]"
          >
            Go to dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
