import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import { PresentationLibrary } from "@/components/presentations/library";
import { WorkStats } from "@/components/presentations/work-stats";
import { getPresentations } from "@/lib/data/content";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Slides & posters",
  description: "Read the slides and research posters that medical students presented at the INSPIRE National Medical Research Conference, right in your browser.",
  alternates: { canonical: "/presenters/work" },
};

export default async function WorkPage() {
  const items = await getPresentations();
  return (
    <>
      <PageHero
        size="compact"
        eyebrow="2026 Research"
        title={
          <>
            Slides <em className="text-gold-300">&amp; posters</em>
          </>
        }
        intro={
          items.length
            ? "The research our presenters brought to INSPIRE. Open any talk or poster to read it here, slide by slide or zoomed right in."
            : "The presenters' slides and posters will be here soon."
        }
      >
        {items.length > 0 && <WorkStats items={items} />}
        <Link href="/presenters" className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm text-paper/70 underline-offset-4 hover:text-paper hover:underline sm:mt-6">
          <ArrowLeft aria-hidden className="size-4" /> Presenters &amp; winners
        </Link>
      </PageHero>
      {items.length > 0 && <PresentationLibrary items={items} />}
    </>
  );
}
