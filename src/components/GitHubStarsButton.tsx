"use client";

import { useEffect, useState } from "react";
import { GithubIcon } from "hugeicons-react";

const REPO_URL = "https://github.com/richterbrothers01/signupsleuth";
const API_URL = "https://api.github.com/repos/richterbrothers01/signupsleuth";

// Fetched once per page load and cached in memory, so the button never
// blocks the render and never hammers the GitHub API.
let cachedStars: number | null = null;
let fetchStarted = false;

function formatStars(n: number): string {
  if (n >= 1000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(n);
}

/**
 * GitHub button with a live star count, in the Supabase style (logo +
 * number). Clicking goes to the repo. If the count cannot be fetched,
 * the button still works, it just shows the logo.
 */
export default function GitHubStarsButton({ className = "" }: { className?: string }) {
  const [stars, setStars] = useState<number | null>(cachedStars);

  useEffect(() => {
    if (cachedStars !== null) {
      setStars(cachedStars);
      return;
    }
    if (fetchStarted) return;
    fetchStarted = true;
    let cancelled = false;
    fetch(API_URL)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || typeof data.stargazers_count !== "number") return;
        cachedStars = data.stargazers_count;
        setStars(cachedStars);
      })
      .catch(() => {
        // Star count is a nice-to-have; the link works without it.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <a
      href={REPO_URL}
      target="_blank"
      rel="noreferrer"
      aria-label="SignupSleuth on GitHub"
      title="SignupSleuth on GitHub"
      className={`flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-transparent px-3 font-mono text-xs font-bold text-white/70 transition-colors duration-200 hover:bg-white/5 hover:text-white active:scale-[0.97] ${className}`}
    >
      <GithubIcon className="h-4 w-4 shrink-0" />
      {stars !== null && <span className="tabular-nums">{formatStars(stars)}</span>}
    </a>
  );
}
