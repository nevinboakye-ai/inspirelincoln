import type { Metadata } from "next";
import Link from "next/link";
import { Award, Camera, ImagePlus, Images, MessageSquareHeart } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { GallerySlideshow } from "@/components/post-conference/gallery-slideshow";
import { getEdition, getGallery } from "@/lib/data/content";
import { loadPublicGallery, type GalleryPhoto } from "@/lib/post-conference/gallery";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Gallery",
  description: "Photos from the INSPIRE National Medical Research Conference: the talks, posters, workshops and prize-giving.",
  alternates: { canonical: "/gallery" },
};

/**
 * The photos from the day, open to everyone: no account needed. The
 * committee's official photos come first, then the ones delegates added
 * and the committee accepted. Adding photos still needs an INSPIRE account.
 */
export default async function GalleryPage() {
  const [edition, official, shared] = await Promise.all([getEdition(), getGallery(), loadPublicGallery()]);
  const photos: GalleryPhoto[] = [
    ...official
      .filter((p) => p.kind === "image" && p.year === edition.year)
      .map((p) => ({
        id: `official-${p.id}`,
        url: p.url,
        width: p.width || null,
        height: p.height || null,
        caption: p.caption || p.alt || null,
        credit: p.credit || "the INSPIRE committee",
        mine: false,
      })),
    ...shared,
  ];

  return (
    <>
      <PageHero
        size="compact"
        eyebrow={`${edition.year} Gallery`}
        title={
          <>
            The day <em className="text-gold-300">in pictures</em>
          </>
        }
        intro="Photos from the talks, posters, workshops and prize-giving. Flick through them here, or go full screen."
      />

      <section className="bg-paper pb-12 pt-5 sm:py-14">
        <div className="container-page">
          {photos.length > 0 && (
            <p className="mb-3 flex items-center gap-2 font-ui text-sm font-semibold text-slate-700">
              <Images aria-hidden className="size-4 text-electric-600" />
              {photos.length} photo{photos.length === 1 ? "" : "s"} from INSPIRE {edition.year}
            </p>
          )}
          <GallerySlideshow photos={photos} canReport={false} />

          <ul className="mt-8 grid gap-3 sm:mt-10 sm:gap-4 lg:grid-cols-3">
            <Step href="/portal/gallery#add" icon={<ImagePlus aria-hidden className="size-5" />} tone="tone-coral" title="Add your photos" body="Log in to share yours. The committee checks each one first." />
            <Step href="/portal/after" icon={<MessageSquareHeart aria-hidden className="size-5" />} tone="tone-plum" title="Give feedback" body="Two minutes that shape next year's INSPIRE." />
            <Step href="/presenters#winners" icon={<Award aria-hidden className="size-5" />} tone="tone-gold" title="See the winners" body="The prize-winning talks and posters." />
          </ul>

          <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-slate sm:text-sm">
            <Camera aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              In a photo you&apos;d like taken down?{" "}
              <Link href="/contact" className="font-semibold text-navy underline underline-offset-4">
                Contact the committee
              </Link>{" "}
              with the photo number, or ask from the photo itself in the gallery in My Hub.
            </span>
          </p>
        </div>
      </section>
    </>
  );
}

function Step({ href, icon, tone, title, body }: { href: string; icon: React.ReactNode; tone: string; title: string; body: string }) {
  return (
    <li>
      <Link href={href} className="bento-link flex h-full items-center gap-4 p-4 sm:p-5">
        <span className={`icon-chip shrink-0 rounded-2xl ${tone}`}>{icon}</span>
        <span className="block">
          <span className="block font-display text-base font-normal leading-tight text-ink sm:text-lg">{title}</span>
          <span className="mt-0.5 block text-xs leading-snug text-slate-700 sm:text-sm">{body}</span>
        </span>
      </Link>
    </li>
  );
}
