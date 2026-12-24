"use client";
import Image from "next/image";
import Link from "next/link";
import { m } from "motion/react";
import { ArrowUpRight, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";
import { Overlay } from "@/components/ui/overlay";
import type { CommitteeMember } from "@/lib/types";
import { SpeakerPortrait } from "@/components/speakers/speaker-portrait";
import { byTeam, committeeHref, contributionList, distinctRole, firstName, metaLine, teamLabel } from "@/lib/committee";
import { cn } from "@/lib/cn";

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * The executive committee as large portrait cards. Every card opens that
 * person's own profile page. Profiles are managed in /admin.
 */
export function ExecutiveCommittee({ members }: { members: CommitteeMember[] }) {
  if (!members.length) {
    return (
      <div className="rounded-2xl border border-dashed border-navy/20 bg-white p-10 text-center">
        <p className="font-display text-xl font-medium text-ink">Committee profiles coming soon</p>
        <p className="mx-auto mt-2 max-w-md text-slate-700">The INSPIRE committee will be introduced here once profiles have been approved.</p>
      </div>
    );
  }
  return (
    <Group id="executive" title="Executive committee" blurb="The students who lead INSPIRE and organised this year's conference." count={members.length}>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {members.map((p, i) => (
          <m.li key={p.id} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, delay: (i % 4) * 0.08, ease: EASE }}>
            <Link href={committeeHref(p)} className="group relative block overflow-hidden rounded-2xl bg-midnight text-paper">
              <CommitteePhoto member={p} priority={i < 4} sizes="(min-width: 1024px) 25vw, 50vw" className="aspect-[3/4] transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.04] sm:aspect-[4/5]" />
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-midnight via-midnight/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-3 sm:p-5">
                <span className="block font-ui text-[0.62rem] font-semibold uppercase leading-snug tracking-[0.16em] text-gold-300 sm:text-xs">{p.role}</span>
                <span className="mt-1 block font-display text-[1.05rem] leading-tight sm:text-2xl">{p.name}</span>
                {p.institution && <span className="mt-1 line-clamp-1 text-[0.7rem] leading-snug text-paper/75 sm:text-sm">{p.institution}</span>}
                <span className="mt-2 inline-flex items-center gap-1 text-[0.72rem] font-semibold text-paper/85 transition-colors group-hover:text-gold-300 sm:mt-3 sm:text-sm">
                  View profile <ArrowUpRight aria-hidden className="size-3.5 transition-transform group-hover:-translate-y-0.5" />
                </span>
              </div>
            </Link>
          </m.li>
        ))}
      </ul>
    </Group>
  );
}

/**
 * The supporting committee as one compact portrait grid, kept apart from
 * the executive. Chips filter it by team; every card has the same shape
 * whatever is filled in. A card opens that person's profile in an overlay,
 * with arrows to step through whoever is shown.
 */
export function SupportingCommittee({ members }: { members: CommitteeMember[] }) {
  const teams = byTeam(members);
  const [only, setOnly] = useState<string>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const close = useCallback(() => setOpenId(null), []);
  if (!members.length) return null;
  const shown = (only === "all" ? teams : teams.filter((t) => t.key === only)).flatMap((t) => t.members);
  const at = shown.findIndex((p) => p.id === openId);
  const open = at >= 0 ? shown[at] : null;
  const go = (d: 1 | -1) => setOpenId(shown[(at + d + shown.length) % shown.length].id);
  return (
    <Group id="supporting" title="Supporting committee" blurb="The academic, publicity, finance and logistics teams who made the day happen." count={members.length}>
      {teams.length > 1 && (
        <div role="group" aria-label="Show team" className="snap-row -mx-5 mt-4 flex gap-1.5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          {[{ key: "all", label: "Everyone", members }, ...teams].map((t) => {
            const on = only === t.key;
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={on}
                onClick={() => setOnly(t.key)}
                className={cn(
                  "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3.5 font-ui text-sm font-semibold transition-colors",
                  on ? "bg-midnight text-paper" : "bg-white text-slate-700 ring-1 ring-navy/10 hover:text-ink",
                )}
              >
                {t.key === "supporting_committee" ? "Other roles" : t.label}
                <span className={cn("text-xs tabular-nums", on ? "text-paper/65" : "text-slate")}>{t.members.length}</span>
              </button>
            );
          })}
        </div>
      )}
      <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-6">
        {shown.map((p, i) => {
          const role = distinctRole(p);
          const team = p.team && p.team !== "supporting_committee" ? teamLabel(p.team) : null;
          const meta = metaLine(p);
          return (
            <m.li key={`${only}-${p.id}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: Math.min(i, 12) * 0.03, ease: EASE }}>
              <button type="button" onClick={() => setOpenId(p.id)} aria-haspopup="dialog" className="group block w-full text-left">
                <span className="relative block overflow-hidden rounded-xl bg-navy-700">
                  <CommitteePhoto member={p} sizes="(min-width: 1024px) 16vw, (min-width: 640px) 25vw, 50vw" className="aspect-square transition-transform duration-500 sm:aspect-[4/5] ease-[var(--ease-out-expo)] group-hover:scale-[1.04] [&>span]:text-3xl" />
                  <span aria-hidden className="absolute inset-0 rounded-xl ring-1 ring-inset ring-navy/10" />
                </span>
                <span className="mt-2.5 block truncate font-display text-[1.02rem] leading-tight text-ink group-hover:text-electric-600 sm:text-lg">{p.name}</span>
                <span className="mt-0.5 block truncate text-[0.78rem] font-semibold text-electric-600">{role ?? team ?? "Supporting committee"}</span>
                <span className="mt-0.5 block truncate text-xs text-slate-700">{meta || "\u00a0"}</span>
              </button>
            </m.li>
          );
        })}
      </ul>
      <Overlay open={Boolean(open)} onClose={close} labelledBy="committee-overlay-name">
        {open && <MemberSheet p={open} n={at + 1} total={shown.length} onPrev={() => go(-1)} onNext={() => go(1)} />}
      </Overlay>
    </Group>
  );
}

/** One supporting committee member, inside the overlay. */
function MemberSheet({ p, n, total, onPrev, onNext }: { p: CommitteeMember; n: number; total: number; onPrev: () => void; onNext: () => void }) {
  const contributions = contributionList(p.contributions);
  const team = p.team && p.team !== "supporting_committee" ? teamLabel(p.team) : null;
  return (
    <>
      <div className="relative overflow-hidden bg-midnight px-5 pb-5 pt-6 text-paper sm:px-7 sm:pt-7">
        <div aria-hidden className="grid-lines absolute inset-0 opacity-60" />
        <div aria-hidden className="absolute -right-24 -top-24 size-64 rounded-full bg-electric-600/25 blur-3xl" />
        <div className="relative flex items-end gap-4 pr-10 sm:gap-5">
          <CommitteePhoto member={p} sizes="128px" className="aspect-[4/5] w-24 shrink-0 rounded-xl ring-1 ring-white/15 sm:w-28 [&>span]:text-3xl" />
          <div className="min-w-0 pb-0.5">
            <p className="flex flex-wrap gap-1.5">
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-ui text-[0.68rem] font-semibold">Supporting committee</span>
              {team && <span className="rounded-full border border-white/20 px-2.5 py-0.5 font-ui text-[0.68rem] font-semibold text-paper/85">{team}</span>}
            </p>
            <h2 id="committee-overlay-name" className="mt-2 font-display text-2xl font-normal leading-tight sm:text-3xl">
              {p.name}
            </h2>
            <p className="mt-1 font-display text-base italic text-gold-300">{distinctRole(p) ?? team ?? "Supporting committee"}</p>
            {metaLine(p) && <p className="mt-0.5 text-sm text-paper/70">{metaLine(p)}</p>}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7 sm:py-6">
        <h3 className="eyebrow text-electric-600">About {firstName(p.name)}</h3>
        <div className="mt-2 space-y-3 text-[0.98rem] leading-relaxed text-slate-700">
          {p.bio ? p.bio.split(/\n{2,}/).map((t, k) => <p key={k}>{t}</p>) : <p className="text-slate">Biography to follow.</p>}
        </div>
        {contributions.length > 0 && (
          <>
            <h3 className="eyebrow mt-6 text-electric-600">Contributions to INSPIRE 2026</h3>
            <ol className="mt-2 divide-y divide-navy/[0.08] rounded-xl border border-navy/10">
              {contributions.map((c, k) => (
                <li key={k} className="flex gap-3 px-3.5 py-2.5">
                  <span aria-hidden className="w-6 shrink-0 font-display text-lg font-light tabular-nums text-gold-700">
                    {String(k + 1).padStart(2, "0")}
                  </span>
                  <span className="text-[0.95rem] leading-relaxed text-ink">{c}</span>
                </li>
              ))}
            </ol>
          </>
        )}
        {p.links.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-2">
            {p.links.map((l) => (
              <li key={l.url}>
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-navy/15 px-4 text-sm font-medium text-ink hover:border-navy/35">
                  {l.label} <ExternalLink aria-hidden className="size-3.5" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {total > 1 && (
        <div className="flex items-center justify-between gap-3 border-t border-navy/10 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={onPrev} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink hover:bg-paper">
            <ChevronLeft aria-hidden className="size-4" /> Previous
          </button>
          <span className="text-xs tabular-nums text-slate" aria-live="polite">
            {n} of {total}
          </span>
          <button type="button" onClick={onNext} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink hover:bg-paper">
            Next <ChevronRight aria-hidden className="size-4" />
          </button>
        </div>
      )}
    </>
  );
}

function Group({ id, title, blurb, count, children }: { id: string; title: string; blurb: string; count: number; children: ReactNode }) {
  return (
    <section aria-labelledby={`committee-${id}`}>
      <div className="flex items-end justify-between gap-4 border-b border-navy/10 pb-2.5">
        <div>
          <h2 id={`committee-${id}`} className="font-display text-2xl font-normal text-ink sm:text-3xl">
            {title}
          </h2>
          <p className="mt-0.5 text-sm text-slate-700">{blurb}</p>
        </div>
        <span aria-hidden className="font-display text-3xl font-light tabular-nums text-slate/60 sm:text-4xl">
          {String(count).padStart(2, "0")}
        </span>
      </div>
      {children}
    </section>
  );
}

/** A committee photo framed from the top, so heads are never cropped; a monogram when there is none. */
export function CommitteePhoto({ member, className, sizes, priority = false }: { member: CommitteeMember; className?: string; sizes: string; priority?: boolean }) {
  if (!member.photoUrl) return <SpeakerPortrait name={member.name} url={null} className={className} />;
  // Team members' account photos are short-lived signed links, which the image optimiser can't fetch.
  if (member.photoUrl.includes("/object/sign/")) {
    return (
      <div className={cn("relative overflow-hidden bg-navy-700", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={member.photoUrl} alt={`${member.name}, ${member.role}`} loading={priority ? "eager" : "lazy"} decoding="async" className="absolute inset-0 size-full object-cover object-top" />
      </div>
    );
  }
  return (
    <div className={cn("relative overflow-hidden bg-navy-700", className)}>
      <Image src={member.photoUrl} alt={`${member.name}, ${member.role}`} fill sizes={sizes} priority={priority} className="object-cover object-top" />
    </div>
  );
}
