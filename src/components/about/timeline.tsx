"use client";
import { m, useScroll, useSpring } from "motion/react";
import Link from "next/link";
import { useRef } from "react";
import type { TimelineEvent } from "@/lib/types";

/** Vertical history timeline whose spine draws as you scroll. Only verified events are passed in. */
export function HistoryTimeline({ events }: { events: TimelineEvent[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 80%", "end 60%"] });
  const scaleY = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });
  return (
    <ol ref={ref} className="relative ml-3 space-y-8 border-l border-white/10 pl-10 sm:ml-0 sm:space-y-10">
      <m.span aria-hidden style={{ scaleY }} className="absolute -left-px top-0 h-full w-px origin-top bg-gradient-to-b from-cyan to-violet" />
      {events.map((e) => (
        <li key={e.id} className="relative">
          <span aria-hidden className="absolute -left-[2.85rem] top-1.5 size-3.5 rounded-full border-2 border-cyan bg-midnight" />
          <p className="font-ui text-sm font-semibold tracking-[0.14em] text-cyan">{e.year}</p>
          <h3 className="mt-1.5 font-display text-xl font-medium sm:text-2xl">{e.title}</h3>
          <p className="mt-2 max-w-2xl text-paper/65">{e.description}</p>
        </li>
      ))}
      <li className="relative">
        <span aria-hidden className="absolute -left-[2.85rem] top-1.5 size-3.5 rounded-full border-2 border-dashed border-paper/40 bg-midnight" />
        <p className="font-ui text-sm font-semibold tracking-[0.14em] text-paper/65">Gaps in the record</p>
        <p className="mt-2 max-w-2xl text-paper/55">
          We are still piecing together the years between. If you have details or photos from a past INSPIRE conference, please <Link href="/contact" className="text-cyan underline underline-offset-4 hover:text-paper">get in touch</Link>.
        </p>
      </li>
    </ol>
  );
}
