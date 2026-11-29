"use client";
import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * A row of cards that scrolls sideways with snap points, so a long list takes
 * one screen's height instead of many. Swipe on phones; arrows and dots on
 * larger screens. Cards stay in the tab order and are read in sequence.
 */
export function SnapRow({
  children,
  label,
  itemClassName = "w-[82%] sm:w-[46%] lg:w-[31%]",
  tone = "light",
  className,
  bleed = true,
}: {
  children: ReactNode;
  label: string;
  /** Width of each card, as Tailwind classes. */
  itemClassName?: string;
  tone?: "light" | "dark";
  className?: string;
  /** Let the row run to the screen edge on phones. */
  bleed?: boolean;
}) {
  const items = Children.toArray(children);
  const ref = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  const [edges, setEdges] = useState({ start: true, end: items.length <= 1 });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const kids = Array.from(el.children) as HTMLElement[];
    const left = el.scrollLeft;
    let best = 0;
    let dist = Infinity;
    kids.forEach((k, i) => {
      const d = Math.abs(k.offsetLeft - el.offsetLeft - left - parseFloat(getComputedStyle(el).paddingLeft || "0"));
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    setAt(best);
    setEdges({ start: left <= 4, end: left + el.clientWidth >= el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el) return;
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const go = (i: number) => {
    const el = ref.current;
    const kid = el?.children[Math.max(0, Math.min(items.length - 1, i))] as HTMLElement | undefined;
    if (!el || !kid) return;
    const pad = parseFloat(getComputedStyle(el).paddingLeft || "0");
    el.scrollTo({ left: kid.offsetLeft - el.offsetLeft - pad, behavior: "smooth" });
  };

  const dark = tone === "dark";
  const arrow = cn(
    "tap grid size-10 place-items-center rounded-full border transition-opacity disabled:pointer-events-none disabled:opacity-30",
    dark ? "border-white/20 text-paper hover:bg-white/10" : "border-navy/15 bg-white text-ink hover:border-navy/40",
  );

  return (
    <div className={cn("relative", className)} role="region" aria-roledescription="carousel" aria-label={label}>
      <ul
        ref={ref}
        className={cn(
          "snap-row flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-1 sm:gap-4",
          bleed && "-mx-5 scroll-px-5 px-5 sm:mx-0 sm:scroll-px-0 sm:px-0",
        )}
      >
        {items.map((child, i) => (
          <li key={i} className={cn("shrink-0 snap-start", itemClassName)}>
            {child}
          </li>
        ))}
      </ul>
      {items.length > 1 && !(edges.start && edges.end) && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" aria-hidden>
            {items.map((_, i) => (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                onClick={() => go(i)}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-300",
                  i === at ? "w-6 bg-[var(--snap-dot,currentColor)]" : "w-1.5",
                  i !== at && (dark ? "bg-white/25" : "bg-navy/20"),
                  i === at && (dark ? "text-gold-300" : "text-navy"),
                )}
              />
            ))}
          </div>
          <div className="hidden gap-2 sm:flex">
            <button type="button" className={arrow} onClick={() => go(at - 1)} disabled={edges.start} aria-label="Previous">
              <ChevronLeft aria-hidden className="size-4" />
            </button>
            <button type="button" className={arrow} onClick={() => go(at + 1)} disabled={edges.end} aria-label="Next">
              <ChevronRight aria-hidden className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
