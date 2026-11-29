import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * The header for interior pages: a dark "afterglow" canvas with a bold title.
 * Kept short on phones so the page's content starts on the first screen.
 * Each page can pass its own `visual` for the background.
 */
export function PageHero({
  eyebrow,
  title,
  intro,
  children,
  visual,
  className,
  size = "md",
}: {
  eyebrow: string;
  title: ReactNode;
  intro?: ReactNode;
  children?: ReactNode;
  visual?: ReactNode;
  className?: string;
  /** "compact" and "sm" are shorter on larger screens too. */
  size?: "compact" | "sm" | "md" | "lg";
}) {
  const roomy = size === "md" || size === "lg";
  return (
    <section
      className={cn(
        "afterglow noise relative isolate overflow-hidden text-paper",
        "pb-6 pt-[calc(var(--header-h)+1.25rem)]",
        roomy ? "sm:pb-20 sm:pt-[calc(var(--header-h)+4.5rem)]" : "sm:pb-14 sm:pt-[calc(var(--header-h)+3.5rem)]",
        className,
      )}
    >
      <div aria-hidden className="absolute inset-0 -z-10">
        <div className="quarter-lattice absolute inset-0 opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        {visual}
      </div>
      <div className="container-page relative">
        <span aria-hidden className="enter-draw block h-px bg-white/15" />
        <p className="enter-up eyebrow flex items-center gap-3 pt-3 text-cyan [animation-delay:60ms] sm:gap-4 sm:pt-4">
          <span aria-hidden className="font-display text-base normal-case italic tracking-normal text-paper/60">INSPIRE</span>
          {eyebrow}
        </p>
        <h1
          className={cn(
            "mt-3 max-w-5xl text-[clamp(2.1rem,9vw,2.6rem)] font-normal leading-[1.02] tracking-[-0.02em] sm:mt-6",
            size === "lg" ? "sm:text-display-xl" : roomy ? "sm:text-display-lg" : "sm:text-display-md",
          )}
        >
          <span className="block overflow-hidden pb-[0.1em]">
            <span className="enter-rise block [animation-delay:80ms]">{title}</span>
          </span>
        </h1>
        {(intro || children) && (
          <div className="enter-up [animation-delay:200ms]">
            {intro && <div className="mt-2 max-w-2xl text-[0.95rem] leading-relaxed text-paper/70 sm:mt-5 sm:text-lg">{intro}</div>}
            {children}
          </div>
        )}
      </div>
    </section>
  );
}
