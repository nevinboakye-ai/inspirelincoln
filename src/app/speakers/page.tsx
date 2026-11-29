import type { Metadata } from "next";
import { PageHero } from "@/components/layout/page-hero";
import { SpeakerDirectory } from "@/components/speakers/speaker-directory";
import { SpeakersSoon } from "@/components/speakers/speakers-soon";
import { getConferenceBundle } from "@/lib/data/content";
import { speakerRoles } from "@/lib/speaker-roles";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Speakers",
  description: "The keynote speakers, workshop leads and supporting staff at the INSPIRE National Medical Research Conference.",
  alternates: { canonical: "/speakers" },
};

export default async function SpeakersPage() {
  const { speakers, sessions, workshops } = await getConferenceBundle();
  const roles = Object.fromEntries(speakerRoles(speakers, sessions, workshops));
  return (
    <>
      <PageHero
        size="compact"
        eyebrow="2026 Speakers"
        title={
          <>
            The people <em className="text-gold-300">behind the day</em>
          </>
        }
        intro={speakers.length ? "Keynote speakers, workshop leads and the professionals who supported INSPIRE. Some did more than one." : "This year's speakers will be announced soon."}
      />
      <section className="bg-paper pb-10 pt-4 sm:py-16">
        <div className="container-page">{speakers.length === 0 ? <SpeakersSoon /> : <SpeakerDirectory speakers={speakers} roles={roles} />}</div>
      </section>
    </>
  );
}
