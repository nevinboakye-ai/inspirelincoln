"use client";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { ArrowUpRight, FileText, MapPin, Mic, Presentation, Trophy } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { AWARD_LABEL, PRIZE_NAME, awardsFirst } from "@/lib/awards";
import { initials } from "@/lib/card";
import { cn } from "@/lib/cn";
import type { Presentation as Work, StudentPresenter } from "@/lib/types";
import { Thumbnail } from "@/components/presentations/thumbnail";
import { CardDeck } from "@/components/ui/card-deck";
import { Overlay } from "@/components/ui/overlay";
import { AwardChip, PrizeWinners, metalClass } from "@/components/speakers/prize-winners";

type Kind = StudentPresenter["kind"];

const KIND = {
  oral: {
    tab: "Oral presenters",
    short: "Talks",
    label: "Oral presentation",
    Icon: Mic,
    band: "from-gold-600 via-gold to-gold-300",
    pill: "bg-gold/15 text-gold-700",
    ring: "ring-gold",
    fallback: "bg-gold-300 text-midnight",
    dot: "bg-gold",
    count: (n: number) => `${n} talk${n === 1 ? "" : "s"}`,
  },
  poster: {
    tab: "Poster presenters",
    short: "Posters",
    label: "Poster presentation",
    Icon: Presentation,
    band: "from-midnight via-navy to-navy-600",
    pill: "bg-cyan/50 text-navy",
    ring: "ring-cyan",
    fallback: "bg-cyan text-navy",
    dot: "bg-navy",
    count: (n: number) => `${n} poster${n === 1 ? "" : "s"}`,
  },
} as const;

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * The delegates who presented their own research, as cards. One group at a
 * time (tabs for talks and posters), so there's little to scroll: a swipeable
 * stack on phones and an animated grid on larger screens. Each card opens the
 * full profile. Prize winners come first: in their own showcase above the
 * groups, and with a card of their own within them.
 */
export function StudentPresenters({ presenters, work = [] }: { presenters: StudentPresenter[]; work?: Work[] }) {
  // Their slides or poster on the Slides & posters page, by `<kind>-<id>`.
  const workOf = new Map(work.map((w) => [w.key, w]));
  const kinds = (["oral", "poster"] as const).filter((k) => presenters.some((p) => p.kind === k));
  const [kind, setKind] = useState<Kind>(kinds[0] ?? "oral");
  const [open, setOpen] = useState<StudentPresenter | null>(null);
  // Prize winners first in their group.
  const people = awardsFirst(presenters.filter((p) => p.kind === kind));
  const tabsId = useId();
  // Links from the homepage open a winner's profile straight away (?open=oral-<id>).
  useEffect(() => {
    const want = new URLSearchParams(location.search).get("open");
    const hit = want ? presenters.find((p) => `${p.kind}-${p.id}` === want) : null;
    if (hit) setOpen(hit);
  }, [presenters]);

  return (
    <section aria-label="Student presenters" className="relative overflow-hidden bg-paper pb-10 pt-5 sm:pb-24 sm:pt-12">
      <div aria-hidden className="grid-lines-light pointer-events-none absolute inset-x-0 top-0 h-80 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <div className="container-page relative">
        <PrizeWinners presenters={presenters} onOpen={setOpen} />
        <h2 className="mb-3 font-display text-[1.6rem] font-normal leading-tight text-ink sm:mb-5 sm:text-4xl">
          Everyone who <em className="text-electric-600">presented</em>
        </h2>
        {kinds.length > 1 && (
          <div role="tablist" aria-label="Presenters" className="mx-auto flex w-full max-w-md rounded-full border border-navy/10 bg-white p-1 shadow-sm md:mx-0">
            {kinds.map((k) => {
              const on = k === kind;
              const n = presenters.filter((p) => p.kind === k).length;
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
                  <span className="relative sm:hidden">{KIND[k].short}</span>
                  <span className="relative hidden sm:inline">{KIND[k].tab}</span>
                  <span className={cn("relative rounded-full px-1.5 text-xs tabular-nums", on ? "bg-white/15" : "bg-navy/5")}>{n}</span>
                </button>
              );
            })}
          </div>
        )}

        <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${kind}`} className="mt-4 sm:mt-10">
          {/* Phones: one card at a time, swipe through the stack. */}
          <div className="md:hidden">
            <AnimatePresence mode="wait" initial={false}>
              <m.div key={kind} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.3, ease: EASE }}>
                <CardDeck
                  label={KIND[kind].tab}
                  noun="presenter"
                  cards={people.map((p) => ({
                    key: `${kind}-${p.id}`,
                    label: p.fullName,
                    dot: p.award ? "bg-gold-600" : KIND[kind].dot,
                    card: <PresenterCard p={p} hasWork={workOf.has(`${p.kind}-${p.id}`)} onOpen={() => setOpen(p)} />,
                  }))}
                />
              </m.div>
            </AnimatePresence>
          </div>

          {/* Larger screens: the whole group at a glance. */}
          <AnimatePresence mode="wait" initial={false}>
            <m.ul
              key={kind}
              className="hidden gap-5 md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
              initial="hidden"
              animate="show"
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
            >
              {people.map((p) => (
                <m.li
                  key={`${kind}-${p.id}`}
                  variants={{ hidden: { opacity: 0, y: 28, scale: 0.97 }, show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.6, ease: EASE } } }}
                >
                  <PresenterCard p={p} hasWork={workOf.has(`${p.kind}-${p.id}`)} onOpen={() => setOpen(p)} lift />
                </m.li>
              ))}
            </m.ul>
          </AnimatePresence>
        </div>
      </div>

      <Profile p={open} work={open ? (workOf.get(`${open.kind}-${open.id}`) ?? null) : null} onClose={() => setOpen(null)} />
    </section>
  );
}

function where(p: StudentPresenter) {
  return [p.roomName, p.talk ? `talk ${p.talk}` : null].filter(Boolean).join(", ");
}

/**
 * A presenter as a card: a coloured band with their photo, then their name,
 * university and title. A prize winner's card has a turning metal edge, a
 * metal band with light sweeping across it, and their prize.
 */
function PresenterCard({ p, onOpen, lift = false, hasWork = false }: { p: StudentPresenter; onOpen: () => void; lift?: boolean; hasWork?: boolean }) {
  const k = KIND[p.kind];
  const meta = [p.institution, p.yearOfStudy].filter(Boolean).join(", ");
  const award = p.award;
  const card = (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden bg-white",
        award ? "rounded-[calc(1rem-2px)]" : "rounded-2xl border border-navy/10 shadow-[0_1px_2px_rgba(15,27,46,0.06),0_12px_32px_-16px_rgba(15,27,46,0.25)]",
        lift && !award && "transition-[transform,box-shadow] duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-1.5 hover:shadow-[0_2px_4px_rgba(15,27,46,0.06),0_24px_48px_-20px_rgba(15,27,46,0.35)] motion-reduce:transition-none motion-reduce:hover:translate-y-0",
      )}
    >
      <div className={cn("relative h-20 sm:h-24", award ? "award-metal award-sheen" : cn("bg-gradient-to-br", k.band))}>
        <div aria-hidden className={cn("quarter-lattice absolute inset-0", award ? "opacity-20 mix-blend-multiply" : "opacity-40")} />
        {award ? (
          <>
            <span className="absolute left-4 top-4 z-[2] inline-flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-[0.16em] text-midnight/80">
              <Trophy aria-hidden className="size-3.5" />
              {PRIZE_NAME[p.kind]}
            </span>
            <span className="absolute right-4 top-4 z-[2] inline-flex items-center gap-1.5 rounded-full bg-midnight px-2.5 py-1 text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-paper shadow-sm">
              <span className="award-text">{AWARD_LABEL[award].label}</span>
            </span>
          </>
        ) : (
          <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-ink shadow-sm backdrop-blur">
            <k.Icon aria-hidden className="size-3.5" />
            {p.kind === "oral" ? (p.talk ? `Talk ${p.talk}` : "Talk") : "Poster"}
          </span>
        )}
      </div>
      <div className="relative flex flex-1 flex-col px-5 pb-4 sm:pb-5">
        <Photo p={p} className="-mt-10 size-20 ring-4 sm:-mt-12 sm:size-24 transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
        <h3 className="mt-3 font-display text-[1.35rem] font-medium leading-tight text-ink">{p.fullName}</h3>
        {meta && <p className="mt-1 text-sm text-slate-700">{meta}</p>}
        {where(p) && (
          <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate">
            <MapPin aria-hidden className="size-3.5" />
            {where(p)}
          </p>
        )}
        {p.presentationTitle && <p className="mt-3 line-clamp-3 font-display text-[1.05rem] italic leading-snug text-ink">&ldquo;{p.presentationTitle}&rdquo;</p>}
        {hasWork && (
          <p className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-electric/10 px-2.5 py-1 text-xs font-semibold text-electric-600">
            <FileText aria-hidden className="size-3.5" /> {p.kind === "oral" ? "Slides online" : "Poster online"}
          </p>
        )}
        {award && p.citation && <p className="mt-3 line-clamp-3 border-l-2 border-[var(--m3)] pl-3 text-sm leading-relaxed text-slate-700">{p.citation}</p>}
        <div className="mt-auto pt-3 sm:pt-4">
          <button
            type="button"
            onClick={onOpen}
            className={cn(
              "inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-4 text-sm font-semibold text-ink transition-colors",
              award ? "border-[var(--m3)]/40 bg-[rgb(var(--glow)/0.12)] hover:bg-[rgb(var(--glow)/0.22)]" : "border-navy/10 bg-paper hover:border-navy/30 hover:bg-paper-200",
            )}
          >
            {p.bio ? "Read their profile" : "View profile"}
            <ArrowUpRight aria-hidden className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            <span className="sr-only">: {p.fullName}{award ? `, ${AWARD_LABEL[award].label}, ${PRIZE_NAME[p.kind]}` : ""}</span>
          </button>
        </div>
      </div>
    </article>
  );
  if (!award) return card;
  return (
    <div
      className={cn(
        "award-frame award-glow relative h-full rounded-2xl p-[2px]",
        metalClass(award),
        lift && "transition-transform duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-1.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
      )}
    >
      {card}
    </div>
  );
}

/** The full profile, over the page (a sheet from the bottom on phones). */
function Profile({ p, work, onClose }: { p: StudentPresenter | null; work: Work | null; onClose: () => void }) {
  const titleId = useId();
  const k = p ? KIND[p.kind] : null;
  return (
    <Overlay open={Boolean(p)} onClose={onClose} labelledBy={titleId}>
      {p && k && (
        <div className={cn("overflow-y-auto overscroll-contain", p.award && metalClass(p.award))}>
          <div className={cn("relative h-32", p.award ? cn("award-metal award-sheen", metalClass(p.award)) : cn("bg-gradient-to-br", k.band))}>
            <div aria-hidden className={cn("quarter-lattice absolute inset-0", p.award ? "opacity-20 mix-blend-multiply" : "opacity-40")} />
          </div>
          <div className="px-6 pb-8">
            <m.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.5, ease: EASE, delay: 0.05 }} className="-mt-16 w-fit">
              <Photo p={p} className="size-32 ring-4" />
            </m.div>
            <h2 id={titleId} className="mt-4 font-display text-3xl font-medium leading-tight text-ink">
              {p.fullName}
            </h2>
            <p className="mt-1 text-slate-700">{[p.institution, p.yearOfStudy].filter(Boolean).join(", ")}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              {p.award && <AwardChip p={{ ...p, award: p.award }} />}
              <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em]", k.pill)}>
                <k.Icon aria-hidden className="size-3.5" />
                {k.label}
              </span>
              {where(p) && (
                <span className="inline-flex items-center gap-1 text-sm text-slate">
                  <MapPin aria-hidden className="size-4" />
                  {where(p)}
                </span>
              )}
            </div>
            {p.presentationTitle && <p className="mt-5 font-display text-xl italic leading-snug text-ink">&ldquo;{p.presentationTitle}&rdquo;</p>}
            {p.award && (
              <div className={cn("mt-5 rounded-2xl border border-[var(--m3)]/40 bg-[rgb(var(--glow)/0.1)] p-4", metalClass(p.award))}>
                <p className="eyebrow flex items-center gap-1.5 text-ink">
                  <Trophy aria-hidden className="size-4" /> {PRIZE_NAME[p.kind]}: {AWARD_LABEL[p.award].label.toLowerCase()}
                </p>
                {p.citation && <p className="mt-2 leading-relaxed text-slate-700">&ldquo;{p.citation}&rdquo; <span className="text-slate">From the judges</span></p>}
              </div>
            )}
            {work && (
              <Link
                href={`/presenters/work/${work.key}`}
                className="group mt-5 flex items-stretch overflow-hidden rounded-2xl border border-navy/10 bg-paper transition-colors hover:border-navy/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
              >
                <Thumbnail p={work} width={240} className="w-32 shrink-0 self-center border-r border-navy/10 sm:w-40" />
                <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-4">
                  <span className="eyebrow text-slate">{p.kind === "oral" ? "Their slides" : "Their poster"}</span>
                  <span className="font-semibold text-ink">{p.kind === "oral" ? "Read the slides" : "Read the poster"}</span>
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-electric-600">
                    Open here <ArrowUpRight aria-hidden className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </span>
                </span>
              </Link>
            )}
            {p.bio && (
              <div className="mt-5 border-t border-navy/10 pt-5">
                <p className="eyebrow text-slate">About</p>
                <p className="mt-2 whitespace-pre-line leading-relaxed text-slate-700">{p.bio}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </Overlay>
  );
}

/** Their profile photo. The link lasts an hour, so fall back to initials if it has run out. */
function Photo({ p, className }: { p: StudentPresenter; className?: string }) {
  const [broken, setBroken] = useState(false);
  const k = KIND[p.kind];
  const box = cn("relative shrink-0 overflow-hidden rounded-full bg-white ring-offset-0", p.award ? "ring-[var(--m2)]" : k.ring, className);
  if (p.photoUrl && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={p.photoUrl} alt={`Photo of ${p.fullName}`} loading="lazy" decoding="async" onError={() => setBroken(true)} className={cn(box, "object-cover")} />;
  }
  return (
    <span aria-hidden className={cn(box, "grid place-items-center font-display text-2xl font-semibold", k.fallback)}>
      {initials(p.fullName)}
    </span>
  );
}
