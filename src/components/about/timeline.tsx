"use client";
import Link from "next/link";
import { m, useScroll, useSpring } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TimelineEvent } from "@/lib/types";
import { cn } from "@/lib/cn";

/**
 * The history as a horizontal timeline, oldest first, that scrolls sideways:
 * swipe on a phone, or use the arrows, a trackpad or the keyboard on a
 * computer. A bar along the bottom shows how far through you are. Only
 * verified events are passed in.
 */
export function HistoryTimeline({ events }: { events: TimelineEvent[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const { scrollXProgress } = useScroll({ container: ref });
  const progress = useSpring(scrollXProgress, { stiffness: 160, damping: 30 });
  const [edge, setEdge] = useState({ start: true, end: false });
  const ordered = [...events].sort((a, b) => a.year.localeCompare(b.year));

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
  }, []);

  useEffect(() => {
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [update]);

  const step = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>("li");
    el.scrollBy({ left: dir * ((card?.offsetWidth ?? 300) + 16), behavior: "smooth" });
  };

  return (
    <div>
      <div className="relative">
        <ol
          ref={ref}
          onScroll={update}
          tabIndex={0}
          aria-label="INSPIRE history, oldest first. Scroll sideways for more."
          className="snap-row -mx-5 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto scroll-smooth px-5 pb-2 sm:scroll-px-10 outline-none [scrollbar-width:none] sm:-mx-10 sm:px-10 [&::-webkit-scrollbar]:hidden"
        >
          {ordered.map((e, i) => (
            <li key={e.id} className="relative w-[78%] shrink-0 snap-start pt-9 sm:w-[300px] lg:w-[320px]">
              {/* The line joining each year to the next */}
              <span aria-hidden className={cn("absolute left-2 top-[0.69rem] h-px bg-white/15", i === ordered.length - 1 ? "right-0" : "-right-4")} />
              <span aria-hidden className={cn("absolute left-0 top-1.5 size-3.5 rounded-full border-2 bg-midnight", i === ordered.length - 1 ? "border-gold-300 shadow-[0_0_0_4px_rgb(232_200_122/0.15)]" : "border-cyan")} />
              <div className="flex h-full flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
                <p className={cn("font-display text-3xl font-light tabular-nums", i === ordered.length - 1 ? "text-gold-300" : "text-cyan")}>{e.year}</p>
                <h3 className="mt-2 font-display text-lg font-medium leading-snug sm:text-xl">{e.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-paper/65">{e.description}</p>
              </div>
            </li>
          ))}
        </ol>
        {/* Fades at the edges hint that there is more to scroll to */}
        <div aria-hidden className={cn("pointer-events-none absolute inset-y-0 -left-5 w-10 bg-gradient-to-r from-midnight to-transparent transition-opacity sm:-left-10 sm:w-16", edge.start && "opacity-0")} />
        <div aria-hidden className={cn("pointer-events-none absolute inset-y-0 -right-5 w-10 bg-gradient-to-l from-midnight to-transparent transition-opacity sm:-right-10 sm:w-16", edge.end && "opacity-0")} />
      </div>

      <div className="mt-4 flex items-center gap-4">
        <div className="relative h-0.5 flex-1 overflow-hidden rounded-full bg-white/10">
          <m.span aria-hidden style={{ scaleX: progress }} className="absolute inset-0 origin-left bg-gradient-to-r from-cyan to-gold-300" />
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => step(-1)} disabled={edge.start} aria-label="Earlier years" className="grid size-10 place-items-center rounded-full border border-white/20 text-paper transition hover:border-white/50 disabled:opacity-30">
            <ChevronLeft aria-hidden className="size-4" />
          </button>
          <button type="button" onClick={() => step(1)} disabled={edge.end} aria-label="Later years" className="grid size-10 place-items-center rounded-full border border-white/20 text-paper transition hover:border-white/50 disabled:opacity-30">
            <ChevronRight aria-hidden className="size-4" />
          </button>
        </div>
      </div>

      <p className="mt-4 text-sm text-paper/55">
        Some years are missing while we piece the record together. If you have details or photos from a past INSPIRE conference, please{" "}
        <Link href="/contact" className="text-cyan underline underline-offset-4 hover:text-paper">
          get in touch
        </Link>
        .
      </p>
    </div>
  );
}
