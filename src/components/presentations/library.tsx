"use client";
import Link from "next/link";
import { AnimatePresence, m } from "motion/react";
import { ArrowUpRight, Mic, Presentation as PosterIcon, Search, Trophy, X } from "lucide-react";
import { useDeferredValue, useEffect, useId, useMemo, useState } from "react";
import { AWARD_LABEL, PRIZE_NAME, awardsFirst } from "@/lib/awards";
import { initials } from "@/lib/card";
import { cn } from "@/lib/cn";
import type { Presentation } from "@/lib/types";
import { metalClass } from "@/components/speakers/prize-winners";
import { Thumbnail } from "./thumbnail";

type Kind = Presentation["kind"];

export const KIND_COPY = {
  oral: { tab: "Slides", long: "Oral presentation slides", one: "slide deck", many: "slide decks", Icon: Mic },
  poster: { tab: "Posters", long: "Research posters", one: "poster", many: "posters", Icon: PosterIcon },
} as const;

const EASE = [0.16, 1, 0.3, 1] as const;

const norm = (s: string | null | undefined) => (s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * Every slide deck and poster, as a gallery of cards that open the viewer.
 * Tabs for slides and posters, and a search across titles, names and
 * universities. Prize winners come first in each group.
 */
export function PresentationLibrary({ items }: { items: Presentation[] }) {
  const kinds = (["oral", "poster"] as const).filter((k) => items.some((p) => p.kind === k));
  const [kind, setKind] = useState<Kind>(kinds[0] ?? "oral");
  const [q, setQ] = useState("");
  const query = useDeferredValue(q);
  const tabsId = useId();

  // ?kind=poster opens on the posters (links from a poster presenter's profile).
  useEffect(() => {
    const want = new URLSearchParams(location.search).get("kind");
    if (want === "poster" || want === "oral") setKind(want);
  }, []);

  const shown = useMemo(() => {
    const words = norm(query).split(/\s+/).filter(Boolean);
    const list = items.filter((p) => p.kind === kind);
    const hits = words.length
      ? list.filter((p) => {
          const hay = norm([p.title, p.fullName, p.institution, p.yearOfStudy, p.roomName].join(" "));
          return words.every((w) => hay.includes(w));
        })
      : list;
    return awardsFirst(hits);
  }, [items, kind, query]);

  return (
    <section aria-label="Slides and posters" className="relative overflow-hidden bg-paper pb-16 pt-5 sm:pb-24 sm:pt-12">
      <div aria-hidden className="grid-lines-light pointer-events-none absolute inset-x-0 top-0 h-80 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <div className="container-page relative">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          {kinds.length > 1 ? (
            <div role="tablist" aria-label="Slides or posters" className="flex w-full max-w-sm rounded-full border border-navy/10 bg-white p-1 shadow-sm">
              {kinds.map((k) => {
                const on = k === kind;
                const n = items.filter((p) => p.kind === k).length;
                const K = KIND_COPY[k];
                return (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    id={`${tabsId}-${k}`}
                    aria-selected={on}
                    aria-controls={`${tabsId}-panel`}
                    onClick={() => setKind(k)}
                    className={cn("relative flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-3 font-ui text-sm font-semibold transition-colors", on ? "text-paper" : "text-slate-700 hover:text-ink")}
                  >
                    {on && <m.span layoutId={`${tabsId}-pill`} className="absolute inset-0 rounded-full bg-navy" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                    <K.Icon aria-hidden className="relative size-4" />
                    <span className="relative">{K.tab}</span>
                    <span className={cn("relative rounded-full px-1.5 text-xs tabular-nums", on ? "bg-white/15" : "bg-navy/5")}>{n}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <h2 className="font-display text-2xl text-ink sm:text-3xl">{KIND_COPY[kind].long}</h2>
          )}
          <label className="relative block w-full md:max-w-xs">
            <span className="sr-only">Search slides and posters</span>
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search titles, names, universities"
              className="min-h-11 w-full rounded-full border border-navy/15 bg-white pl-10 pr-10 text-[16px] text-ink shadow-sm placeholder:text-slate focus:border-navy/40 focus:outline-none focus:ring-2 focus:ring-electric/30 sm:text-sm"
            />
            {q && (
              <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-slate hover:text-ink">
                <X aria-hidden className="size-4" />
              </button>
            )}
          </label>
        </div>

        <div id={`${tabsId}-panel`} role={kinds.length > 1 ? "tabpanel" : undefined} aria-labelledby={kinds.length > 1 ? `${tabsId}-${kind}` : undefined} className="mt-6 sm:mt-10">
          <p className="sr-only" aria-live="polite">
            {shown.length} {shown.length === 1 ? KIND_COPY[kind].one : KIND_COPY[kind].many}
          </p>
          {shown.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-navy/20 bg-white/60 p-8 text-center text-slate-700">
              Nothing matches &ldquo;{q}&rdquo;. Try a name, a university or a word from the title.
            </p>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <m.ul
                key={kind}
                className={cn("grid gap-5 sm:gap-6", kind === "oral" ? "sm:grid-cols-2 lg:grid-cols-3" : "grid-cols-2 lg:grid-cols-3 xl:grid-cols-4")}
                initial="hidden"
                animate="show"
                exit={{ opacity: 0, transition: { duration: 0.15 } }}
                variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}
              >
                {shown.map((p) => (
                  <m.li key={p.key} variants={{ hidden: { opacity: 0, y: 24 }, show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } } }}>
                    <WorkCard p={p} />
                  </m.li>
                ))}
              </m.ul>
            </AnimatePresence>
          )}
        </div>
      </div>
    </section>
  );
}

/** One deck or poster: its first page, title and presenter. The whole card opens it. */
export function WorkCard({ p, compact = false }: { p: Presentation; compact?: boolean }) {
  const meta = [p.institution, p.yearOfStudy].filter(Boolean).join(", ");
  return (
    <Link
      href={`/presenters/work/${p.key}`}
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-white transition-[transform,box-shadow,border-color] duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        p.award ? cn("border-[var(--m3)]/50 shadow-[0_18px_40px_-22px_rgb(var(--glow)/0.8)]", metalClass(p.award)) : "border-navy/10 shadow-[0_1px_2px_rgba(15,27,46,0.06),0_12px_32px_-16px_rgba(15,27,46,0.25)] hover:shadow-[0_2px_4px_rgba(15,27,46,0.06),0_24px_48px_-20px_rgba(15,27,46,0.35)]",
      )}
    >
      <div className="relative">
        <Thumbnail p={p} className="border-b border-navy/10 transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.02] motion-reduce:transition-none" />
        {p.award && (
          <span className="award-metal award-sheen absolute left-3 top-3 z-[2] inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.12em] text-midnight shadow-md">
            <Trophy aria-hidden className="relative z-[2] size-3.5" />
            <span className="relative z-[2]">{AWARD_LABEL[p.award].label}</span>
          </span>
        )}
        <span className="absolute bottom-3 right-3 inline-flex translate-y-1 items-center gap-1 rounded-full bg-midnight/85 px-3 py-1.5 text-xs font-semibold text-paper opacity-0 shadow-lg backdrop-blur transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          {p.kind === "oral" ? "View slides" : "View poster"} <ArrowUpRight aria-hidden className="size-3.5" />
        </span>
      </div>
      <div className={cn("flex flex-1 flex-col", compact ? "p-3.5" : "p-4 sm:p-5")}>
        <h3 className={cn("font-display font-medium leading-snug text-ink", compact ? "line-clamp-2 text-base" : "line-clamp-3 text-[1.05rem] sm:text-lg")}>
          {p.title ?? (p.kind === "oral" ? "Oral presentation" : "Research poster")}
        </h3>
        <div className="mt-auto flex items-center gap-2.5 pt-3">
          <Avatar p={p} className="size-8" />
          <p className="min-w-0 text-sm leading-tight">
            <span className="block truncate font-semibold text-ink">{p.fullName}</span>
            {meta && !compact && <span className="block truncate text-xs text-slate">{meta}</span>}
          </p>
        </div>
        {p.award && !compact && <p className="sr-only">{`${AWARD_LABEL[p.award].label}, ${PRIZE_NAME[p.kind]}`}</p>}
      </div>
    </Link>
  );
}

export function Avatar({ p, className }: { p: Pick<Presentation, "photoUrl" | "fullName" | "kind">; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (p.photoUrl && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={p.photoUrl} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} className={cn("shrink-0 rounded-full object-cover ring-2 ring-white", className)} />;
  }
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-full font-display text-xs font-semibold ring-2 ring-white", p.kind === "oral" ? "bg-gold-300 text-midnight" : "bg-cyan text-navy", className)}>
      {initials(p.fullName)}
    </span>
  );
}
