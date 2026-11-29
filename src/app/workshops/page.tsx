import type { Metadata } from "next";
import { PageHero } from "@/components/layout/page-hero";
import { WorkshopGrid } from "@/components/home/sections";
import { getWorkshops } from "@/lib/data/content";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Workshops",
  description: "Six interactive, clinician-led workshops: publishing, digital health, evidence-based medicine, portfolios, digital surgery and simulation, and global digital health inequalities.",
  alternates: { canonical: "/workshops" },
};

export default async function WorkshopsPage() {
  const workshops = await getWorkshops();
  return (
    <>
      <PageHero
        size="compact"
        eyebrow="Workshops · INSPIRE 2026"
        title={
          <>
            {workshops.length ? `${workshops.length} workshops.` : "Workshops."} <em className="text-afterglow">Real skills.</em>
          </>
        }
        intro="Small-group, clinician-led sessions where delegates practised, questioned and discussed. See what each one covered."
      />
      <section className="bg-paper pb-10 pt-5 sm:py-16">
        <div className="container-page">
          <WorkshopGrid workshops={workshops} />
        </div>
      </section>
    </>
  );
}
