"use client";
import Link from "next/link";
import { AnimatePresence, m } from "motion/react";
import { ChevronRight, Search, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import type { Speaker } from "@/lib/types";
import { SESSION_CATEGORY_LABEL } from "@/lib/types";
import { SpeakerPortrait } from "./speaker-portrait";
import { cn } from "@/lib/cn";

export function SpeakerDirectory({ speakers }: { speakers: Speaker[] }) {
  const [q, setQ] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [type, setType] = useState("");
  const [institution, setInstitution] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const filtering = Boolean(specialty || type || institution);

  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => Boolean(x)))].sort();
  const specialties = uniq(speakers.map((s) => s.specialty));
  const institutions = uniq(speakers.map((s) => s.institution));
  const types = uniq(speakers.map((s) => s.sessionType));

  const filtered = useMemo(
    () =>
      speakers.filter(
        (s) =>
          (!q || s.fullName.toLowerCase().includes(q.toLowerCase())) &&
          (!specialty || s.specialty === specialty) &&
          (!type || s.sessionType === type) &&
          (!institution || s.institution === institution),
      ),
    [speakers, q, specialty, type, institution],
  );

  const select = "h-11 w-full rounded-full border border-navy/15 bg-white px-4 text-sm text-ink disabled:opacity-50 md:w-auto md:max-w-[13rem]";
  const filters = (
      <>
        <select aria-label="Filter by specialty" className={select} value={specialty} onChange={(e) => setSpecialty(e.target.value)} disabled={!specialties.length}>
          <option value="">All specialties</option>
          {specialties.map((x) => <option key={x}>{x}</option>)}
        </select>
        <select aria-label="Filter by session type" className={select} value={type} onChange={(e) => setType(e.target.value)} disabled={!types.length}>
          <option value="">All session types</option>
          {types.map((x) => <option key={x} value={x}>{SESSION_CATEGORY_LABEL[x as keyof typeof SESSION_CATEGORY_LABEL]}</option>)}
        </select>
        <select aria-label="Filter by institution" className={select} value={institution} onChange={(e) => setInstitution(e.target.value)} disabled={!institutions.length}>
          <option value="">All institutions</option>
          {institutions.map((x) => <option key={x}>{x}</option>)}
        </select>
      </>
  );
  return (
    <div>
      <div className="flex gap-2">
        <label className="relative min-w-0 flex-1 md:min-w-[14rem]">
          <span className="sr-only">Search speakers by name</span>
          <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" className="h-11 w-full rounded-full border border-navy/15 bg-white pl-11 pr-4 text-ink placeholder:text-slate" />
        </label>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
          aria-controls="speaker-filters"
          className={cn("tap inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 font-ui text-sm font-semibold md:hidden", filtering ? "border-navy bg-navy text-paper" : "border-navy/15 bg-white text-ink")}
        >
          <SlidersHorizontal aria-hidden className="size-4" /> Filter
        </button>
        <div className="hidden gap-2 md:flex">
          {filters}
        </div>
      </div>
      {showFilters && (
        <div id="speaker-filters" className="mt-2 grid gap-2 md:hidden">
          {filters}
        </div>
      )}
      <p aria-live="polite" className="mt-3 text-sm text-slate sm:mt-6">{filtered.length} speaker{filtered.length === 1 ? "" : "s"}</p>
      {filtered.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-navy/20 bg-white p-10 text-center text-slate-700">No speakers match those filters.</p>
      ) : (
        <>
          {/* Phones: a compact list, a few speakers per screen. */}
          <ul className="bento mt-3 divide-y divide-navy/[0.07] md:hidden">
            {filtered.map((s) => (
              <li key={s.id}>
                <Link href={`/speakers/${s.slug}`} className="group flex items-center gap-3 px-3 py-2.5 active:bg-paper">
                  <SpeakerPortrait name={s.fullName} url={s.portraitUrl} sizes="56px" className="size-14 shrink-0 rounded-2xl" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-[1.05rem] font-semibold leading-tight tracking-[-0.01em] text-ink">{s.fullName}</span>
                    <span className="mt-0.5 line-clamp-2 text-xs leading-snug text-slate-700">{[s.position, s.institution].filter(Boolean).join(", ")}</span>
                    {s.specialty && <span className="mt-0.5 block truncate text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-ember-700">{s.specialty}</span>}
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-slate" />
                </Link>
              </li>
            ))}
          </ul>
          <m.ul layout className="mt-6 hidden gap-x-5 gap-y-8 md:grid md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            <AnimatePresence>
              {filtered.map((s) => (
                <m.li key={s.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <Link href={`/speakers/${s.slug}`} className="group block">
                    <SpeakerPortrait name={s.fullName} url={s.portraitUrl} className="aspect-[4/5] rounded-3xl" />
                    <p className="mt-3 font-display text-lg font-semibold leading-tight tracking-[-0.02em] text-ink group-hover:text-ember-700">{s.fullName}</p>
                    {s.credentials && <p className="text-sm text-slate">{s.credentials}</p>}
                    <p className="mt-1 line-clamp-2 text-sm text-slate-700">{[s.position, s.institution].filter(Boolean).join(", ")}</p>
                    {s.specialty && <p className="mt-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-ember-700">{s.specialty}</p>}
                  </Link>
                </m.li>
              ))}
            </AnimatePresence>
          </m.ul>
        </>
      )}
    </div>
  );

}
