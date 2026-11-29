import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Award, Camera, ImagePlus, Images, Lock, MessageSquareHeart } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { SnapRow } from "@/components/ui/snap-row";
import { getEdition, getGallery } from "@/lib/data/content";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Gallery",
  description: "Photos from the INSPIRE National Medical Research Conference, shared with everyone who took part.",
  alternates: { canonical: "/gallery" },
};

/**
 * The public door to the photos. The gallery itself lives in My Hub, where
 * only people with an INSPIRE account can see it (photos of delegates aren't
 * published openly), so this page explains that and links straight in. Any
 * photos the committee has published publicly are shown here too.
 */
export default async function GalleryPage() {
  const [edition, publicPhotos] = await Promise.all([getEdition(), getGallery()]);
  const photos = publicPhotos.filter((p) => p.kind === "image" && p.year === edition.year);

  return (
    <>
      <PageHero
        size="compact"
        eyebrow={`Gallery · INSPIRE ${edition.year}`}
        title={
          <>
            The day <em className="text-afterglow">in pictures</em>
          </>
        }
        intro="Photos from the talks, posters, workshops and prize-giving, shared with everyone who took part."
      />

      <section className="bg-paper pb-10 pt-5 sm:py-16">
        <div className="container-page">
          {photos.length > 0 && (
            <SnapRow label="Photos from the day" className="mb-5 sm:mb-10" itemClassName="w-[80%] sm:w-[45%] lg:w-[32%]">
              {photos.map((p) => (
                <figure key={p.id} className="bento h-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.thumbnailUrl ?? p.url} alt={p.alt} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
                  {p.caption && <figcaption className="px-4 py-3 text-sm text-slate-700">{p.caption}</figcaption>}
                </figure>
              ))}
            </SnapRow>
          )}

          <div className="grid gap-3 sm:gap-4 lg:grid-cols-12">
            <Link
              href="/portal/gallery"
              className="bento-link group relative flex min-h-[15rem] flex-col justify-end overflow-hidden bg-midnight p-5 text-paper sm:p-8 lg:col-span-7 lg:min-h-[22rem]"
            >
              <Mosaic />
              <div className="relative">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-paper/80 backdrop-blur">
                  <Lock aria-hidden className="size-3" /> For INSPIRE accounts
                </span>
                <h2 className="mt-3 font-display text-[1.75rem] font-bold leading-tight tracking-[-0.03em] sm:text-4xl">Open the gallery</h2>
                <p className="mt-1 max-w-md text-sm text-paper/75 sm:text-base">
                  A full-screen slideshow of every photo from the day. Log in with your INSPIRE account to see it.
                </p>
                <span className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-gradient-to-r from-gold-300 to-ember px-5 font-ui text-sm font-semibold text-midnight">
                  <Images aria-hidden className="size-4" /> View photos
                  <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>

            <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-5 lg:grid-cols-1">
              <Step href="/portal/gallery#add" icon={<ImagePlus aria-hidden className="size-5" />} tone="tone-coral" title="Add your photos" body="Share yours. The committee checks each one first." />
              <Step href="/portal/after" icon={<MessageSquareHeart aria-hidden className="size-5" />} tone="tone-plum" title="Give feedback" body="Two minutes that shape next year's INSPIRE." />
              <Step href="/presenters#winners" icon={<Award aria-hidden className="size-5" />} tone="tone-gold" title="See the winners" body="The prize-winning talks and posters." className="col-span-2 lg:col-span-1" />
            </ul>
          </div>

          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-slate sm:text-sm">
            <Camera aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              In a photo you&apos;d like taken down? Ask from the photo in the gallery, or{" "}
            <Link href="/contact" className="font-semibold text-navy underline underline-offset-4">
              contact the committee
            </Link>
            .
            </span>
          </p>
        </div>
      </section>
    </>
  );
}

function Step({ href, icon, tone, title, body, className }: { href: string; icon: React.ReactNode; tone: string; title: string; body: string; className?: string }) {
  return (
    <li className={className}>
      <Link href={href} className="bento-link flex h-full flex-col p-4 sm:p-5 lg:flex-row lg:items-center lg:gap-4">
        <span className={`icon-chip rounded-2xl ${tone}`}>{icon}</span>
        <span className="mt-3 block lg:mt-0">
          <span className="block font-display text-base font-bold leading-tight tracking-[-0.02em] text-ink sm:text-lg">{title}</span>
          <span className="mt-0.5 block text-xs leading-snug text-slate-700 sm:text-sm">{body}</span>
        </span>
      </Link>
    </li>
  );
}

/** Soft, blurred frames standing in for photos behind the gallery card. */
function Mosaic() {
  const frames = [
    "left-[6%] top-[8%] h-[38%] w-[34%] rotate-[-6deg] from-ember/60 to-gold/40",
    "left-[44%] top-[4%] h-[44%] w-[30%] rotate-[4deg] from-sky/60 to-navy-600/60",
    "right-[4%] top-[14%] h-[34%] w-[22%] rotate-[-3deg] from-gold-300/60 to-ember/40",
    "left-[22%] top-[38%] h-[30%] w-[26%] rotate-[3deg] from-plum/50 to-sky/40",
  ];
  return (
    <div aria-hidden className="absolute inset-0">
      {frames.map((f) => (
        <span key={f} className={`absolute rounded-2xl border border-white/20 bg-gradient-to-br shadow-2xl ${f}`} />
      ))}
      <div className="absolute inset-0 bg-gradient-to-t from-midnight via-midnight/70 to-transparent" />
    </div>
  );
}
