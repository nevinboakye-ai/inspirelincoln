"use client";
import Link from "next/link";
import { AnimatePresence, m } from "motion/react";
import { ChevronRight, Mic, Search, Shapes, HeartHandshake } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import type { Speaker } from "@/lib/types";
import { SPEAKER_ROLE_LABEL, SPEAKER_ROLE_ONE, type SpeakerRole, type SpeakerRoles } from "@/lib/speaker-roles";
import { workshopColour } from "@/lib/workshops/colours";
import { SpeakerPortrait } from "./speaker-portrait";
import { cn } from "@/lib/cn";

const ORDER: SpeakerRole[] = ["keynote", "workshop", "support"];
const ICON: Record<SpeakerRole, ReactNode> = {
  keynote: <Mic aria-hidden className="size-4" />,
  workshop: <Shapes aria-hidden className="size-4" />,
  support: <HeartHandshake aria-hidden className="size-4" />,
};
const BLURB: Record<SpeakerRole, string> = {
  keynote: "Opened and anchored the day with the main-stage talks.",
  workshop: "Ran the six small-group workshops.",
  support: "Professionals who gave their time to support the day and its delegates.",
};

const role = (roles: Record<string, SpeakerRoles>, id: string): SpeakerRoles => roles[id] ?? { roles: ["support"], workshops: [] };
const line = (s: Speaker) => [s.position, s.institution].filter(Boolean).join(", ");

/**
 * The people who took part, in three groups: keynote speakers, workshop
 * leads and supporting staff. Someone in two groups is shown in both, and
 * each card says what else they did.
 */
export function SpeakerDirectory({ speakers, roles }: { speakers: Speaker[]; roles: Record<string, SpeakerRoles> }) {
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<SpeakerRole | "all">("all");

  const groups = useMemo(() => {
    const by = (r: SpeakerRole) => speakers.filter((s) => role(roles, s.id).roles.includes(r));
    const leads = by("workshop").sort((a, b) => (role(roles, a.id).workshops[0]?.number ?? 99) - (role(roles, b.id).workshops[0]?.number ?? 99));
    return { keynote: by("keynote"), workshop: leads, support: by("support") } satisfies Record<SpeakerRole, Speaker[]>;
  }, [speakers, roles]);

  const matches = useMemo(() => (q ? speakers.filter((s) => s.fullName.toLowerCase().includes(q.toLowerCase())) : []), [speakers, q]);
  const shown = ORDER.filter((r) => groups[r].length && (only === "all" || only === r));

  return (
    <div>
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
        <div role="group" aria-label="Show" className="snap-row -mx-5 flex gap-1.5 overflow-x-auto px-5 md:mx-0 md:px-0">
          {(["all", ...ORDER] as const)
            .filter((r) => r === "all" || groups[r].length)
            .map((r) => {
              const on = only === r && !q;
              return (
                <button
                  key={r}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setOnly(r);
                    setQ("");
                  }}
                  className={cn(
                    "tap inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 font-ui text-sm font-semibold transition-colors",
                    on ? "bg-midnight text-paper" : "bg-white text-slate-700 ring-1 ring-navy/10 hover:text-ink",
                  )}
                >
                  {r !== "all" && <span className={on ? "text-gold-300" : "text-slate"}>{ICON[r]}</span>}
                  {r === "all" ? "Everyone" : SPEAKER_ROLE_LABEL[r]}
                  {r !== "all" && <span className={cn("text-xs tabular-nums", on ? "text-paper/70" : "text-slate")}>{groups[r].length}</span>}
                </button>
              );
            })}
        </div>
        <label className="relative md:w-64">
          <span className="sr-only">Search by name</span>
          <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" className="h-11 w-full rounded-full border border-navy/15 bg-white pl-11 pr-4 text-ink placeholder:text-slate" />
        </label>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <m.div key={q ? "search" : only} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
          {q ? (
            <div className="mt-5">
              <p aria-live="polite" className="text-sm text-slate">
                {matches.length} {matches.length === 1 ? "person" : "people"}
              </p>
              {matches.length ? (
                <ul className="bento mt-3 divide-y divide-navy/[0.07]">
                  {matches.map((s) => (
                    <li key={s.id}>
                      <Row s={s} r={role(roles, s.id)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 rounded-2xl border border-dashed border-navy/20 bg-white p-8 text-center text-slate-700">No one by that name.</p>
              )}
            </div>
          ) : (
            shown.map((r) => (
              <section key={r} aria-labelledby={`group-${r}`} className="mt-7 first:mt-6 sm:mt-12">
                <div className="flex items-end justify-between gap-4 border-b border-navy/10 pb-2.5">
                  <div>
                    <h2 id={`group-${r}`} className="font-display text-2xl font-normal text-ink sm:text-3xl">
                      {SPEAKER_ROLE_LABEL[r]}
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-700">{BLURB[r]}</p>
                  </div>
                  <span className="font-display text-3xl font-light tabular-nums text-slate/60 sm:text-4xl">{String(groups[r].length).padStart(2, "0")}</span>
                </div>
                {r === "keynote" && <Keynotes list={groups.keynote} roles={roles} />}
                {r === "workshop" && <Leads list={groups.workshop} roles={roles} />}
                {r === "support" && <Support list={groups.support} />}
              </section>
            ))
          )}
        </m.div>
      </AnimatePresence>
    </div>
  );
}

/** "Also led Workshop 5" and similar, for someone in more than one group. */
function Also({ r, except, dark }: { r: SpeakerRoles; except: SpeakerRole; dark?: boolean }) {
  const others = r.roles.filter((x) => x !== except && x !== "support");
  if (!others.length) return null;
  return (
    <span className="mt-2 flex flex-wrap gap-1.5">
      {others.map((x) =>
        x === "workshop" && r.workshops.length ? (
          r.workshops.map((w) => (
            <span key={w.number} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.7rem] font-semibold text-white" style={{ background: workshopColour(w.number).solid }}>
              Also led Workshop {w.number}
            </span>
          ))
        ) : (
          <span key={x} className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.7rem] font-semibold", dark ? "bg-white/15 text-white" : "bg-gold/25 text-ink")}>
            Also a {SPEAKER_ROLE_ONE[x].toLowerCase()}
          </span>
        ),
      )}
    </span>
  );
}

function Keynotes({ list, roles }: { list: Speaker[]; roles: Record<string, SpeakerRoles> }) {
  return (
    <ul className="mt-4 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
      {list.map((s, i) => (
        <m.li key={s.id} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}>
          <Link href={`/speakers/${s.slug}`} className="group relative block overflow-hidden rounded-2xl bg-midnight text-paper">
            <SpeakerPortrait name={s.fullName} url={s.portraitUrl} sizes="(min-width: 1024px) 33vw, 50vw" className="aspect-[3/4] sm:aspect-[4/5] transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.04]" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-midnight via-midnight/40 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-3 sm:p-6">
              <span className="inline-flex items-center gap-1.5 font-ui text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-gold-300 sm:text-xs">
                <Mic aria-hidden className="size-3" /> Keynote
              </span>
              <span className="mt-1 block font-display text-[1.05rem] leading-tight sm:text-2xl">{s.fullName}</span>
              <span className="mt-1 line-clamp-2 text-[0.7rem] leading-snug text-paper/75 sm:text-sm">{line(s)}</span>
              <Also r={role(roles, s.id)} except="keynote" dark />
            </div>
          </Link>
        </m.li>
      ))}
    </ul>
  );
}

function Leads({ list, roles }: { list: Speaker[]; roles: Record<string, SpeakerRoles> }) {
  return (
    <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
      {list.map((s, i) => {
        const r = role(roles, s.id);
        const w = r.workshops[0];
        const c = w ? workshopColour(w.number) : null;
        return (
          <m.li key={s.id} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: (i % 3) * 0.06, ease: [0.16, 1, 0.3, 1] }}>
            <Link
              href={`/speakers/${s.slug}`}
              className="group relative flex h-full items-center gap-3 overflow-hidden rounded-xl border border-navy/10 bg-white p-2.5 pl-4 transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-28px_var(--ws)] sm:gap-4 sm:p-3 sm:pl-5"
              style={{ ["--ws" as string]: c?.solid ?? "#1A3154" }}
            >
              <span aria-hidden className="absolute inset-y-0 left-0 w-1.5" style={{ background: c?.solid ?? "#1A3154" }} />
              <span className="relative shrink-0">
                <SpeakerPortrait name={s.fullName} url={s.portraitUrl} sizes="80px" className="size-16 rounded-xl sm:size-20" />
                {w && (
                  <span className="absolute -bottom-1.5 -right-1.5 grid size-7 place-items-center rounded-full font-ui text-xs font-bold text-white ring-2 ring-white" style={{ background: c!.solid }}>
                    <span className="sr-only">Workshop </span>
                    {w.number}
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[1.05rem] leading-tight text-ink sm:text-lg">{s.fullName}</span>
                {r.workshops.map((x) => (
                  <span key={x.number} className="mt-0.5 line-clamp-2 text-[0.78rem] font-semibold leading-snug" style={{ color: workshopColour(x.number).solid }}>
                    {x.title}
                  </span>
                ))}
                {!w && <span className="mt-0.5 line-clamp-2 text-xs text-slate-700">{line(s)}</span>}
                <Also r={r} except="workshop" />
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-slate transition-transform group-hover:translate-x-0.5" />
            </Link>
          </m.li>
        );
      })}
    </ul>
  );
}

function Support({ list }: { list: Speaker[] }) {
  return (
    <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-7 lg:grid-cols-4 xl:grid-cols-5">
      {list.map((s, i) => (
        <m.li key={s.id} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: (i % 4) * 0.05, ease: [0.16, 1, 0.3, 1] }}>
          <Link href={`/speakers/${s.slug}`} className="group flex items-start gap-2.5 sm:block">
            <SpeakerPortrait name={s.fullName} url={s.portraitUrl} sizes="(min-width: 640px) 20vw, 48px" className="size-12 shrink-0 rounded-xl sm:aspect-[4/5] sm:size-auto sm:rounded-2xl" />
            <span className="min-w-0 sm:mt-3 sm:block">
              <span className="block font-display text-[0.95rem] leading-tight text-ink group-hover:text-electric-600 sm:text-lg">{s.fullName}</span>
              <span className="mt-0.5 line-clamp-2 text-[0.7rem] leading-snug text-slate-700 sm:text-sm">{s.position}</span>
            </span>
          </Link>
        </m.li>
      ))}
    </ul>
  );
}

/** One person in the search results, with every group they're in. */
function Row({ s, r }: { s: Speaker; r: SpeakerRoles }) {
  return (
    <Link href={`/speakers/${s.slug}`} className="group flex items-center gap-3 px-3 py-2.5 active:bg-paper">
      <SpeakerPortrait name={s.fullName} url={s.portraitUrl} sizes="56px" className="size-14 shrink-0 rounded-2xl" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-[1.05rem] leading-tight text-ink">{s.fullName}</span>
        <span className="mt-0.5 line-clamp-1 text-xs text-slate-700">{line(s)}</span>
        <RoleChips r={r} className="mt-1" />
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-slate" />
    </Link>
  );
}

export function RoleChips({ r, className, dark }: { r: SpeakerRoles; className?: string; dark?: boolean }) {
  return (
    <span className={cn("flex flex-wrap gap-1.5", className)}>
      {r.roles.map((x) =>
        x === "workshop" && r.workshops.length ? (
          r.workshops.map((w) => (
            <span key={w.number} className="rounded-full px-2 py-0.5 text-[0.68rem] font-semibold text-white" style={{ background: workshopColour(w.number).solid }}>
              Workshop {w.number} lead
            </span>
          ))
        ) : (
          <span key={x} className={cn("rounded-full px-2 py-0.5 text-[0.68rem] font-semibold", x === "keynote" ? "bg-gold text-midnight" : dark ? "bg-white/15 text-white" : "bg-navy/[0.07] text-slate-700")}>
            {SPEAKER_ROLE_ONE[x]}
          </span>
        ),
      )}
    </span>
  );
}
