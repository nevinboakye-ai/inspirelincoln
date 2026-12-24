import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock, MapPin, Target, UserRound, Users } from "lucide-react";
import { WorkshopMotif } from "@/components/visual/workshop-motif";
import { LeadFaces, WorkshopKey } from "@/components/home/sections";
import { workshopColour } from "@/lib/workshops/colours";
import { WorkshopEditButton } from "@/components/conference/workshop-edit-button";
import { PlaceholderTag } from "@/components/ui/badge";
import { Reveal } from "@/components/motion/reveal";
import { getConferenceBundle, getWorkshops } from "@/lib/data/content";
import { formatTime } from "@/lib/time";
import { WORKSHOP_ASSISTANTS, listNames } from "@/content/workshop-assistants";

export const revalidate = 60;

export async function generateStaticParams() {
  return (await getWorkshops()).map((w) => ({ slug: w.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const w = (await getWorkshops()).find((x) => x.slug === slug);
  if (!w) return { title: "Workshop not found" };
  return { title: `Workshop ${w.number}: ${w.title}`, description: w.summary, alternates: { canonical: `/workshops/${w.slug}` } };
}

export default async function WorkshopPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { workshops, sessions, rooms } = await getConferenceBundle();
  const w = workshops.find((x) => x.slug === slug);
  if (!w) notFound();
  const session = sessions.find((s) => s.workshopId === w.id);
  const room = session?.roomId ? rooms.find((r) => r.id === session.roomId) : null;
  const idx = workshops.findIndex((x) => x.id === w.id);
  const next = workshops[(idx + 1) % workshops.length];
  const c = workshopColour(w.number);
  const nc = workshopColour(next.number);
  const leads = w.leads ?? [];
  const hasFaces = leads.some((l) => l.portraitUrl);
  const assistants = listNames(WORKSHOP_ASSISTANTS[w.number] ?? []);
  const time = session?.startsAt ? `${formatTime(session.startsAt)}${session.endsAt ? ` to ${formatTime(session.endsAt)}` : ""}` : null;

  return (
    <article>
      <header className="relative isolate overflow-hidden pb-8 pt-24 text-white sm:pb-16 sm:pt-36" style={{ background: c.solid }}>
        <div aria-hidden className="absolute inset-0 -z-10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_20%,rgba(255,255,255,0.25),transparent_50%),linear-gradient(180deg,transparent_40%,rgba(11,21,38,0.35))]" />
          <div className="grid-lines absolute inset-0 opacity-25" />
        </div>
        <div className="container-page grid gap-6 lg:grid-cols-12 lg:items-center lg:gap-10">
          <div className="lg:col-span-7">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/workshops" className="inline-flex min-h-11 items-center gap-2 text-sm text-white/85 hover:text-white">
                <ArrowLeft aria-hidden className="size-4" /> All workshops
              </Link>
              <WorkshopKey workshops={workshops} current={w.id} tone="dark" />
            </div>
            <Reveal y={16}>
              <p className="mt-5 font-display text-6xl font-light leading-none text-white/90 sm:mt-8 sm:text-7xl">{String(w.number).padStart(2, "0")}</p>
              <h1 className="mt-3 text-[2rem] font-normal leading-[1.05] sm:text-5xl lg:text-6xl">{w.title}</h1>
              {w.strapline && <p className="mt-3 font-display text-lg italic text-white/85 sm:text-xl">{w.strapline}</p>}
            </Reveal>
            {hasFaces && (
              <div className="mt-6 flex items-center gap-4">
                <LeadFaces w={w} className="size-16 sm:size-20" ring="ring-white/90" />
                <div>
                  <p className="font-ui text-xs font-semibold uppercase tracking-[0.16em] text-white/80">Led by</p>
                  <p className="mt-1 text-lg leading-snug">
                    {leads.map((l, i) => (
                      <span key={l.name}>
                        {i > 0 && (i === leads.length - 1 ? " and " : ", ")}
                        {l.speakerSlug ? (
                          <Link href={`/speakers/${l.speakerSlug}`} className="underline decoration-white/40 underline-offset-4 hover:decoration-white">
                            {l.name}
                          </Link>
                        ) : (
                          l.name
                        )}
                      </span>
                    ))}
                  </p>
                </div>
              </div>
            )}
            {assistants && <p className="mt-4 font-display text-base italic text-white/85 sm:text-lg">With assistance from {assistants}</p>}
            <ul className="mt-5 flex flex-wrap gap-2 text-sm">
              {[
                { icon: UserRound, v: hasFaces ? null : w.facilitator },
                { icon: Clock, v: time },
                { icon: MapPin, v: room?.name },
              ]
                .filter((d) => d.v)
                .map((d) => (
                  <li key={d.v} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 backdrop-blur">
                    <d.icon aria-hidden className="size-3.5" /> {d.v}
                  </li>
                ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <WorkshopEditButton workshop={{ id: w.id, title: w.title, strapline: w.strapline, summary: w.summary, description: w.description }} />
              {session && (
                <Link href={`/programme?session=${session.slug}`} className="inline-flex min-h-11 items-center gap-2 rounded-[4px] border border-white/40 px-5 font-ui text-sm font-medium hover:bg-white/10">
                  See it in the programme
                </Link>
              )}
            </div>
          </div>
          <div className="group hidden aspect-[3/2] lg:col-span-5 lg:block">
            <WorkshopMotif motif={w.motif} accent={w.accent} color="#fff" base={c.solid} className="ws-drift" />
          </div>
        </div>
      </header>

      <div className="bg-paper py-8 sm:py-20">
        <div className="container-page grid gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-7">
            <Reveal>
              <p className="text-lg leading-relaxed text-ink sm:text-xl">{w.summary}</p>
              {w.description && <p className="mt-4 leading-relaxed text-slate-700 sm:mt-6 sm:text-lg">{w.description}</p>}
            </Reveal>
            {w.topics.length > 0 && (
              <div className="mt-8 sm:mt-12">
                <h2 className="eyebrow" style={{ color: c.solid }}>What it covered</h2>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {w.topics.map((t) => (
                    <li key={t} className="rounded-full px-3.5 py-1.5 text-sm font-medium text-ink" style={{ background: c.tint }}>
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {w.outcomes.length > 0 && (
              <div className="mt-8 sm:mt-12">
                <h2 className="flex items-center gap-2 font-display text-2xl font-normal text-ink">
                  <Target aria-hidden className="size-5" style={{ color: c.solid }} /> Learning outcomes
                </h2>
                <ol className="mt-4 grid gap-2.5 sm:mt-6 sm:grid-cols-2">
                  {w.outcomes.map((o, i) => (
                    <li key={o} className="relative flex gap-3 overflow-hidden rounded-xl border border-navy/10 bg-white p-4 pl-5">
                      <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: c.solid }} />
                      <span className="font-display text-lg font-light leading-6" style={{ color: c.solid }}>
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="text-[0.95rem] leading-6 text-slate-700">{o}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {w.notes && (
              <div className="mt-10 rounded-lg border border-dashed border-navy/20 bg-white p-6 text-slate-700">
                <PlaceholderTag>To be confirmed</PlaceholderTag>
                <p className="mt-3">{w.notes}</p>
              </div>
            )}
          </div>

          <aside className="hidden lg:col-span-4 lg:col-start-9 lg:block">
            <div className="sticky top-28 space-y-4">
              <dl className="divide-y divide-navy/10 rounded-xl border border-navy/10 bg-white">
                {[
                  { icon: Users, label: "Intended audience", value: w.audience || "All delegates" },
                  { icon: UserRound, label: "Facilitator", value: w.facilitator ?? "To be announced" },
                  ...(assistants ? [{ icon: Users, label: "With assistance from", value: assistants }] : []),
                  { icon: Clock, label: "Time", value: time ?? "To be confirmed" },
                  { icon: MapPin, label: "Room", value: room?.name ?? "To be confirmed" },
                  { icon: Users, label: "Capacity", value: w.capacity ? `${w.capacity} places` : "To be confirmed" },
                ].map((d) => (
                  <div key={d.label} className="p-5">
                    <dt className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.14em] text-slate">
                      <d.icon aria-hidden className="size-4 shrink-0" style={{ color: c.solid }} /> {d.label}
                    </dt>
                    <dd className="mt-1 pl-7 text-ink">{d.value}</dd>
                  </div>
                ))}
              </dl>
              {w.facilitatorBio && <p className="rounded-xl border border-navy/10 bg-white p-5 text-sm leading-relaxed text-slate-700">{w.facilitatorBio}</p>}
            </div>
          </aside>
        </div>
      </div>

      <Link href={`/workshops/${next.slug}`} className="group relative block overflow-hidden py-8 text-white sm:py-14" style={{ background: nc.solid }}>
        <div aria-hidden className="absolute inset-y-0 right-0 hidden w-80 opacity-40 sm:block">
          <WorkshopMotif motif={next.motif} accent={next.accent} color="#fff" base={nc.solid} />
        </div>
        <div className="container-page relative flex items-center justify-between gap-6">
          <div>
            <p className="font-ui text-xs font-semibold uppercase tracking-[0.16em] text-white/85">Next · Workshop {String(next.number).padStart(2, "0")}</p>
            <p className="mt-2 font-display text-2xl font-normal sm:text-4xl">{next.title}</p>
          </div>
          <ArrowRight aria-hidden className="size-7 shrink-0 transition-transform group-hover:translate-x-2" />
        </div>
      </Link>
    </article>
  );
}
