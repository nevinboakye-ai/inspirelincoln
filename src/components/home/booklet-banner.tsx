import Link from "next/link";
import { ArrowRight } from "lucide-react";
import booklet from "@/lib/release/booklet.json";

/** Who put the booklet together, as printed on its cover. */
const PRODUCERS = ["Victoria Adefiranye", "Nevin Essel Boakye"];
const PRODUCED_BY = PRODUCERS.join(" & ");

/**
 * A slim strip at the top of the homepage hero, once the post-conference
 * booklet is released: its cover, "out now", and the people who produced it,
 * all one link into the reader on /release.
 */
export function BookletBanner({ year }: { year: number }) {
  const m = booklet;
  return (
    <Link
      href="/release"
      aria-label={`Out now: the INSPIRE ${year} post-conference booklet, ${m.pages} pages. Produced by ${PRODUCED_BY}. Read it online.`}
      className="tap shine group enter-fade relative flex items-center gap-3 rounded-xl border border-gold/25 bg-gradient-to-r from-gold/[0.13] via-white/[0.04] to-white/[0.02] py-2 pl-2.5 pr-2.5 shadow-[0_10px_30px_-18px_rgb(0_0_0/0.8)] backdrop-blur-[2px] hover:border-gold/55 sm:gap-4 sm:py-2.5 sm:pl-3 sm:pr-3.5"
    >
      {/* The cover, tilted like a copy left on the table; it straightens on hover. */}
      <span aria-hidden className="relative shrink-0 [perspective:400px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${m.base}/m/01.webp`}
          alt=""
          width={36}
          height={Math.round(36 * m.aspect)}
          decoding="async"
          className="block h-auto w-8 -rotate-[4deg] rounded-[2px] shadow-[0_6px_14px_-4px_rgb(0_0_0/0.7)] ring-1 ring-white/20 transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:rotate-0 group-hover:scale-105 sm:w-9"
        />
      </span>

      <span className="min-w-0 flex-1 leading-tight">
        <span className="flex items-center gap-2 font-ui text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-gold-300">
          <span aria-hidden className="relative flex size-1.5">
            <span className="absolute inline-flex size-full rounded-full bg-gold opacity-70 motion-safe:animate-ping" />
            <span className="relative inline-flex size-1.5 rounded-full bg-gold" />
          </span>
          Out now
          <span className="hidden font-medium tracking-[0.16em] text-paper/45 sm:inline">· {m.pages} pages</span>
        </span>
        <span className="mt-0.5 block truncate font-display text-[1rem] text-paper sm:text-[1.08rem]">
          The post-conference booklet
        </span>
        <span className="mt-0.5 block text-pretty text-[0.7rem] italic leading-snug text-paper/55 sm:truncate sm:text-[0.74rem]">
          {/* Each name kept whole, so a narrow screen breaks the line between them. */}
          Produced by <span className="whitespace-nowrap">{PRODUCERS[0]}</span> &amp; <span className="whitespace-nowrap">{PRODUCERS[1]}</span>
        </span>
      </span>

      <span
        aria-hidden
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gold/90 p-2 font-ui text-[0.8rem] font-semibold text-midnight transition-colors group-hover:bg-gold-300 sm:px-3.5 sm:py-1.5"
      >
        <span className="hidden sm:inline">Read it</span>
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
