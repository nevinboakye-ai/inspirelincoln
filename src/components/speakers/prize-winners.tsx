"use client";
import { m } from "motion/react";
import { ArrowUpRight, BookOpen, Mic, Presentation, Sparkle, Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { AWARD_LABEL, PRIZE_NAME, awardsFirst, type Award } from "@/lib/awards";
import { cn } from "@/lib/cn";
import { SnapRow } from "@/components/ui/snap-row";
import type { StudentPresenter } from "@/lib/types";

const EASE = [0.16, 1, 0.3, 1] as const;

type Winner = StudentPresenter & { award: Award };

export const metalClass = (a: Award) => `metal-${a}`;

/**
 * A laurel branch that curves up the side of a photo, drawn stem first and
 * then leaf by leaf. The arc's centre sits 10 units past the right edge, so
 * place the branch overlapping the photo. Mirror it for the right-hand side.
 */
export function Laurel({ side, className }: { side: "left" | "right"; className?: string }) {
  const cx = 70;
  const cy = 55;
  const r = 58;
  const pt = (deg: number, rad = r) => {
    const a = (deg * Math.PI) / 180;
    return { x: cx + Math.cos(a) * rad, y: cy - Math.sin(a) * rad };
  };
  const from = pt(245);
  const to = pt(122);
  const leaves = Array.from({ length: 9 }, (_, i) => {
    const deg = 238 - i * 13.5;
    const out = i % 2 === 0;
    const c = pt(deg, r + (out ? 6 : -5));
    // Lean each leaf along the stem, toward the tip, and away from it.
    const rot = -deg + 180 + (out ? -28 : 28);
    return { ...c, rot, i, len: 8.5 - i * 0.35 };
  });
  return (
    <svg aria-hidden viewBox="0 0 60 110" className={cn("pointer-events-none overflow-visible", side === "right" && "-scale-x-100", className)}>
      <m.path
        d={`M ${from.x.toFixed(2)} ${from.y.toFixed(2)} A ${r} ${r} 0 0 1 ${to.x.toFixed(2)} ${to.y.toFixed(2)}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.9, ease: EASE, delay: 0.2 }}
      />
      {leaves.map((l) => (
        <g key={l.i} transform={`translate(${l.x.toFixed(2)} ${l.y.toFixed(2)}) rotate(${l.rot.toFixed(1)})`}>
          <m.ellipse
            cx="0"
            cy="0"
            rx={(l.len * 0.42).toFixed(2)}
            ry={l.len.toFixed(2)}
            fill="currentColor"
            initial={{ opacity: 0, scale: 0.2 }}
            whileInView={{ opacity: l.i % 2 ? 0.75 : 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.45, ease: EASE, delay: 0.4 + l.i * 0.07 }}
          />
        </g>
      ))}
    </svg>
  );
}

/** Small four-pointed stars that twinkle around a winner. */
function Sparkles({ className }: { className?: string }) {
  const spots = [
    { l: "8%", t: "14%", s: 14, d: 0 },
    { l: "88%", t: "10%", s: 18, d: 0.9 },
    { l: "78%", t: "44%", s: 10, d: 1.7 },
    { l: "14%", t: "58%", s: 11, d: 2.3 },
    { l: "52%", t: "6%", s: 9, d: 1.2 },
    { l: "92%", t: "72%", s: 12, d: 0.4 },
  ];
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0", className)}>
      {spots.map((p, i) => (
        <Sparkle key={i} className="award-twinkle absolute fill-current opacity-60" style={{ left: p.l, top: p.t, width: p.s, height: p.s, animationDelay: `${p.d}s` }} strokeWidth={0} />
      ))}
    </div>
  );
}

/** The medal: a metal disc with the place on it, that settles into place. */
export function Medal({ award, size = "lg" }: { award: Award; size?: "sm" | "lg" }) {
  const big = size === "lg";
  return (
    <m.span
      aria-hidden
      initial={{ scale: 0.4, rotate: -40, opacity: 0 }}
      whileInView={{ scale: 1, rotate: 0, opacity: 1 }}
      viewport={{ once: true }}
      transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.35 }}
      className={cn("relative block shrink-0", metalClass(award), big ? "size-16" : "size-11")}
    >
      <span className="award-float relative grid size-full place-items-center rounded-full">
        <span className="award-metal award-sheen absolute inset-0 rounded-full shadow-[inset_0_2px_3px_rgb(255_255_255/0.7),inset_0_-3px_6px_rgb(0_0_0/0.25),0_8px_18px_-8px_rgb(0_0_0/0.6)]" />
        <span className="absolute inset-[18%] rounded-full border border-black/10 shadow-[inset_0_1px_2px_rgb(0_0_0/0.2)]" />
        <span className="relative z-[2] flex flex-col items-center leading-none text-midnight">
          {award === "winner" ? <Trophy className={big ? "size-6" : "size-4"} strokeWidth={2.2} /> : <span className={cn("font-display font-semibold", big ? "text-lg" : "text-sm")}>{AWARD_LABEL[award].place}</span>}
        </span>
      </span>
    </m.span>
  );
}

/** "Best poster · Winner", as a small metal ribbon. */
export function AwardChip({ p, className }: { p: Pick<Winner, "award">; className?: string }) {
  return (
    <span className={cn("award-metal award-sheen relative inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.7rem] font-bold uppercase tracking-[0.12em] text-midnight shadow-sm", metalClass(p.award), className)}>
      <Trophy aria-hidden className="relative z-[2] size-3.5" />
      <span className="relative z-[2]">{AWARD_LABEL[p.award].label}</span>
    </span>
  );
}

function Photo({ p, className, children }: { p: Winner; className?: string; children?: ReactNode }) {
  return (
    <span className={cn("relative block shrink-0 rounded-full p-[3px]", metalClass(p.award), "award-frame", className)}>
      <span className="block size-full overflow-hidden rounded-full bg-midnight">
        {p.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.photoUrl} alt={`Photo of ${p.fullName}`} loading="lazy" decoding="async" className="size-full object-cover" />
        ) : (
          <span aria-hidden className="award-text grid size-full place-items-center font-display text-3xl font-semibold">
            {p.fullName
              .split(/\s+/)
              .map((w) => w[0])
              .slice(0, 2)
              .join("")
              .toUpperCase()}
          </span>
        )}
      </span>
      {children}
    </span>
  );
}

/** The winner of a prize: a dark card with a turning metal edge, laurels and a medal. */
function FeatureCard({ p, onOpen, onRead, index }: { p: Winner; onOpen: () => void; onRead?: () => void; index: number }) {
  const KindIcon = p.kind === "oral" ? Mic : Presentation;
  return (
    <m.article
      initial={{ opacity: 0, y: 36, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: "-60px 0px" }}
      transition={{ duration: 0.8, ease: EASE, delay: index * 0.12 }}
      className={cn("award-frame award-glow group relative h-full rounded-[1.75rem] p-[2px]", metalClass(p.award))}
    >
      <div className="relative flex h-full flex-col overflow-hidden rounded-[calc(1.75rem-2px)] bg-midnight px-5 pb-5 pt-5 text-paper sm:px-8 sm:pb-8 sm:pt-6">
        <div aria-hidden className="absolute inset-x-0 -top-24 h-72 bg-[radial-gradient(closest-side,rgb(var(--glow)/0.35),transparent)]" />
        <div aria-hidden className="quarter-lattice absolute inset-0 opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent_75%)]" />
        <Sparkles className="text-[rgb(var(--glow))]" />

        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-paper/70">
              <KindIcon aria-hidden className="size-3.5" />
              {PRIZE_NAME[p.kind]}
            </p>
            <p className="award-text mt-1 font-display text-[1.7rem] font-normal leading-none sm:text-4xl">{AWARD_LABEL[p.award].label}</p>
          </div>
          <Medal award={p.award} />
        </div>

        <div className="relative mt-4 flex flex-col items-center text-center sm:mt-6">
          <div className="relative">
            <Laurel side="left" className="absolute -left-[30px] top-1/2 h-32 w-[70px] -translate-y-1/2 text-[rgb(var(--glow))] sm:-left-[38px] sm:h-40 sm:w-[87px]" />
            <Laurel side="right" className="absolute -right-[30px] top-1/2 h-32 w-[70px] -translate-y-1/2 text-[rgb(var(--glow))] sm:-right-[38px] sm:h-40 sm:w-[87px]" />
            <Photo p={p} className="size-24 sm:size-32 transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.04] motion-reduce:transition-none" />
          </div>
          <h3 className="mt-4 font-display text-[1.5rem] font-normal leading-tight text-paper sm:mt-6 sm:text-[1.75rem]">{p.fullName}</h3>
          {(p.institution || p.yearOfStudy) && <p className="mt-1 text-sm text-paper/70">{[p.institution, p.yearOfStudy].filter(Boolean).join(", ")}</p>}
          {p.presentationTitle && <p className="mt-3 line-clamp-4 max-w-md font-display text-lg italic leading-snug text-paper/90 sm:mt-4 sm:line-clamp-none">&ldquo;{p.presentationTitle}&rdquo;</p>}
        </div>

        {p.citation && (
          <figure className="relative mx-auto mt-5 max-w-md rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4 text-center backdrop-blur-sm">
            <figcaption className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-paper/60">From the judges</figcaption>
            <blockquote className="mt-1.5 text-sm leading-relaxed text-paper/85">{p.citation}</blockquote>
          </figure>
        )}

        <div className="relative mt-auto flex gap-2 pt-4 sm:pt-6">
          {onRead && (
            <button
              type="button"
              onClick={onRead}
              className={cn(
                "award-metal award-sheen relative inline-flex min-h-11 flex-1 items-center justify-between gap-2 rounded-xl px-4 text-sm font-semibold text-midnight shadow-sm transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                metalClass(p.award),
              )}
            >
              <span className="relative z-[2]">{p.kind === "oral" ? "Read the slides" : "See the poster"}</span>
              <BookOpen aria-hidden className="relative z-[2] size-4" />
              <span className="sr-only">: {p.fullName}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpen}
            className={cn(
              "relative inline-flex min-h-11 items-center justify-between gap-2 rounded-xl text-sm font-semibold transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
              onRead
                ? "border border-white/20 px-4 text-paper hover:border-white/50"
                : cn("award-metal award-sheen w-full px-4 text-midnight shadow-sm", metalClass(p.award)),
            )}
          >
            <span className="relative z-[2]">{onRead ? "Profile" : "Read their profile"}</span>
            <ArrowUpRight aria-hidden className="relative z-[2] size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            <span className="sr-only">: {p.fullName}</span>
          </button>
        </div>
      </div>
    </m.article>
  );
}

/** A runner-up or highly commended: lighter, with the same metal edge. */
function HonourCard({ p, onOpen, index }: { p: Winner; onOpen: () => void; index: number }) {
  return (
    <m.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px 0px" }}
      transition={{ duration: 0.7, ease: EASE, delay: index * 0.08 }}
      className={cn("award-frame award-glow group relative h-full rounded-2xl p-[1.5px]", metalClass(p.award))}
    >
      <button
        type="button"
        onClick={onOpen}
        className="relative flex h-full w-full items-center gap-4 overflow-hidden rounded-[calc(1rem-1.5px)] bg-white p-4 text-left transition-colors hover:bg-paper"
      >
        <Photo p={p} className="size-16" />
        <span className="min-w-0 flex-1">
          <span className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-slate">{PRIZE_NAME[p.kind]}</span>
          <span className="block font-display text-lg font-medium leading-tight text-ink">{p.fullName}</span>
          {p.institution && <span className="block truncate text-sm text-slate-700">{p.institution}</span>}
        </span>
        <Medal award={p.award} size="sm" />
        <span className="sr-only">
          , {AWARD_LABEL[p.award].label}. Read their profile.
        </span>
      </button>
    </m.article>
  );
}

/**
 * The prize winners, above everyone else on the Presenters page. Winners get
 * a feature card each; runners-up and highly commended a smaller one.
 */
export function PrizeWinners({
  presenters,
  onOpen,
  onRead,
}: {
  presenters: StudentPresenter[];
  onOpen: (p: StudentPresenter) => void;
  /** Opens their slides or poster, for winners whose work is on the website. */
  onRead?: (p: StudentPresenter) => (() => void) | undefined;
}) {
  const won = awardsFirst(presenters.filter((p): p is Winner => p.award !== null));
  if (!won.length) return null;
  const winners = won.filter((p) => p.award === "winner");
  const honours = won.filter((p) => p.award !== "winner");
  return (
    <section id="winners" aria-labelledby="prize-winners" className="relative mb-8 scroll-mt-[calc(var(--header-h)+12px)] sm:mb-16">
      <m.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, ease: EASE }} className="max-w-2xl">
        <p className="eyebrow inline-flex items-center gap-2 text-electric-600">
          <Trophy aria-hidden className="size-4" /> Prize winners
        </p>
        <h2 id="prize-winners" className="mt-1.5 font-display text-[1.85rem] font-normal leading-[1.02] text-ink sm:text-5xl">
          Celebrating this year&apos;s <em className="text-gold-600">best research</em>
        </h2>
        <p className="mt-2 text-sm text-slate-700 sm:text-base">Chosen by our judging panel from every talk and poster presented on the day.</p>
      </m.div>

      {/* Phones: every prize in one sideways row, so the winners fit on one screen. */}
      <SnapRow label="Prize winners" className="mt-4 md:hidden" itemClassName="w-[82%]">
        {won.map((p, i) =>
          p.award === "winner" ? (
            <FeatureCard key={`${p.kind}-${p.id}`} p={p} index={0} onOpen={() => onOpen(p)} onRead={onRead?.(p)} />
          ) : (
            <HonourCard key={`${p.kind}-${p.id}`} p={p} index={i} onOpen={() => onOpen(p)} />
          ),
        )}
      </SnapRow>

      <div className="hidden md:block">
        {winners.length > 0 && (
          <ul className={cn("mt-8 grid gap-5", winners.length > 1 && "grid-cols-2", winners.length > 2 && "xl:grid-cols-4")}>
            {winners.map((p, i) => (
              <li key={`${p.kind}-${p.id}`} className={cn(winners.length === 1 && "mx-auto w-full max-w-xl")}>
                <FeatureCard p={p} index={i} onOpen={() => onOpen(p)} onRead={onRead?.(p)} />
              </li>
            ))}
          </ul>
        )}
        {honours.length > 0 && (
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {honours.map((p, i) => (
              <li key={`${p.kind}-${p.id}`}>
                <HonourCard p={p} index={i} onOpen={() => onOpen(p)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
