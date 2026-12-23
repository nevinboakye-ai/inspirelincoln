import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight, MapPin, Mic, Presentation as PosterIcon, Trophy } from "lucide-react";
import { AWARD_LABEL, PRIZE_NAME } from "@/lib/awards";
import { cn } from "@/lib/cn";
import { getPresentations } from "@/lib/data/content";
import type { Presentation } from "@/lib/types";
import { Avatar, WorkCard } from "@/components/presentations/library";
import { PresentationViewer } from "@/components/presentations/viewer";
import { AwardChip } from "@/components/speakers/prize-winners";

export const revalidate = 60;

/** The prize metal's colours (as metalClass in prize-winners, which is client-only). */
const metalClass = (a: string) => `metal-${a}`;
const fallbackTitle = (p: Presentation) => (p.kind === "oral" ? "Oral presentation" : "Research poster");

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params;
  const p = (await getPresentations()).find((x) => x.key === key);
  if (!p) return { title: "Not found" };
  return {
    title: `${p.title ?? fallbackTitle(p)} · ${p.fullName}`,
    description: `${p.fullName}'s ${p.kind === "oral" ? "oral presentation slides" : "research poster"}${p.institution ? ` (${p.institution})` : ""} from the INSPIRE National Medical Research Conference.`,
    alternates: { canonical: `/presenters/work/${p.key}` },
  };
}

export default async function WorkItemPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const all = await getPresentations();
  const i = all.findIndex((x) => x.key === key);
  const p = all[i];
  if (!p) notFound();

  const same = all.filter((x) => x.kind === p.kind);
  const at = same.findIndex((x) => x.key === p.key);
  const prev = at > 0 ? same[at - 1] : null;
  const next = at < same.length - 1 ? same[at + 1] : null;
  // A few more from the same group to carry on with, starting after this one.
  const more = [...same.slice(at + 1), ...same.slice(0, at)].slice(0, 4);
  const where = [p.roomName, p.talk ? `talk ${p.talk}` : null].filter(Boolean).join(", ");
  const meta = [p.institution, p.yearOfStudy].filter(Boolean).join(", ");
  const Icon = p.kind === "oral" ? Mic : PosterIcon;
  const first = p.fullName.split(/\s+/)[0];

  return (
    <article className="bg-paper">
      <header className="afterglow noise relative isolate overflow-hidden pb-24 pt-[calc(var(--header-h)+1.25rem)] text-paper sm:pb-32 sm:pt-[calc(var(--header-h)+2.5rem)]">
        <div aria-hidden className="quarter-lattice absolute inset-0 -z-10 opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        <div className="container-page">
          <Link href={`/presenters/work${p.kind === "poster" ? "?kind=poster" : ""}`} className="inline-flex min-h-11 items-center gap-2 text-sm text-paper/70 hover:text-paper">
            <ArrowLeft aria-hidden className="size-4" /> Slides &amp; posters
          </Link>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {p.award && <AwardChip p={{ award: p.award }} />}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-paper/85">
              <Icon aria-hidden className="size-3.5" /> {p.kind === "oral" ? "Oral presentation" : "Poster"}
            </span>
            {where && (
              <span className="inline-flex items-center gap-1 text-sm text-paper/60">
                <MapPin aria-hidden className="size-4" /> {where}
              </span>
            )}
          </div>
          <h1 className="mt-4 max-w-4xl text-balance font-display text-[1.75rem] font-normal leading-[1.15] sm:text-5xl">{p.title ?? fallbackTitle(p)}</h1>
          <div className="mt-5 flex items-center gap-3">
            <Avatar p={p} className="size-12 ring-white/30" />
            <p className="min-w-0 leading-tight">
              <span className="block font-semibold">{p.fullName}</span>
              {meta && <span className="block text-sm text-paper/65">{meta}</span>}
            </p>
          </div>
        </div>
      </header>

      <div className="container-page relative -mt-16 sm:-mt-24">
        <PresentationViewer p={p} />
      </div>

      <div className="container-page grid gap-6 py-10 sm:py-14 lg:grid-cols-[1.4fr_1fr] lg:gap-10">
        <section aria-labelledby="about-presenter" className={cn("rounded-2xl border bg-white p-5 sm:p-7", p.award ? cn("border-[var(--m3)]/40", metalClass(p.award)) : "border-navy/10")}>
          <p id="about-presenter" className="eyebrow text-slate">About the presenter</p>
          <div className="mt-4 flex items-center gap-4">
            <Avatar p={p} className="size-16" />
            <div className="min-w-0">
              <h2 className="font-display text-2xl leading-tight text-ink">{p.fullName}</h2>
              {meta && <p className="mt-0.5 text-sm text-slate-700">{meta}</p>}
            </div>
          </div>
          {p.award && (
            <div className="mt-5 rounded-xl border border-[var(--m3)]/40 bg-[rgb(var(--glow)/0.1)] p-4">
              <p className="eyebrow flex items-center gap-1.5 text-ink">
                <Trophy aria-hidden className="size-4" /> {PRIZE_NAME[p.kind]}: {AWARD_LABEL[p.award].label.toLowerCase()}
              </p>
              {p.citation && <p className="mt-2 leading-relaxed text-slate-700">&ldquo;{p.citation}&rdquo; <span className="text-slate">From the judges</span></p>}
            </div>
          )}
          {p.bio && <p className="mt-5 line-clamp-6 whitespace-pre-line leading-relaxed text-slate-700">{p.bio}</p>}
          <Link
            href={`/presenters?open=${p.key}`}
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-navy/15 bg-paper px-4 text-sm font-semibold text-ink transition-colors hover:border-navy/40"
          >
            Read {first}&apos;s profile <ArrowUpRight aria-hidden className="size-4" />
          </Link>
        </section>

        <nav aria-label={`More ${p.kind === "oral" ? "slides" : "posters"}`} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            {prev ? <StepLink to={prev} dir="prev" /> : <span />}
            {next ? <StepLink to={next} dir="next" /> : <span />}
          </div>
          <p className="text-sm text-slate-700">
            {p.kind === "oral" ? "Slides" : "Poster"} {at + 1} of {same.length}.{" "}
            <Link href={`/presenters/work${p.kind === "poster" ? "?kind=poster" : ""}`} className="font-medium text-electric-600 underline underline-offset-4">
              See them all
            </Link>
          </p>
          <p className="text-xs leading-relaxed text-slate">
            {p.kind === "oral" ? "These slides are" : "This poster is"} {p.fullName}&apos;s own research. Please credit them if you refer to it.
          </p>
        </nav>
      </div>

      {more.length > 0 && (
        <section aria-labelledby="more-heading" className="border-t border-navy/10 bg-white py-10 sm:py-14">
          <div className="container-page">
            <h2 id="more-heading" className="font-display text-2xl text-ink sm:text-3xl">
              More {p.kind === "oral" ? "talks" : "posters"}
            </h2>
            <ul className={cn("mt-6 grid gap-4 sm:gap-5", p.kind === "oral" ? "sm:grid-cols-2 lg:grid-cols-4" : "grid-cols-2 lg:grid-cols-4")}>
              {more.map((x) => (
                <li key={x.key}>
                  <WorkCard p={x} compact />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </article>
  );
}

function StepLink({ to, dir }: { to: Presentation; dir: "prev" | "next" }) {
  return (
    <Link
      href={`/presenters/work/${to.key}`}
      className={cn("group flex min-h-20 flex-col justify-center rounded-2xl border border-navy/10 bg-white p-4 transition-colors hover:border-navy/30", dir === "next" && "text-right")}
    >
      <span className={cn("inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.14em] text-slate", dir === "next" && "justify-end")}>
        {dir === "prev" ? <ArrowLeft aria-hidden className="size-3.5 transition-transform group-hover:-translate-x-0.5" /> : null}
        {dir === "prev" ? "Previous" : "Next"}
        {dir === "next" ? <ArrowRight aria-hidden className="size-3.5 transition-transform group-hover:translate-x-0.5" /> : null}
      </span>
      <span className="mt-1 line-clamp-2 text-sm font-medium text-ink">{to.fullName}</span>
    </Link>
  );
}
