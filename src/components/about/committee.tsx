"use client";
import Image from "next/image";
import Link from "next/link";
import { m } from "motion/react";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import type { CommitteeMember } from "@/lib/types";
import { SpeakerPortrait } from "@/components/speakers/speaker-portrait";
import { byTeam, committeeHref } from "@/lib/committee";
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

/** The supporting committee, team by team, as a lighter grid kept apart from the executive. */
export function SupportingCommittee({ members }: { members: CommitteeMember[] }) {
  if (!members.length) return null;
  const teams = byTeam(members);
  return (
    <Group id="supporting" title="Supporting committee" blurb="The academic, publicity, finance and logistics teams who made the day happen." count={members.length}>
      <div className="mt-5 space-y-7 sm:mt-8 sm:space-y-10">
        {teams.map((t) => (
          <section key={t.key} aria-labelledby={`team-${t.key}`}>
            <h3 id={`team-${t.key}`} className="flex items-center gap-3 font-ui text-xs font-semibold uppercase tracking-[0.2em] text-electric-600">
              {t.label}
              <span className="h-px flex-1 bg-navy/10" aria-hidden />
              <span className="tabular-nums text-slate">{t.members.length}</span>
            </h3>
            <ul className="mt-3 grid gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {t.members.map((p, i) => (
                <m.li key={p.id} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: (i % 3) * 0.06, ease: EASE }}>
                  <Link
                    href={committeeHref(p)}
                    className="group flex h-full items-center gap-3 rounded-xl border border-navy/10 bg-white p-2.5 transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-0.5 hover:border-navy/20 hover:shadow-[0_20px_40px_-28px_rgb(26_49_84/0.6)] sm:gap-4 sm:p-3"
                  >
                    <CommitteePhoto member={p} sizes="80px" className="size-16 shrink-0 rounded-xl sm:size-20 [&>span]:text-2xl" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-[1.05rem] leading-tight text-ink sm:text-lg">{p.name}</span>
                      <span className="mt-0.5 line-clamp-2 text-[0.78rem] font-semibold leading-snug text-electric-600">{p.role}</span>
                      {(p.institution || p.yearOfStudy) && <span className="mt-0.5 line-clamp-1 text-xs text-slate-700">{[p.institution, p.yearOfStudy].filter(Boolean).join(" · ")}</span>}
                    </span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-slate transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </m.li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Group>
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
