import { EventJsonLd } from "@/components/seo/event-json-ld";
import { ExploreBento, RecapHero, WinnersShowcase } from "@/components/home/recap";
import { getConferenceBundle, getStudentPresenters } from "@/lib/data/content";
import { formatEventDate } from "@/lib/time";

export const revalidate = 60;

/**
 * The homepage after the conference: a thank-you with the day in numbers, the
 * prize winners, then tiles into the rest of the site. Built to fit on about
 * two phone screens.
 */
export default async function HomePage() {
  const [{ edition, workshops, speakers }, presenters] = await Promise.all([getConferenceBundle(), getStudentPresenters()]);
  return (
    <>
      <EventJsonLd edition={edition} />
      <RecapHero
        edition={edition}
        dateLabel={formatEventDate(edition.date, { weekday: undefined, month: "short" })}
        presenters={presenters}
        speakers={speakers}
        workshopCount={workshops.length}
      />
      <WinnersShowcase presenters={presenters} year={edition.year} />
      <ExploreBento presenters={presenters} speakers={speakers} />
    </>
  );
}
