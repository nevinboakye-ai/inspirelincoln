"use client";
import { AnimatePresence, m } from "motion/react";
import { ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, FileText, LayoutGrid, MapPin, Mic, Presentation, Search, Trophy, X } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useId, useMemo, useState } from "react";
import { AWARD_LABEL, PRIZE_NAME, awardsFirst } from "@/lib/awards";
import { initials } from "@/lib/card";
import { cn } from "@/lib/cn";
import type { Presentation as Work, StudentPresenter } from "@/lib/types";
import { Thumbnail } from "@/components/presentations/thumbnail";
import { Reader } from "@/components/presentations/reader";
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

const norm = (s: string | null | undefined) => (s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const keyOf = (p: { kind: Kind; id: string }) => `${p.kind}-${p.id}`;

/** How many cards fit across at this width (matching the grid's columns). */
function useColumns() {
  const [cols, setCols] = useState(4);
  useEffect(() => {
    const qs = [window.matchMedia("(min-width: 1280px)"), window.matchMedia("(min-width: 1024px)")];
    const read = () => setCols(qs[0]!.matches ? 4 : qs[1]!.matches ? 3 : 2);
    read();
    qs.forEach((q) => q.addEventListener("change", read));
    return () => qs.forEach((q) => q.removeEventListener("change", read));
  }, []);
  return cols;
}

/** Shows ?read=<key> in the address bar while a presenter's work is open, so the link can be shared. */
function setReadParam(key: string | null) {
  const url = new URL(location.href);
  url.searchParams.delete("open");
  if (key) url.searchParams.set("read", key);
  else url.searchParams.delete("read");
  history.replaceState(history.state, "", url.pathname + url.search + url.hash);
}

/**
 * Everyone who presented, and their slides and posters, in one place.
 *
 *   * Tabs for talks and posters, a search, and a "slides/posters online"
 *     filter narrow the group down instead of making people scroll.
 *   * Phones get a swipeable stack, one card at a time; larger screens a
 *     grid two rows deep with pages to flick through (or "Show all").
 *   * Each card shows the first slide or the top of the poster. Tapping it
 *     opens the reader over the page, full screen; the profile opens over
 *     the page too, and links to the reader. Nothing leaves the page.
 *   * Prize winners come first: in their own showcase above the groups, and
 *     with a card of their own within them.
 */
export function StudentPresenters({ presenters, work = [] }: { presenters: StudentPresenter[]; work?: Work[] }) {
  const workOf = useMemo(() => new Map(work.map((w) => [w.key, w])), [work]);
  const kinds = (["oral", "poster"] as const).filter((k) => presenters.some((p) => p.kind === k));
  const [kind, setKind] = useState<Kind>(kinds[0] ?? "oral");
  const [open, setOpen] = useState<StudentPresenter | null>(null);
  const [reading, setReading] = useState<Work | null>(null);
  const [q, setQ] = useState("");
  const query = useDeferredValue(q);
  const [onlyOnline, setOnlyOnline] = useState(false);
  // Phones: the search box takes the tabs' place while it's open.
  const [searching, setSearching] = useState(false);
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState(1);
  const [all, setAll] = useState(false);
  const cols = useColumns();
  const perPage = cols * 2;
  const tabsId = useId();

  const read = useCallback((w: Work) => {
    setOpen(null);
    setReading(w);
    setReadParam(w.key);
  }, []);
  const closeReader = useCallback(() => {
    setReading(null);
    setReadParam(null);
  }, []);

  // Links straight to someone: ?read=<key> opens their slides or poster,
  // ?open=<key> (from the homepage) their profile. Old Slides & posters
  // links arrive here as ?read= too.
  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const want = sp.get("read");
    const w = want ? workOf.get(want) : null;
    if (w) {
      setKind(w.kind);
      setReading(w);
      return;
    }
    const prof = sp.get("open") ?? want;
    const hit = prof ? presenters.find((p) => keyOf(p) === prof) : null;
    if (hit) setOpen(hit);
  }, [presenters, workOf]);

  const online = (k: Kind) => presenters.filter((p) => p.kind === k && workOf.has(keyOf(p))).length;
  const people = useMemo(() => {
    const words = norm(query).split(/\s+/).filter(Boolean);
    return awardsFirst(presenters.filter((p) => p.kind === kind)).filter((p) => {
      if (onlyOnline && !workOf.has(keyOf(p))) return false;
      if (!words.length) return true;
      const hay = norm([p.fullName, p.institution, p.yearOfStudy, p.presentationTitle, p.roomName].join(" "));
      return words.every((w) => hay.includes(w));
    });
  }, [presenters, kind, query, onlyOnline, workOf]);

  // Back to the first page whenever the group or the filters change.
  const pages = Math.max(1, Math.ceil(people.length / perPage));
  const at = Math.min(page, pages - 1);
  useEffect(() => setPage(0), [kind, query, onlyOnline, perPage]);
  const shown = all ? people : people.slice(at * perPage, at * perPage + perPage);
  const turn = (to: number) => {
    setDir(to > at ? 1 : -1);
    setPage(Math.min(Math.max(to, 0), pages - 1));
  };

  // The reader steps through whoever is in view, in the same order.
  const readList = people.map((p) => workOf.get(keyOf(p))).filter((w): w is Work => Boolean(w));
  const readerList = reading && readList.some((w) => w.key === reading.key) ? readList : work.filter((w) => w.kind === reading?.kind);
  const hasWork = work.length > 0;
  const noun = kind === "oral" ? "slides" : "posters";

  return (
    <section aria-label="Student presenters" className="relative overflow-hidden bg-paper pb-10 pt-5 sm:pb-20 sm:pt-12">
      <div aria-hidden className="grid-lines-light pointer-events-none absolute inset-x-0 top-0 h-80 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <div className="container-page relative">
        <PrizeWinners presenters={presenters} onOpen={setOpen} onRead={(p) => (workOf.has(keyOf(p)) ? () => read(workOf.get(keyOf(p))!) : undefined)} />

        <div id="everyone" className="scroll-mt-[calc(var(--header-h)+12px)]">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-1 sm:mb-5">
            <h2 className="font-display text-[1.6rem] font-normal leading-tight text-ink sm:text-4xl">
              Everyone who <em className="text-electric-600">presented</em>
            </h2>
            {hasWork && (
              <p className="hidden items-center gap-1.5 text-sm text-slate-700 sm:flex">
                <BookOpen aria-hidden className="size-4 text-electric-600" />
                Tap a slide or poster to read it here.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 md:gap-3">
            {kinds.length > 1 && (
              <div role="tablist" aria-label="Talks or posters" className={cn("min-w-0 flex-1 rounded-full border border-navy/10 bg-white p-1 shadow-sm md:flex md:w-auto md:min-w-[17rem] md:flex-none", searching ? "hidden" : "flex")}>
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
                      <span className="relative">{KIND[k].short}</span>
                      <span className={cn("relative rounded-full px-1.5 text-xs tabular-nums", on ? "bg-white/15" : "bg-navy/5")}>{n}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className={cn("flex items-center gap-2", searching ? "flex-1" : "md:flex-1")}>
              {!searching && (
                <button type="button" onClick={() => setSearching(true)} aria-label={`Search ${KIND[kind].tab.toLowerCase()}`} className="grid size-11 shrink-0 place-items-center rounded-full border border-navy/15 bg-white text-ink shadow-sm md:hidden">
                  <Search aria-hidden className="size-4" />
                </button>
              )}
              <label className={cn("relative min-w-0 flex-1 md:block md:max-w-sm", searching ? "block" : "hidden")}>
                <span className="sr-only">Search {KIND[kind].tab.toLowerCase()}</span>
                <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search names, titles, universities"
                  autoFocus={searching}
                  className="min-h-11 w-full rounded-full border border-navy/15 bg-white pl-10 pr-10 text-[16px] [&::-webkit-search-cancel-button]:appearance-none text-ink shadow-sm placeholder:text-slate focus:border-navy/40 focus:outline-none focus:ring-2 focus:ring-electric/30 sm:text-sm"
                />
                {(q || searching) && (
                  <button
                    type="button"
                    onClick={() => {
                      setQ("");
                      setSearching(false);
                    }}
                    aria-label="Clear search"
                    className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-slate hover:text-ink"
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                )}
              </label>
              {online(kind) > 0 && (
                <button
                  type="button"
                  aria-pressed={onlyOnline}
                  onClick={() => setOnlyOnline((v) => !v)}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 font-ui text-sm font-semibold shadow-sm transition-colors",
                    onlyOnline ? "border-electric-600 bg-electric-600 text-paper" : "border-navy/15 bg-white text-ink hover:border-navy/35",
                  )}
                >
                  <FileText aria-hidden className="size-4" />
                  <span className="sr-only sm:not-sr-only">{kind === "oral" ? "Slides online" : "Posters online"}</span>
                  <span className={cn("rounded-full px-1.5 text-xs tabular-nums", onlyOnline ? "bg-white/20" : "bg-navy/5")}>{online(kind)}</span>
                </button>
              )}
            </div>
          </div>

          <div id={`${tabsId}-panel`} role={kinds.length > 1 ? "tabpanel" : undefined} aria-labelledby={kinds.length > 1 ? `${tabsId}-${kind}` : undefined} className="mt-4 sm:mt-6">
            <p className="sr-only" aria-live="polite">
              {people.length} {people.length === 1 ? "presenter" : "presenters"}
            </p>
            {people.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-navy/20 bg-white/60 p-8 text-center text-slate-700">
                <p>{q ? <>Nobody matches &ldquo;{q}&rdquo;.</> : `No ${noun} online yet.`}</p>
                <button type="button" onClick={() => (setQ(""), setOnlyOnline(false))} className="mt-3 inline-flex min-h-11 items-center rounded-full border border-navy/15 bg-white px-4 text-sm font-semibold text-ink hover:border-navy/40">
                  Show everyone
                </button>
              </div>
            ) : (
              <>
                {/* Phones: one card at a time, swipe through the stack. */}
                <div className="md:hidden">
                  <AnimatePresence mode="wait" initial={false}>
                    <m.div key={`${kind}-${onlyOnline}-${query}`} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.3, ease: EASE }}>
                      <CardDeck
                        label={KIND[kind].tab}
                        noun="presenter"
                        cards={people.map((p) => {
                          const w = workOf.get(keyOf(p));
                          return {
                            key: keyOf(p),
                            label: p.fullName,
                            dot: p.award ? "bg-gold-600" : KIND[kind].dot,
                            card: <PresenterCard p={p} work={w} onOpen={() => setOpen(p)} onRead={w ? () => read(w) : undefined} />,
                          };
                        })}
                      />
                    </m.div>
                  </AnimatePresence>
                </div>

                {/* Larger screens: two rows at a time, with pages to flick through. */}
                <div className="hidden md:block">
                  <AnimatePresence mode="wait" initial={false} custom={dir}>
                    <m.ul
                      key={`${kind}-${all ? "all" : at}-${onlyOnline}-${query}-${perPage}`}
                      custom={dir}
                      className="grid gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                      initial="enter"
                      animate="show"
                      exit="leave"
                      variants={{
                        enter: (d: number) => ({ opacity: 0, x: 40 * d }),
                        show: { opacity: 1, x: 0, transition: { duration: 0.45, ease: EASE, staggerChildren: 0.035 } },
                        leave: (d: number) => ({ opacity: 0, x: -40 * d, transition: { duration: 0.2 } }),
                      }}
                    >
                      {shown.map((p) => {
                        const w = workOf.get(keyOf(p));
                        return (
                          <m.li key={keyOf(p)} variants={{ enter: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } } }}>
                            <PresenterCard p={p} work={w} onOpen={() => setOpen(p)} onRead={w ? () => read(w) : undefined} lift />
                          </m.li>
                        );
                      })}
                    </m.ul>
                  </AnimatePresence>

                  {pages > 1 && (
                    <div className="mt-6 flex items-center justify-between gap-4">
                      {all ? (
                        <span />
                      ) : (
                        <nav aria-label={`${KIND[kind].tab} pages`} className="flex items-center gap-1">
                          <button type="button" onClick={() => turn(at - 1)} disabled={at === 0} aria-label="Previous page" className="grid size-11 place-items-center rounded-full border border-navy/15 bg-white text-ink transition-colors hover:border-navy/40 disabled:opacity-35">
                            <ChevronLeft aria-hidden className="size-5" />
                          </button>
                          <ol className="flex items-center">
                            {Array.from({ length: pages }, (_, i) => (
                              <li key={i}>
                                <button
                                  type="button"
                                  onClick={() => turn(i)}
                                  aria-label={`Page ${i + 1} of ${pages}`}
                                  aria-current={i === at ? "page" : undefined}
                                  className="grid size-9 place-items-center rounded-full"
                                >
                                  <span aria-hidden className={cn("block h-2 rounded-full transition-all duration-300", i === at ? "w-6 bg-navy" : "w-2 bg-navy/20 hover:bg-navy/40")} />
                                </button>
                              </li>
                            ))}
                          </ol>
                          <button type="button" onClick={() => turn(at + 1)} disabled={at >= pages - 1} aria-label="Next page" className="grid size-11 place-items-center rounded-full border border-navy/15 bg-white text-ink transition-colors hover:border-navy/40 disabled:opacity-35">
                            <ChevronRight aria-hidden className="size-5" />
                          </button>
                          <span className="ml-2 text-sm tabular-nums text-slate-700">
                            {at * perPage + 1}–{Math.min(people.length, at * perPage + perPage)} of {people.length}
                          </span>
                        </nav>
                      )}
                      <button
                        type="button"
                        onClick={() => setAll((v) => !v)}
                        aria-pressed={all}
                        className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-electric-600 hover:bg-electric/10"
                      >
                        <LayoutGrid aria-hidden className="size-4" /> {all ? "Show in pages" : `Show all ${people.length}`}
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <Profile p={open} work={open ? (workOf.get(keyOf(open)) ?? null) : null} onClose={() => setOpen(null)} onRead={read} />
      <AnimatePresence>
        {reading && (
          <Reader
            key="reader"
            p={reading}
            list={readerList}
            onGo={read}
            onClose={closeReader}
            onProfile={() => {
              const who = presenters.find((x) => keyOf(x) === reading.key) ?? null;
              closeReader();
              setOpen(who);
            }}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

function where(p: StudentPresenter) {
  return [p.roomName, p.talk ? `talk ${p.talk}` : null].filter(Boolean).join(", ");
}

/**
 * A presenter as a card. The top shows their first slide or the top of their
 * poster (tap it to read the whole thing), or a coloured band if their work
 * isn't online. Then their photo, name, university and title. A prize
 * winner's card has a turning metal edge and their prize.
 */
function PresenterCard({ p, work, onOpen, onRead, lift = false }: { p: StudentPresenter; work?: Work; onOpen: () => void; onRead?: () => void; lift?: boolean }) {
  const k = KIND[p.kind];
  const meta = [p.institution, p.yearOfStudy].filter(Boolean).join(", ");
  const award = p.award;
  const readLabel = p.kind === "oral" ? "Read slides" : "See poster";
  const card = (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden bg-white",
        award ? "rounded-[calc(1rem-2px)]" : "rounded-2xl border border-navy/10 shadow-[0_1px_2px_rgba(15,27,46,0.06),0_12px_32px_-16px_rgba(15,27,46,0.25)]",
        lift && !award && "transition-[transform,box-shadow] duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-1 hover:shadow-[0_2px_4px_rgba(15,27,46,0.06),0_24px_48px_-20px_rgba(15,27,46,0.35)] motion-reduce:transition-none motion-reduce:hover:translate-y-0",
      )}
    >
      <div className="relative">
        {work && onRead ? (
          <button type="button" onClick={onRead} className="group/cover relative block w-full overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-electric" aria-label={`${readLabel}: ${p.presentationTitle ?? p.fullName}`}>
            <Thumbnail p={work} cover width={420} aspect="aspect-[2/1]" className="transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover/cover:scale-[1.03] motion-reduce:transition-none" />
            <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-midnight/45 via-transparent to-transparent" />
            <span aria-hidden className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-midnight/85 px-2.5 py-1 text-[0.7rem] font-semibold text-paper shadow-lg backdrop-blur transition-transform duration-300 group-hover/cover:-translate-y-0.5">
              <BookOpen className="size-3.5" /> {readLabel}
            </span>
          </button>
        ) : (
          <div className={cn("relative aspect-[2/1]", award ? cn("award-metal award-sheen") : cn("bg-gradient-to-br", k.band))}>
            <div aria-hidden className={cn("quarter-lattice absolute inset-0", award ? "opacity-20 mix-blend-multiply" : "opacity-40")} />
            <k.Icon aria-hidden className={cn("absolute right-5 top-1/2 size-16 -translate-y-1/2", award ? "text-midnight/15" : "text-white/15")} strokeWidth={1.25} />
          </div>
        )}
        {award ? (
          <span className={cn("award-metal award-sheen absolute left-2.5 top-2.5 z-[2] inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.12em] text-midnight shadow-md", metalClass(award))}>
            <Trophy aria-hidden className="relative z-[2] size-3.5" />
            <span className="relative z-[2]">{AWARD_LABEL[award].label}</span>
          </span>
        ) : null}
        <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-ink shadow-sm backdrop-blur">
          <k.Icon aria-hidden className="size-3.5" />
          {p.kind === "oral" ? (p.talk ? `Talk ${p.talk}` : "Talk") : "Poster"}
        </span>
      </div>
      <div className="relative flex flex-1 flex-col px-4 pb-4 sm:px-5">
        <div className="flex items-end gap-3">
          <Photo p={p} className="-mt-8 size-16 ring-4" />
          <h3 className="min-w-0 pb-0.5 font-display text-[1.25rem] font-medium leading-tight text-ink">{p.fullName}</h3>
        </div>
        {(meta || p.roomName) && (
          <p className="mt-1.5 line-clamp-1 text-sm text-slate-700">
            {meta}
            {p.roomName && (
              <span className="text-slate">
                {meta ? " · " : ""}
                <MapPin aria-hidden className="mb-0.5 inline size-3.5" /> {p.roomName}
              </span>
            )}
          </p>
        )}
        {p.presentationTitle && <p className="mt-2 line-clamp-2 font-display text-[1rem] italic leading-snug text-ink">&ldquo;{p.presentationTitle}&rdquo;</p>}
        <div className={cn("mt-auto grid gap-2 pt-3", onRead && "grid-cols-[1fr_auto]")}>
          {onRead && (
            <button
              type="button"
              onClick={onRead}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-navy px-3 text-sm font-semibold text-paper transition-colors hover:bg-navy-700"
            >
              <BookOpen aria-hidden className="size-4" /> {readLabel}
              <span className="sr-only">: {p.fullName}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpen}
            className={cn(
              "inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border px-4 text-sm font-semibold text-ink transition-colors",
              award ? "border-[var(--m3)]/40 bg-[rgb(var(--glow)/0.12)] hover:bg-[rgb(var(--glow)/0.22)]" : "border-navy/10 bg-paper hover:border-navy/30 hover:bg-paper-200",
            )}
          >
            {onRead ? "Profile" : p.bio ? "Read their profile" : "View profile"}
            <ArrowUpRight aria-hidden className="size-4" />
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
        lift && "transition-transform duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
      )}
    >
      {card}
    </div>
  );
}

/** The full profile, over the page (a sheet from the bottom on phones). */
function Profile({ p, work, onClose, onRead }: { p: StudentPresenter | null; work: Work | null; onClose: () => void; onRead: (w: Work) => void }) {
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
              <button
                type="button"
                onClick={() => onRead(work)}
                className="group mt-5 w-full text-left flex items-stretch overflow-hidden rounded-2xl border border-navy/10 bg-paper transition-colors hover:border-navy/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
              >
                <Thumbnail p={work} width={240} className="w-32 shrink-0 self-center border-r border-navy/10 sm:w-40" />
                <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-4">
                  <span className="eyebrow text-slate">{p.kind === "oral" ? "Their slides" : "Their poster"}</span>
                  <span className="font-semibold text-ink">{p.kind === "oral" ? "Read the slides" : "See the poster"}</span>
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-electric-600">
                    Open it here <ArrowUpRight aria-hidden className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </span>
                </span>
              </button>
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
