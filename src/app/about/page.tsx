import type { Metadata } from "next";
import { ArrowUpRight, Award, Compass, Eye, Lightbulb, MapPin, Target, Users2, Zap } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { SocietyCrest } from "@/components/layout/logo";
import { ExecutiveCommittee, SupportingCommittee } from "@/components/about/committee";
import { PurposeDeck } from "@/components/about/purpose-deck";
import { HistoryTimeline } from "@/components/about/timeline";
import { STORY } from "@/content/story";
import { schoolDetails } from "@/content/schools";
import { getCommittee, getPartners, getTimeline } from "@/lib/data/content";
import type { ReactNode } from "react";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "About INSPIRE",
  description: "INSPIRE helps medical students explore research, develop academically and connect with researchers and clinicians. Our story, mission, values and committee.",
  alternates: { canonical: "/about" },
};

const MISSION = "To encourage student research engagement, academic development and collaboration, giving medical students the confidence to contribute to scientific and medical progress.";
const VISION = "A medical community in which students can meaningfully engage with research and contribute to future healthcare.";

const VALUES = [
  { icon: Lightbulb, name: "Curiosity", body: "Good research starts with a question. We celebrate asking them." },
  { icon: Users2, name: "Collaboration", body: "Progress in medicine is a team effort, across schools, specialties and career stages." },
  { icon: Compass, name: "Opportunity", body: "Every student should have a fair route into research, whatever their background." },
  { icon: Award, name: "Excellence", body: "We hold ourselves, and the work we showcase, to high academic standards." },
  { icon: Zap, name: "Impact", body: "Research matters when it improves care. We keep patients in view." },
];

export default async function AboutPage() {
  const [committee, partners, timeline] = await Promise.all([getCommittee(), getPartners(), getTimeline()]);
  const executive = committee.filter((m) => m.group === "executive");
  const supporting = committee.filter((m) => m.group === "supporting");
  const story = (
    <div>
      <div className="grid gap-6 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-4">
          <p className="eyebrow text-electric-600">Our story</p>
          <h2 className="mt-2 font-display text-[1.6rem] font-normal leading-tight text-ink sm:text-4xl">
            More than a decade of <em className="text-electric-600">student research</em>
          </h2>
          <div className="mt-4 flex items-center gap-3">
            <SocietyCrest tone="dark" className="h-12" />
            <p className="max-w-[16rem] text-xs leading-snug text-slate-700 sm:text-sm">The INSPIRE society crest. Each year&apos;s conference has a logo of its own.</p>
          </div>
        </div>
        <div className="prose-inspire text-[0.98rem] leading-relaxed lg:col-span-8 [&>p]:mb-3">
          {STORY.map((ch) => (
            <p key={ch.label}>{ch.text}</p>
          ))}
        </div>
      </div>
      <div id="history" className="relative mt-6 scroll-mt-[calc(var(--header-h)+16px)] overflow-hidden rounded-3xl bg-midnight p-5 text-paper sm:mt-10 sm:p-10">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-2xl font-normal sm:text-3xl">History</h3>
          <p className="text-sm text-paper/60">Verified milestones, oldest first. Scroll sideways for more.</p>
        </div>
        <HistoryTimeline events={timeline} />
      </div>
    </div>
  );

  const purpose = (
    <div className="afterglow relative overflow-hidden rounded-3xl p-5 text-paper sm:p-10">
      <div className="relative grid items-center gap-6 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <p className="eyebrow text-gold-300">Mission, vision and values</p>
          <h2 className="mt-2 font-display text-[1.6rem] font-normal leading-tight sm:text-4xl">
            What <em className="text-gold-300">guides us</em>
          </h2>
        </div>
        <div className="w-full max-w-lg lg:col-span-6 lg:col-start-7 lg:justify-self-end">
          <PurposeDeck mission={MISSION} vision={VISION} values={VALUES} icons={{ mission: Target, vision: Eye }} />
        </div>
      </div>
    </div>
  );

  const schools = (
    <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
      {partners.map((p) => {
        const d = schoolDetails(p.name);
        return (
          <li key={p.id} className="bento flex flex-col p-4 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="font-display text-lg font-normal leading-tight text-ink sm:text-2xl">{d?.fullName ?? p.name}</h3>
                {d && <p className="mt-0.5 text-sm text-slate-700">{d.university}</p>}
                {/host/i.test(p.relationship) && <p className="mt-1.5 font-ui text-xs font-semibold uppercase tracking-[0.14em] text-gold-700">{p.relationship}</p>}
              </div>
              {d && (
                <span className="shrink-0 rounded-full bg-paper px-3 py-1 font-ui text-xs font-semibold text-navy">
                  <span aria-hidden>Since {d.since}</span>
                  <span className="sr-only">First students in {d.since}</span>
                </span>
              )}
            </div>
            {d && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-700 sm:line-clamp-none sm:text-[0.95rem]">{d.summary}</p>}
            <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-2 text-sm">
              <span className="flex items-center gap-1.5 text-slate-700">
                <MapPin aria-hidden className="size-3.5 text-electric-600" /> {d?.place ?? p.relationship}
              </span>
              {(d?.url ?? p.url) && (
                <a href={d?.url ?? p.url ?? undefined} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-navy underline-offset-4 hover:underline">
                  Website <ArrowUpRight aria-hidden className="size-3.5" />
                  <span className="sr-only"> for {d?.fullName ?? p.name} (opens in a new tab)</span>
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <PageHero
        size="compact"
        eyebrow="About us"
        title={
          <>
            Where curiosity becomes <em className="text-gold-300">contribution</em>
          </>
        }
        intro="A national medical research conference and community, run by and for medical students who want to explore research and connect with the people shaping healthcare."
      />
      <div className="bg-paper">
        <nav aria-label="On this page" className="border-b border-navy/10">
          <ul className="container-page snap-row flex gap-5 overflow-x-auto py-3 font-ui text-sm font-semibold text-slate-700 sm:gap-7">
            {JUMPS.filter((j) => j.id !== "supporting" || supporting.length).map((j) => (
              <li key={j.id} className="shrink-0">
                <a href={`#${j.id}`} className="inline-flex min-h-10 items-center hover:text-ink">
                  {j.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <Section id="committee" className="pt-6 sm:pt-12">
          <ExecutiveCommittee members={executive} />
        </Section>
        <Section id="story">{story}</Section>
        <Section id="values">{purpose}</Section>
        <Section id="schools" className={supporting.length ? undefined : "pb-12 pt-12 sm:pb-24 sm:pt-20"}>
          <div className="mb-4 sm:mb-6">
            <p className="eyebrow text-electric-600">Medical schools</p>
            <h2 className="mt-2 font-display text-[1.6rem] font-normal leading-tight text-ink sm:text-4xl">
              The schools behind <em className="text-electric-600">INSPIRE</em>
            </h2>
          </div>
          {schools}
        </Section>
        {supporting.length > 0 && (
          <Section id="supporting" className="pb-12 pt-12 sm:pb-24 sm:pt-20">
            <SupportingCommittee members={supporting} />
          </Section>
        )}
      </div>
    </>
  );
}

const JUMPS = [
  { id: "committee", label: "Executive committee" },
  { id: "story", label: "Our story" },
  { id: "history", label: "History" },
  { id: "values", label: "Mission & values" },
  { id: "schools", label: "Medical schools" },
  { id: "supporting", label: "Supporting committee" },
];

/** One block of the About page; its id is also the old tab's address, so /about#history still lands here. */
function Section({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-[calc(var(--header-h)+8px)] ${className ?? "pt-12 sm:pt-20"}`}>
      <div className="container-page">{children}</div>
    </section>
  );
}
