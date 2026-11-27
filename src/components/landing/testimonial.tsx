"use client";

import { motion, type Variants } from "motion/react";
import Heading from "./heading";
import Container from "./container";

type Platform = "ih";

interface Testimonial {
  id: number;
  content: string;
  author: string;
  handle: string;
  avatar: string;
  platform: Platform;
  profileUrl: string;
}

const XIcon = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const IHIcon = ({ className }: { className?: string }) => (
  <span
    className={className}
    style={{ fontWeight: 800, fontSize: 11, letterSpacing: "0.08em" }}
  >
    IH
  </span>
);

const platformConfig: Record<
  Platform,
  { label: string; icon: typeof IHIcon; color: string; bgColor: string }
> = {
  ih: {
    label: "INDIE HACKERS",
    icon: IHIcon,
    color: "text-primary",
    bgColor: "bg-primary/10 border-primary/20",
  },
};

const testimonials: Testimonial[] = [
  {
    id: 1,
    content:
      "One redirect link per post, a cookie, and a plain list of signups by link. Skip the dashboard.",
    author: "Alex",
    handle: "@alexwindle",
    avatar: "https://ui-avatars.com/api/?name=Alex&background=a3ff12&color=101010&bold=true",
    platform: "ih",
    profileUrl: "https://www.indiehackers.com/post/SYbQxT79gTa6UH2enKDa",
  },
  {
    id: 2,
    content:
      "Stop matching competitors' features. Pick one outcome nobody else charges for.",
    author: "sam_darwin",
    handle: "@sam_darwin",
    avatar: "https://ui-avatars.com/api/?name=S&background=a3ff12&color=101010&bold=true",
    platform: "ih",
    profileUrl: "https://www.indiehackers.com/post/SYbQxT79gTa6UH2enKDa",
  },
  {
    id: 3,
    content:
      "£500 across 2 ad runs and 11 launch sites, and I couldn't trace my first stranger sale.",
    author: "samwootton",
    handle: "@samwootton",
    avatar: "https://ui-avatars.com/api/?name=S&background=a3ff12&color=101010&bold=true",
    platform: "ih",
    profileUrl: "https://www.indiehackers.com/post/SYbQxT79gTa6UH2enKDa",
  },
  {
    id: 4,
    content: "Get a few real users before adding features.",
    author: "Aminata Coulibaly",
    handle: "@aminata",
    avatar: "https://ui-avatars.com/api/?name=A&background=a3ff12&color=101010&bold=true",
    platform: "ih",
    profileUrl: "https://www.indiehackers.com/post/SYbQxT79gTa6UH2enKDa",
  },
  {
    id: 5,
    content:
      "The line isn't too many competitors. It's free and native.",
    author: "tamperaudit",
    handle: "@tamperaudit",
    avatar: "https://ui-avatars.com/api/?name=T&background=a3ff12&color=101010&bold=true",
    platform: "ih",
    profileUrl: "https://www.indiehackers.com/post/SYbQxT79gTa6UH2enKDa",
  },
  {
    id: 6,
    content:
      "The only idea that came from something I actually lived through, not an idea I guessed at.",
    author: "kidskastle",
    handle: "@kidskastle",
    avatar: "https://ui-avatars.com/api/?name=K&background=a3ff12&color=101010&bold=true",
    platform: "ih",
    profileUrl: "https://www.indiehackers.com/post/SYbQxT79gTa6UH2enKDa",
  },
];

function TestimonialCard({ testimonial: t }: { testimonial: Testimonial }) {
  const platform = platformConfig[t.platform];
  const PlatformIcon = platform.icon;

  return (
    <div className="group relative w-[350px] shrink-0 cursor-crosshair border border-white/10 bg-black/40 backdrop-blur-md transition-colors duration-300 md:w-[450px]">
      {/* Corner Accents */}
      <div className="absolute top-0 left-0 h-2 w-2 border-t border-l border-white/40" />
      <div className="absolute top-0 right-0 h-2 w-2 border-t border-r border-white/40" />
      <div className="absolute bottom-0 left-0 h-2 w-2 border-b border-l border-white/40" />
      <div className="absolute right-0 bottom-0 h-2 w-2 border-r border-b border-white/40" />

      <div className="flex h-full w-full flex-col p-8 whitespace-normal">
        {/* Platform Badge + Link Icon */}
        <div className="mb-5 flex items-center justify-between">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${platform.bgColor}`}
          >
            <PlatformIcon className={`h-3 w-3 ${platform.color}`} />
            <span className={`text-[10px] font-bold tracking-widest ${platform.color}`}>
              {platform.label}
            </span>
          </div>
          <a
            href={t.profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-white/20 transition-colors duration-200 hover:text-white/60"
            aria-label={`Read ${t.author}'s comment on Indie Hackers`}
          >
            <XIcon className="h-4 w-4" />
          </a>
        </div>

        {/* Testimonial Content */}
        <p className="group-hover:text-primary mb-8 grow font-mono text-sm leading-relaxed tracking-wide text-white/80 transition-colors duration-300">
          &quot;{t.content}&quot;
        </p>

        {/* Author Info */}
        <div className="mt-auto flex items-center gap-3 border-t border-white/5 pt-6">
          <div className="group-hover:border-primary relative h-10 w-10 shrink-0 overflow-hidden rounded-full border border-white/20 transition-colors duration-300">
            <img
              src={t.avatar}
              alt={t.author}
              className="h-full w-full object-cover"
              loading="lazy"
              onError={(e) => {
                const target = e.target as HTMLImageElement;
                target.style.display = "none";
                const fallback = target.nextElementSibling as HTMLElement;
                if (fallback) fallback.style.display = "flex";
              }}
            />
            <div
              className="text-primary absolute inset-0 hidden items-center justify-center bg-white/5 text-xs font-bold"
              style={{ display: "none" }}
            >
              {t.author.charAt(0).toUpperCase()}
            </div>
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-bold tracking-widest text-white/90 uppercase">
              {t.author}
            </span>
            <span className="mt-0.5 text-[10px] tracking-widest text-white/40">
              {t.handle}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Testimonial() {
  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.2,
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 16 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.8, ease: [0.2, 0, 0, 1] },
    },
  };

  // Duplicate the array to create a seamless infinite loop
  const marqueeItems = [...testimonials, ...testimonials];

  return (
    <section className="bg-[#101010] relative overflow-hidden py-24 md:py-32 font-mono">
      {/* Decorative top border */}
      <div className="absolute top-0 left-0 hidden w-full border-t border-white/5 lg:block" />

      <Container className="relative z-10 mx-auto">
        <motion.div
          className="mb-16 flex flex-col items-start text-left md:items-center md:text-center"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-100px" }}
        >
          <motion.div
            variants={itemVariants}
            className="text-primary mb-8 inline-flex items-center text-xs font-bold tracking-widest uppercase"
          >
            <span className="mr-3 opacity-70">{"//"}</span>
            COMMUNITY FEEDBACK
          </motion.div>
          <motion.div variants={itemVariants}>
            <Heading
              as="h2"
              variant="big"
              className="text-foreground font-sans text-balance"
            >
              Picked by <span className="text-primary">builders</span>
            </Heading>
          </motion.div>
          <motion.p
            variants={itemVariants}
            className="mt-6 max-w-2xl font-mono text-sm leading-relaxed tracking-widest text-pretty text-white/50 uppercase"
          >
            Real words from the Indie Hackers thread where 50 people picked
            the tracker.
          </motion.p>
        </motion.div>
      </Container>

      {/* Marquee Scroller */}
      <div className="relative mt-8 flex w-full max-w-full overflow-hidden">
        {/* Left/Right Fade Gradients for smooth entering/exiting */}
        <div className="from-background pointer-events-none absolute top-0 left-0 z-20 h-full w-32 bg-linear-to-r to-transparent" />
        <div className="from-background pointer-events-none absolute top-0 right-0 z-20 h-full w-32 bg-linear-to-l to-transparent" />

        <motion.div
          className="flex gap-6 px-3 whitespace-nowrap"
          animate={{ x: ["0%", "-50%"] }}
          transition={{
            repeat: Infinity,
            ease: "linear",
            duration: 40,
          }}
        >
          {marqueeItems.map((t, index) => (
            <TestimonialCard key={`${t.id}-${index}`} testimonial={t} />
          ))}
        </motion.div>
      </div>
    </section>
  );
}
