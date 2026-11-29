import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Workshop } from "@/lib/types";
import { SnapRow } from "@/components/ui/snap-row";
import { WorkshopMotif, ACCENT_HEX } from "@/components/visual/workshop-motif";

/** One workshop as a card. */
function WorkshopCard({ w, compact = false }: { w: Workshop; compact?: boolean }) {
  return (
    <Link
      href={`/workshops/${w.slug}`}
      className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-navy/10 bg-white transition-[transform,box-shadow,border-color] duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-1.5 hover:border-navy/20 hover:shadow-[0_32px_64px_-32px_rgba(26,49,84,0.45)]"
    >
      <div className="relative h-32 overflow-hidden bg-midnight sm:h-44">
        <div aria-hidden className="grid-lines absolute inset-0 opacity-70" />
        <div
          aria-hidden
          className="absolute -bottom-16 left-1/2 size-48 -translate-x-1/2 rounded-full opacity-30 blur-3xl transition-opacity duration-500 group-hover:opacity-60"
          style={{ background: ACCENT_HEX[w.accent] }}
        />
        <WorkshopMotif motif={w.motif} accent={w.accent} className="relative" />
        <span className="absolute left-5 top-4 font-ui text-sm font-medium text-paper/60">Workshop {String(w.number).padStart(2, "0")}</span>
      </div>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <h3 className="font-display text-xl font-bold leading-tight tracking-[-0.02em] text-ink">{w.title}</h3>
        <p className="mt-2 line-clamp-4 text-[0.9rem] leading-relaxed text-slate-700 sm:line-clamp-none sm:text-[0.95rem]">{w.summary}</p>
        {!compact && w.outcomes.length > 0 && (
          <div className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-500 ease-[var(--ease-out-expo)] group-hover:grid-rows-[1fr] group-focus-visible:grid-rows-[1fr]">
            <ul className="overflow-hidden text-sm text-slate-700">
              <li className="pt-4 text-xs font-semibold uppercase tracking-[0.14em] text-slate">You will</li>
              {w.outcomes.slice(0, 3).map((o) => (
                <li key={o} className="mt-2 flex gap-2">
                  <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full" style={{ background: ACCENT_HEX[w.accent] }} />
                  {o}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 pt-4 sm:pt-6">
          <span className="text-xs text-slate">{w.facilitator ? `Led by ${w.facilitator}` : "Facilitator to be announced"}</span>
          <span className="inline-flex items-center gap-1.5 font-ui text-sm font-semibold text-ember-700">
            Explore <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-1" />
          </span>
        </div>
      </div>
    </Link>
  );
}

/** The workshops: a sideways row on phones, a grid on larger screens. */
export function WorkshopGrid({ workshops, compact = false }: { workshops: Workshop[]; compact?: boolean }) {
  return (
    <>
      <SnapRow label="Workshops" className="md:hidden" itemClassName="w-[84%]">
        {workshops.map((w) => (
          <WorkshopCard key={w.id} w={w} compact />
        ))}
      </SnapRow>
      <ul className="hidden gap-4 md:grid md:grid-cols-2 lg:grid-cols-3">
        {workshops.map((w) => (
          <li key={w.id}>
            <WorkshopCard w={w} compact={compact} />
          </li>
        ))}
      </ul>
    </>
  );
}
