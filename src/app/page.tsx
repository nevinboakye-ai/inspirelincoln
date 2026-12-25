import { EventJsonLd } from "@/components/seo/event-json-ld";
import { IntroGate } from "@/components/home/intro-gate";
import { awardsFirst } from "@/lib/awards";
import { ExploreBento, RecapHero, Testimonials, WinnersShowcase } from "@/components/home/recap";
import { getBookletReleased, getConferenceBundle, getFeedbackQuotes, getStudentPresenters } from "@/lib/data/content";
import { loadPublicPhotos } from "@/lib/post-conference/gallery";
import { formatEventDate } from "@/lib/time";
import { FollowLinkedIn } from "@/components/ui/follow-linkedin";

export const revalidate = 60;

/**
 * The homepage after the conference: a slim banner into the booklet once it's
 * released, a thank-you with the day in numbers, the
 * prize winners, what people said in their feedback (when the committee has
 * chosen some comments), then tiles into the rest of the site. Built to fit on about
 * two phone screens.
 */
export default async function HomePage() {
  const [{ edition, workshops, speakers }, presenters, quotes, booklet] = await Promise.all([getConferenceBundle(), getStudentPresenters(), getFeedbackQuotes(), getBookletReleased()]);
  const photos = await loadPublicPhotos(edition.year);
  return (
    <>
      <IntroGate edition={edition} winners={awardsFirst(presenters.filter((p) => p.award === "winner"))} />
      <EventJsonLd edition={edition} />
      <RecapHero
        edition={edition}
        dateLabel={formatEventDate(edition.date, { weekday: undefined, month: "short" })}
        presenters={presenters}
        speakers={speakers}
        workshopCount={workshops.length}
        photos={photos}
        booklet={booklet}
      />
      <WinnersShowcase presenters={presenters} year={edition.year} />
      <Testimonials quotes={quotes} year={edition.year} />
      <ExploreBento presenters={presenters} speakers={speakers} />
      <section aria-label="Follow INSPIRE on LinkedIn" className="bg-paper pb-10 sm:pb-24">
        <div className="container-page">
          <FollowLinkedIn variant="banner" />
        </div>
      </section>
    </>
  );
}
