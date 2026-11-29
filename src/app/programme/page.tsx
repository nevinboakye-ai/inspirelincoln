import type { Metadata } from "next";
import { PageHero } from "@/components/layout/page-hero";
import { ProgrammeExplorer } from "@/components/programme/programme-explorer";
import { Notice } from "@/components/ui/notice";
import { getConferenceBundle } from "@/lib/data/content";
import { formatEventDate } from "@/lib/time";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { edition } = await getConferenceBundle();
  return {
    title: "Programme",
    description: `The interactive programme for ${edition.name}: keynotes, research presentations, workshops and networking. Build and export your personal agenda.`,
    alternates: { canonical: "/programme" },
  };
}

export default async function ProgrammePage() {
  const { edition, sessions, speakers, workshops, rooms } = await getConferenceBundle();
  const provisional = sessions.some((s) => s.isProvisional);
  return (
    <>
      <PageHero
        size="compact"
        eyebrow={`${edition.name} · Programme`}
        title={
          <>
            The day, <em className="text-afterglow">as it ran</em>
          </>
        }
        intro={`Every session from ${formatEventDate(edition.date)} at ${edition.venueName}, kept here as a record of the day.`}
      />
      <section className="bg-paper pb-12 sm:pb-24">
        <div className="container-page">
          {provisional && (
            <Notice title="Provisional programme" tone="warning" className="mt-8">
              Session times, rooms and speakers have not been confirmed yet. This programme shows the planned flow of the day and
              will be updated by the conference team. You can still save sessions to your agenda now.
            </Notice>
          )}
          <div className="mt-8">
            <ProgrammeExplorer
              sessions={sessions}
              speakers={speakers}
              workshops={workshops}
              rooms={rooms}
              editionName={edition.name}
              venue={`${edition.venueName}, ${edition.venueAddress}`}
            />
          </div>
        </div>
      </section>
    </>
  );
}
