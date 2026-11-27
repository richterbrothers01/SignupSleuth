"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { GithubIcon, NewTwitterIcon, Menu01Icon, Cancel01Icon } from "hugeicons-react";
import { cn } from "@/lib/utils";
import LogoMark from "./logo";
import ThemeToggle from "@/components/theme-toggle";
import AnnouncementBar from "./announcement-bar";

const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how" },
  { label: "Dashboard", href: "#dashboard" },
  { label: "Pricing", href: "#pricing" },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50 transition-all duration-300 border-b",
        scrolled
          ? "bg-background/80 backdrop-blur-md border-border/50 shadow-sm"
          : "bg-transparent border-transparent"
      )}
    >
      <AnnouncementBar />
      <div
        className={cn(
          "container mx-auto px-4 md:px-8 lg:px-12 xl:px-16 flex items-center justify-between transition-all duration-300",
          scrolled ? "py-3" : "py-5"
        )}
      >
        {/* Logo */}
        <Link href="/" className="flex items-center gap-3 group">
          <LogoMark className="transition-transform duration-300 group-hover:scale-105" />
          <span className="font-mono font-bold text-sm tracking-widest uppercase">
            SignupSleuth
          </span>
        </Link>

        {/* Center links */}
        <nav className="hidden lg:flex items-center gap-8">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="font-mono text-xs font-bold tracking-widest uppercase text-white/50 transition-colors hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Right side */}
        <div className="hidden md:flex items-center gap-4">
          <ThemeToggle />
          <div className="flex items-center gap-2">
            <a
              href="https://github.com/richterbrothers01"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center h-10 w-10 border border-white/10 bg-transparent text-white/50 hover:text-white hover:bg-white/5 transition-colors"
              aria-label="GitHub"
            >
              <GithubIcon className="w-4 h-4" />
            </a>
            <a
              href="https://x.com/xforgegit"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center h-10 w-10 border border-white/10 bg-transparent text-white/50 hover:text-white hover:bg-white/5 transition-colors"
              aria-label="X"
            >
              <NewTwitterIcon className="w-4 h-4" />
            </a>
          </div>
          <Link
            href="/login"
            className="flex items-center h-10 border border-white/10 px-6 font-mono font-bold tracking-widest uppercase text-xs text-white/80 hover:bg-white/5 hover:text-white transition-colors active:scale-[0.96]"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="flex items-center h-10 bg-primary text-background font-mono font-bold tracking-widest uppercase px-6 text-xs hover:bg-primary/90 transition-colors active:scale-[0.96]"
          >
            Sign up free
          </Link>
        </div>

        {/* Mobile Toggle */}
        <div className="flex md:hidden items-center gap-3">
          <ThemeToggle />
          <button
            className="text-foreground p-1"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? (
              <Cancel01Icon className="w-6 h-6" />
            ) : (
              <Menu01Icon className="w-6 h-6" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden absolute top-full left-0 right-0 bg-background border-b border-border/50 shadow-lg p-4 flex flex-col gap-4 animate-fade-in-up">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMobileMenuOpen(false)}
              className="font-mono text-xs font-bold tracking-widest uppercase text-white/70 hover:text-white py-2"
            >
              {link.label}
            </a>
          ))}
          <Link
            href="/login"
            className="w-full text-center border border-white/10 font-mono font-bold tracking-widest uppercase px-4 py-4 text-xs hover:bg-white/5 transition-colors"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="w-full text-center bg-primary text-background font-mono font-bold tracking-widest uppercase px-4 py-4 text-xs hover:bg-primary/90 transition-colors active:scale-[0.96]"
          >
            Sign up free
          </Link>
          <div className="flex items-center justify-center gap-8 p-4 border-t border-border/50 mt-2">
            <a
              href="https://github.com/richterbrothers01"
              className="text-muted-foreground hover:text-foreground"
            >
              <GithubIcon className="w-6 h-6" />
            </a>
            <a
              href="https://x.com/xforgegit"
              className="text-muted-foreground hover:text-foreground"
            >
              <NewTwitterIcon className="w-6 h-6" />
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
