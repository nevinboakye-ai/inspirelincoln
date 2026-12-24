import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import type { Workshop } from "@/lib/types";
import { WorkshopMotif } from "@/components/visual/workshop-motif";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { workshopColour } from "@/lib/workshops/colours";
import { Face } from "@/components/home/recap";
import { cn } from "@/lib/cn";

/** The faces of a workshop's leads, overlapping when there are several. Nothing if none has a photo. */
export function LeadFaces({ w, className, ring = "ring-white" }: { w: Workshop; className?: string; ring?: string }) {
  const leads = (w.leads ?? []).filter((l) => l.portraitUrl);
  if (!leads.length) return null;
  return (
    <span className="flex -space-x-3">
      {leads.map((l) => (
        <Face key={l.name} name={l.name} url={l.portraitUrl} className={cn("ring-2", ring, className)} />
      ))}
    </span>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A phone tile: the workshop's own colour (the same one My Hub uses), its
 * number and title, so all six fit on one screen and each is easy to tell apart.
 */
function WorkshopTile({ w }: { w: Workshop }) {
  const c = workshopColour(w.number);
  return (
    <Link
      href={`/workshops/${w.slug}`}
      className="group relative flex h-full min-h-[10.5rem] flex-col overflow-hidden rounded-xl p-3.5 text-white shadow-[0_18px_30px_-22px_var(--ws)] transition-transform duration-300 active:scale-[0.97]"
      style={{ background: c.solid, ["--ws" as string]: c.solid }}
    >
      <div aria-hidden className="pointer-events-none absolute -right-8 -top-6 h-28 w-40 opacity-35 transition-opacity duration-500 group-hover:opacity-60">
        <WorkshopMotif motif={w.motif} accent={w.accent} color="#fff" base={c.solid} className="ws-drift" />
      </div>
      <div className="relative flex items-start justify-between gap-2">
        <span className="font-display text-[2rem] font-light leading-none text-white/90">
          <span className="sr-only">Workshop </span>
          {pad(w.number)}
        </span>
        <LeadFaces w={w} className="size-10" ring="ring-white/80" />
      </div>
      <h3 className="relative mt-auto pt-3 font-display text-[1.02rem] font-normal leading-snug text-white">{w.title}</h3>
      {w.facilitator && <p className="relative mt-1 line-clamp-1 text-[0.72rem] text-white/80">{w.facilitator}</p>}
      <ArrowUpRight aria-hidden className="absolute bottom-3 right-3 size-4 text-white/70 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </Link>
  );
}

/** A larger card for tablets and desktops: a coloured band with the workshop's mark, then what it covered. */
function WorkshopCard({ w, compact = false }: { w: Workshop; compact?: boolean }) {
  const c = workshopColour(w.number);
  return (
    <Link
      href={`/workshops/${w.slug}`}
      className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-navy/10 bg-white transition-[transform,box-shadow] duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-1.5 hover:shadow-[0_36px_60px_-34px_var(--ws)]"
      style={{ ["--ws" as string]: c.solid }}
    >
      <div className="relative">
      <div className="relative h-40 overflow-hidden lg:h-44" style={{ background: c.solid }}>
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_80%_10%,rgba(255,255,255,0.28),transparent_55%)]" />
        <div aria-hidden className="absolute inset-y-0 right-0 w-[70%] opacity-80 transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-105">
          <WorkshopMotif motif={w.motif} accent={w.accent} color="#fff" base={c.solid} className="ws-drift" />
        </div>
        <span className="absolute bottom-4 left-5 font-display text-5xl font-light leading-none text-white">
          <span className="sr-only">Workshop </span>
          {pad(w.number)}
        </span>
      </div>
      <div className="absolute -bottom-8 right-5 z-10">
        <LeadFaces w={w} className="size-16 shadow-[0_10px_24px_-12px_rgba(11,21,38,0.6)] ring-4" />
      </div>
      </div>
      <span aria-hidden className="h-1 w-0 transition-[width] duration-700 ease-[var(--ease-out-expo)] group-hover:w-full" style={{ background: c.solid }} />
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <h3 className={cn("font-display text-xl font-normal leading-tight text-ink", w.leads?.some((l) => l.portraitUrl) && "pr-16")}>{w.title}</h3>
        <p className="mt-2 line-clamp-3 text-[0.93rem] leading-relaxed text-slate-700">{w.summary}</p>
        {w.topics.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {w.topics.slice(0, 3).map((t) => (
              <li key={t} className="rounded-full px-2.5 py-1 text-xs font-medium text-ink" style={{ background: c.tint }}>
                {t}
              </li>
            ))}
          </ul>
        )}
        {!compact && w.outcomes.length > 0 && (
          <div className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-500 ease-[var(--ease-out-expo)] group-hover:grid-rows-[1fr] group-focus-visible:grid-rows-[1fr]">
            <ul className="overflow-hidden text-sm text-slate-700">
              <li className="pt-4 text-xs font-semibold uppercase tracking-[0.14em] text-slate">Delegates learned to</li>
              {w.outcomes.slice(0, 3).map((o) => (
                <li key={o} className="mt-2 flex gap-2">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0" style={{ color: c.solid }} />
                  {o}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-navy/10 pt-4 sm:mt-auto">
          <span className="flex min-w-0 items-center gap-2 text-xs text-slate">
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: c.solid }} />
            <span className="truncate">{w.facilitator ? `Led by ${w.facilitator}` : "Clinician-led"}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 font-ui text-sm font-semibold" style={{ color: c.solid }}>
            Explore <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-1" />
          </span>
        </div>
      </div>
    </Link>
  );
}

/**
 * The workshops, colour-coded as in My Hub: a two-by-three grid of coloured
 * tiles on phones (all six on one screen), fuller cards on larger screens.
 */
export function WorkshopGrid({ workshops, compact = false }: { workshops: Workshop[]; compact?: boolean }) {
  return (
    <>
      <Stagger className="grid grid-cols-2 gap-2.5 md:hidden" gap={0.06}>
        {workshops.map((w) => (
          <StaggerItem key={w.id}>
            <WorkshopTile w={w} />
          </StaggerItem>
        ))}
      </Stagger>
      <Stagger className="hidden gap-5 md:grid md:grid-cols-2 lg:grid-cols-3">
        {workshops.map((w) => (
          <StaggerItem key={w.id}>
            <WorkshopCard w={w} compact={compact} />
          </StaggerItem>
        ))}
      </Stagger>
    </>
  );
}

/** A row of the six colours, each a link to its workshop: a key that doubles as quick navigation. */
export function WorkshopKey({ workshops, current, tone = "light" }: { workshops: Workshop[]; current?: string; tone?: "light" | "dark" }) {
  return (
    <nav aria-label="All workshops">
      <ul className="flex flex-wrap gap-1.5">
        {workshops.map((w) => {
          const c = workshopColour(w.number);
          const on = w.id === current;
          return (
            <li key={w.id}>
              <Link
                href={`/workshops/${w.slug}`}
                aria-current={on ? "page" : undefined}
                title={w.title}
                className={`grid size-9 place-items-center rounded-full font-ui text-xs font-bold text-white transition-transform hover:-translate-y-0.5 ${on ? (tone === "dark" ? "ring-2 ring-white ring-offset-2 ring-offset-midnight" : "ring-2 ring-ink ring-offset-2") : ""}`}
                style={{ background: c.solid }}
              >
                <span className="sr-only">Workshop </span>
                {w.number}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
