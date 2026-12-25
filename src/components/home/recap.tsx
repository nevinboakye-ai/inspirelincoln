import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Images,
  Info,
  MessageSquareHeart,
  Mic,
  Presentation,
  Quote,
  Shapes,
  Trophy,
} from "lucide-react";
import type { ReactNode } from "react";
import { AWARD_LABEL, PRIZE_NAME, awardsFirst, type Award } from "@/lib/awards";
import { initials } from "@/lib/card";
import { cn } from "@/lib/cn";
import type { Edition, Speaker, StudentPresenter } from "@/lib/types";
import { SnapRow } from "@/components/ui/snap-row";
import { CountUp } from "@/components/visual/count-up";
import { GalleryPreview } from "@/components/home/gallery-preview";
import { BookletBanner } from "@/components/home/booklet-banner";
import type { GalleryPhoto } from "@/lib/post-conference/gallery";
import type { FeedbackQuote } from "@/lib/data/content";

type Winner = StudentPresenter & { award: Award };

function splitTheme(theme: string) {
  const i = theme.indexOf(":");
  return i === -1 ? { lead: theme, rest: "" } : { lead: theme.slice(0, i).trim(), rest: theme.slice(i + 1).trim() };
}

/**
 * The homepage after the conference: a thank-you and the day in numbers, on
 * one phone screen, with the winners straight underneath. Beside the
 * thank-you, a small gallery preview fades through photos from the day.
 */
export function RecapHero({
  edition,
  dateLabel,
  presenters,
  speakers,
  workshopCount,
  photos = [],
  booklet = false,
}: {
  edition: Edition;
  dateLabel: string;
  presenters: StudentPresenter[];
  speakers: Speaker[];
  workshopCount: number;
  photos?: GalleryPhoto[];
  /** The post-conference booklet is released: a slim banner into it above the thank-you. */
  booklet?: boolean;
}) {
  const { lead, rest } = splitTheme(edition.theme);
  const talks = presenters.filter((p) => p.kind === "oral").length;
  const posters = presenters.filter((p) => p.kind === "poster").length;
  const unis = new Set(presenters.map((p) => p.institution?.trim().toLowerCase()).filter(Boolean)).size;
  const stats = [
    { n: talks, label: talks === 1 ? "talk" : "talks", href: "/presenters" },
    { n: posters, label: posters === 1 ? "poster" : "posters", href: "/presenters" },
    { n: speakers.length, label: speakers.length === 1 ? "speaker" : "speakers", href: "/speakers" },
    { n: workshopCount, label: workshopCount === 1 ? "workshop" : "workshops", href: "/workshops" },
    { n: unis, label: unis === 1 ? "university" : "universities", href: "/presenters" },
  ].filter((s) => s.n > 0);

  return (
    <section aria-labelledby="recap-title" className="afterglow noise relative isolate overflow-hidden pb-6 pt-[calc(var(--header-h)+1rem)] text-paper sm:pb-14 sm:pt-[calc(var(--header-h)+3rem)]">
      <div aria-hidden className="absolute inset-0 -z-10">
        <Image
          src="/images/lincoln-cathedral-night.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[47%_50%] opacity-[0.13] mix-blend-luminosity [mask-image:linear-gradient(to_bottom,black_30%,transparent_90%)]"
        />
        <div className="quarter-lattice absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_at_70%_30%,black,transparent_70%)]" />
      </div>

      <div className="container-page">
        {/* The two columns share a height on desktop: the booklet banner and the gallery
            line up along the top, the thank-you and the numbers along the bottom. */}
        <div className="grid gap-6 lg:grid-cols-12 lg:gap-10">
          <div className="flex flex-col lg:col-span-7">
            {booklet && (
              <div className="mb-5 sm:mb-8 lg:max-w-[34rem]">
                <BookletBanner year={edition.year} />
              </div>
            )}
            <div className="mt-auto">
            {/* Dateline, set like the masthead of a journal */}
            <p className="enter-fade flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-y border-white/15 py-2.5 font-ui text-[0.66rem] font-semibold uppercase tracking-[0.22em] text-paper/75">
              <span>INSPIRE {edition.year} · {dateLabel}</span>
              <span className="text-cyan">Concluded</span>
            </p>
            <h1 id="recap-title" className="mt-5 text-[clamp(2.75rem,12vw,7rem)] font-normal leading-[0.95] tracking-[-0.03em] sm:mt-8">
              <span className="enter-rise block">That&apos;s a wrap.</span>
              <span className="enter-rise block text-[0.58em] font-light italic leading-[1.05] tracking-[-0.01em] text-gold-300 [animation-delay:120ms]">
                Thank you for an inspiring day.
              </span>
            </h1>
            <p className="enter-up mt-4 max-w-xl text-[0.98rem] leading-relaxed text-paper/75 [animation-delay:220ms] sm:mt-6 sm:text-lg">
              <span className="font-semibold text-paper">{lead}{rest && <>: {rest}</>}.</span> Students presented their own research at{" "}
              {edition.venueName}. Meet the winners, the presenters and the people who made it happen.
            </p>
            <div className="enter-up mt-5 flex flex-wrap gap-2.5 [animation-delay:300ms] sm:mt-8 sm:gap-3">
              <Link
                href="/presenters#winners"
                className="tap shine group inline-flex min-h-11 items-center gap-2 rounded-[4px] bg-gold hover:bg-gold-300 px-4 font-ui text-[0.9rem] font-semibold text-midnight sm:min-h-12 sm:px-7"
              >
                <Trophy aria-hidden className="size-4" /> Meet the winners
                <ArrowRight aria-hidden className="hidden size-4 transition-transform group-hover:translate-x-1 min-[400px]:block" />
              </Link>
              <Link
                href="/portal/after"
                className="tap inline-flex min-h-11 items-center gap-2 rounded-[4px] border border-white/25 bg-white/[0.04] px-4 font-ui text-[0.9rem] font-medium text-paper hover:border-white/60 sm:min-h-12 sm:px-7"
              >
                <MessageSquareHeart aria-hidden className="size-4 text-gold-300" /> Feedback
              </Link>
            </div>
            </div>
          </div>

          <div className="flex flex-col gap-6 lg:col-span-5 lg:gap-8">
          {photos.length > 0 && (
            <GalleryPreview photos={photos} className="enter-up order-last aspect-[3/2] w-full [animation-delay:340ms] lg:order-none lg:aspect-[4/3]" />
          )}
          {stats.length > 0 && (
            /* The day in numbers, set as a ledger: hairline rules, serif figures. */
            <ul className="enter-up grid grid-cols-6 border-t border-white/15 [animation-delay:380ms] lg:mt-auto">
              {stats.slice(0, 6).map((s, i) => (
                <li
                  key={s.label}
                  className={cn(
                    "min-w-0 border-b border-white/15",
                    stats.length % 3 === 0 || (stats.length === 5 && i >= 2) ? "col-span-2" : "col-span-3",
                    i > 0 && !(stats.length === 5 && i === 2) && "border-l",
                  )}
                >
                  <Link href={s.href} className="group flex h-full flex-col px-3 py-3 transition-colors hover:bg-white/[0.04] sm:px-5 sm:py-5">
                    <span className="font-display text-[2rem] font-light leading-none text-paper transition-colors group-hover:text-gold-300 sm:text-5xl">
                      <CountUp value={s.n} />
                    </span>
                    <span className="mt-1.5 font-ui text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-paper/60 sm:text-[0.68rem]">{s.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Winners, then runners-up, as metal-edged cards that scroll sideways. */
export function WinnersShowcase({ presenters, year }: { presenters: StudentPresenter[]; year: number }) {
  const won = awardsFirst(presenters.filter((p): p is Winner => p.award !== null));
  if (!won.length) return null;
  return (
    <section aria-labelledby="home-winners" className="relative overflow-hidden bg-paper py-7 sm:py-16">
      <div className="container-page">
        <Header
          id="home-winners"
          eyebrow={
            <>
              <Trophy aria-hidden className="size-3.5" /> Prize winners
            </>
          }
          title={
            <>
              The best of <em className="text-gold-600">INSPIRE {year}</em>
            </>
          }
          link={{ href: "/presenters#winners", label: "All winners" }}
        />
        <SnapRow label="Prize winners" className="mt-4 sm:mt-8" itemClassName="w-[78%] sm:w-[44%] lg:w-[calc(25%-0.75rem)]">
          {won.map((p) => (
            <WinnerTile key={`${p.kind}-${p.id}`} p={p} />
          ))}
        </SnapRow>
      </div>
    </section>
  );
}

function WinnerTile({ p }: { p: Winner }) {
  const KindIcon = p.kind === "oral" ? Mic : Presentation;
  return (
    <Link
      href={`/presenters?open=${p.kind}-${p.id}#winners`}
      className={cn("award-frame award-glow group block h-full rounded-[1.6rem] p-[2px]", `metal-${p.award}`)}
    >
      <article className="relative flex h-full flex-col overflow-hidden rounded-[calc(1.6rem-2px)] bg-midnight p-4 text-paper sm:p-5">
        <div aria-hidden className="absolute inset-x-0 -top-20 h-56 bg-[radial-gradient(closest-side,rgb(var(--glow)/0.35),transparent)]" />
        <div className="relative flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-paper/70">
            <KindIcon aria-hidden className="size-3.5" /> {PRIZE_NAME[p.kind]}
          </span>
          <span className="award-metal award-sheen relative rounded-full px-2 py-0.5 text-[0.62rem] font-bold uppercase tracking-[0.12em] text-midnight">
            <span className="relative z-[2]">{AWARD_LABEL[p.award].label}</span>
          </span>
        </div>
        <div className="relative mt-4 flex items-center gap-3">
          <Face name={p.fullName} url={p.photoUrl} className="size-16 ring-2 ring-[var(--m2)] sm:size-20" />
          <div className="min-w-0">
            <h3 className="font-display text-xl font-semibold leading-tight">{p.fullName}</h3>
            {p.institution && <p className="mt-0.5 line-clamp-2 text-xs text-paper/65 sm:text-sm">{p.institution}</p>}
          </div>
        </div>
        {p.presentationTitle && (
          <p className="relative mt-3 line-clamp-3 font-display text-[1.05rem] italic leading-snug text-paper/90">&ldquo;{p.presentationTitle}&rdquo;</p>
        )}
        <span className="relative mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold text-[rgb(var(--glow))]">
          Read their profile <ArrowUpRight aria-hidden className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </article>
    </Link>
  );
}

/** Where to go next, as a bento of tiles. */
const WHO: Record<FeedbackQuote["who"], string> = { delegate: "Delegate", presenter: "Presenter", committee: "Committee member" };
const QUOTE_TONE = ["border-t-electric", "border-t-gold", "border-t-teal", "border-t-coral", "border-t-plum", "border-t-sky"];

/**
 * What people said about the day, from feedback they agreed could be quoted
 * without their name. The committee chooses which comments appear.
 */
export function Testimonials({ quotes, year }: { quotes: FeedbackQuote[]; year: number }) {
  if (!quotes.length) return null;
  return (
    <section aria-labelledby="home-testimonials" className="bg-paper py-7 sm:py-16">
      <div className="container-page">
        <Header
          id="home-testimonials"
          eyebrow={
            <>
              <MessageSquareHeart aria-hidden className="size-3.5" /> In their words
            </>
          }
          title={
            <>
              What people said about <em className="text-electric-600">INSPIRE {year}</em>
            </>
          }
        />
        <SnapRow label="What people said" className="mt-4 sm:mt-8">
          {quotes.map((q, i) => (
            <figure key={i} className={cn("flex h-full flex-col rounded-2xl border border-t-4 border-navy/10 bg-white p-5 shadow-sm sm:p-6", QUOTE_TONE[i % QUOTE_TONE.length])}>
              <Quote aria-hidden className="size-6 text-navy/25" />
              <blockquote className="mt-2 flex-1 whitespace-pre-line text-base leading-relaxed text-ink sm:text-[1.05rem]">{q.quote}</blockquote>
              <figcaption className="mt-4 font-ui text-sm font-semibold text-slate-700">{WHO[q.who]}, INSPIRE {year}</figcaption>
            </figure>
          ))}
        </SnapRow>
      </div>
    </section>
  );
}

export function ExploreBento({ presenters, speakers }: { presenters: StudentPresenter[]; speakers: Speaker[] }) {
  const faces = presenters.filter((p) => p.photoUrl).slice(0, 5);
  const speakerFaces = speakers.filter((s) => s.portraitUrl).slice(0, 4);
  return (
    <section aria-labelledby="explore-title" className="bg-paper pb-5 sm:pb-8">
      <div className="container-page">
        <Header id="explore-title" eyebrow="Explore" title={<>Relive the <em className="text-electric-600">day</em></>} />
        <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-4 lg:grid-cols-4 lg:grid-rows-2">
          <li className="col-span-2 lg:row-span-2">
            <Link href="/presenters" className="bento-link group flex h-full min-h-[11rem] flex-col justify-between bg-midnight p-5 text-paper sm:p-7">
              <div aria-hidden className="absolute -right-16 -top-16 size-56 rounded-full bg-cyan/15 blur-3xl" />
              <div className="relative flex items-start justify-between">
                <span className="grid size-11 place-items-center rounded-2xl bg-white/10 text-gold-300">
                  <Presentation aria-hidden className="size-5" />
                </span>
                <ArrowUpRight aria-hidden className="size-5 text-paper/60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </div>
              <div className="relative">
                {faces.length > 0 && (
                  <div className="mb-3 flex -space-x-3">
                    {faces.map((p) => (
                      <Face key={p.id} name={p.fullName} url={p.photoUrl} className="size-11 ring-2 ring-midnight sm:size-14" />
                    ))}
                    {presenters.length > faces.length && (
                      <span className="grid size-11 place-items-center rounded-full bg-gold-300 text-xs font-bold text-midnight ring-2 ring-midnight sm:size-14 sm:text-sm">
                        +{presenters.length - faces.length}
                      </span>
                    )}
                  </div>
                )}
                <h3 className="font-display text-2xl font-normal sm:text-4xl">Student presenters</h3>
                <p className="mt-1 text-sm text-paper/70 sm:text-base">Every talk and poster from the day, with the winners first.</p>
              </div>
            </Link>
          </li>
          <Tile href="/speakers" icon={<Mic aria-hidden className="size-5" />} tone="tone-sky" title="Speakers &amp; staff" body="Keynote speakers, workshop leads and supporting staff">
            {speakerFaces.length > 0 && (
              <div className="mt-2 flex -space-x-2">
                {speakerFaces.map((s) => (
                  <Face key={s.id} name={s.fullName} url={s.portraitUrl} className="size-8 ring-2 ring-white" />
                ))}
              </div>
            )}
          </Tile>
          <Tile href="/gallery" icon={<Images aria-hidden className="size-5" />} tone="tone-coral" title="Gallery" body="Photos from the day, and add your own" />
          <Tile href="/workshops" icon={<Shapes aria-hidden className="size-5" />} tone="tone-teal" title="Workshops" body="What each workshop covered" />
          <Tile href="/about" icon={<Info aria-hidden className="size-5" />} tone="tone-plum" title="About INSPIRE" body="Our story and committee" />
        </ul>
      </div>
    </section>
  );
}

function Tile({ href, icon, tone, title, body, children }: { href: string; icon: ReactNode; tone: string; title: string; body: string; children?: ReactNode }) {
  return (
    <li>
      <Link href={href} className="bento-link group flex h-full min-h-[8.5rem] flex-col p-4 sm:p-6">
        <div className="flex items-start justify-between">
          <span className={cn("icon-chip rounded-2xl", tone)}>{icon}</span>
          <ArrowUpRight aria-hidden className="size-4 text-slate transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </div>
        <h3 className="mt-auto pt-3 font-display text-lg font-normal leading-tight text-ink sm:text-xl">{title}</h3>
        <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-slate-700 sm:text-sm">{body}</p>
        {children}
      </Link>
    </li>
  );
}

function Header({ id, eyebrow, title, link }: { id: string; eyebrow: ReactNode; title: ReactNode; link?: { href: string; label: string } }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div>
        <p className="eyebrow inline-flex items-center gap-1.5 text-electric-600">{eyebrow}</p>
        <h2 id={id} className="mt-1.5 text-[1.85rem] font-normal leading-[1.02] text-ink sm:text-5xl">
          {title}
        </h2>
      </div>
      {link && (
        <Link href={link.href} className="group inline-flex min-h-11 shrink-0 items-center gap-1.5 font-ui text-sm font-semibold text-navy">
          {link.label} <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-1" />
        </Link>
      )}
    </div>
  );
}

/** A round photo, or initials when there isn't one. */
export function Face({ name, url, className }: { name: string; url: string | null; className?: string }) {
  return (
    <span className={cn("relative block shrink-0 overflow-hidden rounded-full bg-navy-700", className)}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
      ) : (
        <span aria-hidden className="grid size-full place-items-center font-display text-sm font-normal text-paper">
          {initials(name)}
        </span>
      )}
    </span>
  );
}
