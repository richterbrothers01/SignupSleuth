import Link from "next/link";
import {
  ArrowUpRight01Icon,
  NewTwitterIcon,
  GithubIcon,
} from "hugeicons-react";
import { cn } from "@/lib/utils";
import LogoMark from "./logo";

function Crosshair({
  position,
}: {
  position: "top-left" | "top-right" | "bottom-left" | "bottom-right";
}) {
  const isTop = position.startsWith("top");
  const isLeft = position.endsWith("left");

  return (
    <div
      className={cn(
        "pointer-events-none absolute h-8 w-8",
        isTop ? "top-0" : "bottom-0",
        isLeft ? "left-0" : "right-0"
      )}
    >
      <div
        className={cn(
          "absolute h-full w-px bg-white/10",
          isTop ? "top-0" : "bottom-0",
          isLeft ? "left-4" : "right-4"
        )}
      />
      <div
        className={cn(
          "absolute h-px w-full bg-white/10",
          isTop ? "top-4" : "bottom-4",
          isLeft ? "left-0" : "right-0"
        )}
      />
    </div>
  );
}

function FooterLinkColumn({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="text-primary mb-2 flex gap-2 font-mono text-xs tracking-widest">
        <span className="opacity-70">{"//"}</span> {title}
      </div>
      {children}
    </div>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="text-sm text-white/50 transition-colors hover:text-white">
      {children}
    </a>
  );
}

function SocialLink({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: React.ElementType;
  label: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      className="flex h-8 w-8 items-center justify-center border border-white/10 bg-white/2 text-white/50 transition-all hover:border-white/30 hover:text-white"
    >
      <Icon className="h-4 w-4" />
    </a>
  );
}

export default function Footer() {
  return (
    <footer className="bg-background text-foreground relative mt-24 overflow-hidden border-t border-white/5 font-mono">
      {/* Decorative Technical Crosshairs at the very edges */}
      <Crosshair position="top-left" />
      <Crosshair position="top-right" />

      <div className="relative z-10 container mx-auto px-4 pt-20 pb-12 md:px-8 lg:px-12 xl:px-16">
        {/* Top Grid */}
        <div className="relative grid grid-cols-1 gap-12 border-b border-white/5 pb-16 lg:grid-cols-12 lg:gap-8">
          {/* Left Side: Brand & CTA (span 5) */}
          <div className="flex flex-col items-start pr-0 lg:col-span-5 lg:pr-8">
            <div className="text-primary mb-6 flex items-center gap-2 font-mono text-xs tracking-widest">
              <span className="opacity-70">{"//"}</span> SIGNUPSLEUTH
            </div>
            <h3 className="mb-6 font-sans text-3xl tracking-tight text-balance md:text-5xl">
              Know which post <br className="hidden lg:block" /> brought each
              signup
            </h3>
            <p className="mb-8 max-w-md text-sm leading-relaxed text-pretty text-white/50">
              One link per post. A plain list of signups by post. Free for 15
              links, $9 a month after that, no card required to start.
            </p>

            <Link
              href="/signup"
              className="text-background bg-primary hover:bg-primary/90 inline-flex w-fit items-center justify-center px-8 py-4 text-xs font-bold tracking-widest uppercase transition-colors active:scale-[0.96]"
            >
              Start free <ArrowUpRight01Icon className="ml-2 h-4 w-4" />
            </Link>
          </div>

          {/* Right Side: Links (span 7) */}
          <div className="grid grid-cols-2 gap-8 md:grid-cols-3 lg:col-span-7 lg:pl-8">
            <FooterLinkColumn title="PRODUCT">
              <FooterLink href="#features">Features</FooterLink>
              <FooterLink href="#how">How it works</FooterLink>
              <FooterLink href="#dashboard">Dashboard</FooterLink>
              <FooterLink href="#pricing">Pricing</FooterLink>
            </FooterLinkColumn>

            <FooterLinkColumn title="COMMUNITY">
              <FooterLink href="https://www.indiehackers.com/post/SYbQxT79gTa6UH2enKDa">
                Indie Hackers
              </FooterLink>
              <FooterLink href="https://x.com/xforgegit">X (Twitter)</FooterLink>
              <FooterLink href="https://github.com/richterbrothers01">GitHub</FooterLink>
            </FooterLinkColumn>

            <FooterLinkColumn title="COMPANY">
              <FooterLink href="/terms">Terms</FooterLink>
              <FooterLink href="/privacy">Privacy</FooterLink>
              <FooterLink href="/refund">Refund Policy</FooterLink>
              <FooterLink href="/payment-terms">Payment Terms</FooterLink>
              <FooterLink href="/subscription-policy">Subscription Policy</FooterLink>
              <FooterLink href="/taxes">Taxes &amp; Fees</FooterLink>
              <FooterLink href="/chargebacks">Chargebacks</FooterLink>
              <FooterLink href="/signup">Sign up</FooterLink>
            </FooterLinkColumn>
          </div>

          {/* Vertical divider line for desktop */}
          <div className="absolute top-0 bottom-0 left-[41.666%] hidden w-px bg-white/5 lg:block" />
        </div>

        {/* Middle Section (Strip) */}
        <div className="relative flex flex-col items-center justify-between gap-6 overflow-hidden border-b border-white/5 py-6 md:flex-row">
          <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.05)_1px,transparent_1px)] bg-size-[16px_16px]" />
          <div className="relative z-10 flex w-full flex-col items-center justify-between gap-6 px-2 md:flex-row">
            <div className="flex items-center gap-3">
              <div className="bg-primary h-2 w-2 animate-pulse rounded-full shadow-[0_0_8px_rgba(163,255,18,0.6)]" />
              <span className="text-primary font-mono text-xs tracking-widest uppercase">
                Built for creators who post
              </span>
            </div>

            {/* Cool loading bar graphic */}
            <div className="hidden items-center gap-[2px] opacity-80 lg:flex">
              {[...Array(30)].map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    "h-4 w-1.5 transition-colors",
                    i < 12 ? "bg-primary" : "bg-white/10"
                  )}
                />
              ))}
            </div>

            <div className="text-primary font-mono text-xs tracking-widest">
              {"[ SIGNUPSLEUTH ]"}
            </div>
          </div>
        </div>

        {/* Bottom Section */}
        <div className="flex flex-col items-start justify-between gap-8 pt-12 xl:flex-row xl:items-center">
          <div className="flex w-full flex-col gap-8 md:flex-row md:items-center md:gap-12 xl:w-auto">
            {/* Logo / Left */}
            <div className="flex items-center gap-3">
              <LogoMark />
              <span className="font-sans text-lg font-bold tracking-tight text-white/90">
                SignupSleuth
              </span>
            </div>

            <div className="hidden flex-col border-l border-white/10 pl-8 md:flex">
              <span className="text-xs tracking-widest text-white/40">
                Know which post brought each signup.
              </span>
              <span className="text-xs tracking-widest text-white/40">
                One link per post. $9 a month.
              </span>
            </div>
          </div>

          <div className="flex w-full flex-col items-start justify-between gap-4 text-xs tracking-widest text-white/40 uppercase md:flex-row md:items-center md:gap-16 xl:w-auto xl:justify-end">
            <div className="flex flex-col gap-1">
              <span>&copy; 2026 SignupSleuth.</span>
              <span>All rights reserved.</span>
            </div>
            <div className="flex gap-4 md:gap-6">
              <a href="/privacy" className="transition-colors hover:text-white">
                Privacy Policy
              </a>
              <a href="/terms" className="transition-colors hover:text-white">
                Terms of Service
              </a>
            </div>
          </div>

          <div className="flex w-full flex-col items-start gap-3 xl:w-auto xl:items-end">
            <div className="text-primary flex items-center gap-2 font-mono text-xs tracking-widest">
              <span className="opacity-70">{"//"}</span> CONNECT
            </div>
            <div className="flex items-center gap-4">
              <SocialLink href="https://x.com/xforgegit" icon={NewTwitterIcon} label="X" />
              <SocialLink
                href="https://github.com/richterbrothers01"
                icon={GithubIcon}
                label="GitHub"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Decorative Crosshairs */}
      <Crosshair position="bottom-left" />
      <Crosshair position="bottom-right" />
    </footer>
  );
}
