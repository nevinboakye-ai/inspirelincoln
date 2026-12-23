"use client";
import { m, useReducedMotion } from "motion/react";
import { ArrowUpRight, ChevronLeft, ChevronRight, MapPin, Mic, Presentation as PosterIcon, Trophy, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { AWARD_LABEL, PRIZE_NAME } from "@/lib/awards";
import { cn } from "@/lib/cn";
import { initials } from "@/lib/card";
import { lockScroll } from "@/lib/scroll-lock";
import type { Presentation } from "@/lib/types";
import { PresentationViewer } from "./viewer";

/**
 * Reads one presenter's slides or poster over the Presenters page, filling
 * the screen. The work takes the space; who made it sits beside it on large
 * screens and in a slim bar underneath on phones. Arrows in the top bar move
 * to the next or previous presenter's work in the same group.
 */
export function Reader({
  p,
  list,
  onGo,
  onClose,
  onProfile,
}: {
  p: Presentation;
  /** The group being browsed, in order, for next and previous. */
  list: Presentation[];
  onGo: (next: Presentation) => void;
  onClose: () => void;
  onProfile: () => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();
  const at = list.findIndex((x) => x.key === p.key);
  const prev = at > 0 ? list[at - 1] : null;
  const next = at >= 0 && at < list.length - 1 ? list[at + 1] : null;
  const noun = p.kind === "oral" ? "slides" : "poster";
  const meta = [p.institution, p.yearOfStudy].filter(Boolean).join(", ");
  const where = [p.roomName, p.talk ? `talk ${p.talk}` : null].filter(Boolean).join(", ");
  const Icon = p.kind === "oral" ? Mic : PosterIcon;

  useEffect(() => {
    const release = lockScroll();
    const restore = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      release();
      document.removeEventListener("keydown", onKey);
      restore?.focus?.();
    };
  }, [onClose]);

  const step = "grid size-11 shrink-0 place-items-center rounded-full text-paper transition-colors hover:bg-white/10 disabled:opacity-30";

  return (
    <m.div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      initial={reduce ? false : { opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-[80] flex flex-col bg-midnight pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-paper"
    >
      <header className="flex shrink-0 items-center gap-1 border-b border-white/10 px-1.5 py-1 sm:gap-3 sm:px-3">
        <button ref={closeRef} type="button" onClick={onClose} className={step} aria-label="Close and go back to the presenters">
          <X aria-hidden className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="truncate font-display text-base leading-tight sm:text-lg">
            {p.title ?? (p.kind === "oral" ? "Oral presentation" : "Research poster")}
          </h2>
          <p className="truncate text-xs text-paper/60 sm:text-sm">
            {p.fullName}
            {p.institution ? ` · ${p.institution}` : ""}
          </p>
        </div>
        {list.length > 1 && (
          <nav aria-label={`Other presenters' ${p.kind === "oral" ? "slides" : "posters"}`} className="flex items-center">
            <button type="button" className={step} disabled={!prev} onClick={() => prev && onGo(prev)} aria-label={prev ? `Previous: ${prev.fullName}` : "Previous"}>
              <ChevronLeft aria-hidden className="size-5" />
            </button>
            <span className="hidden min-w-14 text-center font-ui text-xs tabular-nums text-paper/60 sm:block">
              {at + 1} / {list.length}
            </span>
            <button type="button" className={step} disabled={!next} onClick={() => next && onGo(next)} aria-label={next ? `Next: ${next.fullName}` : "Next"}>
              <ChevronRight aria-hidden className="size-5" />
            </button>
          </nav>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-h-0 flex-1 flex-col">
          <PresentationViewer key={p.key} p={p} fill />
        </div>

        {/* Large screens: who made it, beside the work. */}
        <aside aria-label={`About ${p.fullName}`} className="hidden overflow-y-auto border-l border-white/10 p-6 lg:block">
          <Face p={p} className="size-20 text-2xl" />
          <p className="mt-4 font-display text-2xl leading-tight">{p.fullName}</p>
          {meta && <p className="mt-1 text-sm text-paper/65">{meta}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 font-semibold uppercase tracking-[0.12em] text-paper/80">
              <Icon aria-hidden className="size-3.5" /> {p.kind === "oral" ? "Talk" : "Poster"}
            </span>
            {where && (
              <span className="inline-flex items-center gap-1 text-paper/60">
                <MapPin aria-hidden className="size-3.5" /> {where}
              </span>
            )}
          </div>
          {p.award && (
            <div className={cn("mt-5 rounded-xl border border-[var(--m3)]/50 bg-[rgb(var(--glow)/0.12)] p-4", `metal-${p.award}`)}>
              <p className="flex items-center gap-1.5 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-[var(--m1)]">
                <Trophy aria-hidden className="size-4" /> {PRIZE_NAME[p.kind]}: {AWARD_LABEL[p.award].label}
              </p>
              {p.citation && <p className="mt-2 text-sm leading-relaxed text-paper/80">&ldquo;{p.citation}&rdquo;</p>}
            </div>
          )}
          {p.bio && <p className="mt-5 line-clamp-[8] whitespace-pre-line text-sm leading-relaxed text-paper/75">{p.bio}</p>}
          <button
            type="button"
            onClick={onProfile}
            className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/20 text-sm font-semibold transition-colors hover:border-white/50 hover:bg-white/5"
          >
            Their full profile <ArrowUpRight aria-hidden className="size-4" />
          </button>
          <p className="mt-6 text-xs leading-relaxed text-paper/45">
            {p.kind === "oral" ? "These slides are" : "This poster is"} {p.fullName}&apos;s own research. Please credit them if you refer to it.
          </p>
        </aside>

        {/* Phones and tablets: a slim bar, so the work keeps the screen. */}
        <div className="flex shrink-0 items-center gap-3 border-t border-white/10 px-3 py-2 lg:hidden">
          <Face p={p} className="size-10 text-sm" />
          <p className="min-w-0 flex-1 leading-tight">
            <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
              {p.award && <Trophy aria-label={AWARD_LABEL[p.award].label} className="size-3.5 shrink-0 text-gold-300" />}
              <span className="truncate">{p.fullName}</span>
            </span>
            {meta && <span className="block truncate text-xs text-paper/60">{meta}</span>}
          </p>
          <button
            type="button"
            onClick={onProfile}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-white/20 px-4 text-sm font-semibold hover:bg-white/5"
          >
            Profile <span className="sr-only">of {p.fullName}, and about their {noun}</span>
          </button>
        </div>
      </div>
    </m.div>
  );
}

function Face({ p, className }: { p: Presentation; className?: string }) {
  if (p.photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={p.photoUrl} alt="" className={cn("shrink-0 rounded-full object-cover ring-2 ring-white/20", className)} />;
  }
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-full font-display font-semibold ring-2 ring-white/20", p.kind === "oral" ? "bg-gold-300 text-midnight" : "bg-cyan text-navy", className)}>
      {initials(p.fullName)}
    </span>
  );
}
