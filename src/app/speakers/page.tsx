import type { Metadata } from "next";
import { PageHero } from "@/components/layout/page-hero";
import { SpeakerDirectory } from "@/components/speakers/speaker-directory";
import { SpeakersSoon } from "@/components/speakers/speakers-soon";
import { getSpeakers } from "@/lib/data/content";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Speakers",
  description: "Invited speakers and workshop facilitators at the INSPIRE National Medical Research Conference.",
  alternates: { canonical: "/speakers" },
};

export default async function SpeakersPage() {
  const speakers = await getSpeakers();
  return (
    <>
      <PageHero
        size="compact"
        eyebrow="Speakers · INSPIRE 2026"
        title={
          <>
            Clinicians, researchers <em className="text-afterglow">&amp; innovators</em>
          </>
        }
        intro={speakers.length ? "The healthcare and research professionals who gave talks and led workshops at INSPIRE." : "This year's speakers will be announced soon."}
      />
      <section className="bg-paper pb-10 pt-4 sm:py-16">
        <div className="container-page">{speakers.length === 0 ? <SpeakersSoon /> : <SpeakerDirectory speakers={speakers} />}</div>
      </section>
    </>
  );
}
