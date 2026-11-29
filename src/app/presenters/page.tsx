import type { Metadata } from "next";
import { PageHero } from "@/components/layout/page-hero";
import { PresenterStats } from "@/components/speakers/presenter-stats";
import { StudentPresenters } from "@/components/speakers/student-presenters";
import { getStudentPresenters } from "@/lib/data/content";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Presenters",
  description: "The medical students who presented their own research as oral and poster presenters at the INSPIRE National Medical Research Conference.",
  alternates: { canonical: "/presenters" },
};

export default async function PresentersPage() {
  const presenters = await getStudentPresenters();
  return (
    <>
      <PageHero
        size="compact"
        eyebrow="Presenters · INSPIRE 2026"
        title={
          <>
            Presenters <em className="text-afterglow">&amp; winners</em>
          </>
        }
        intro={
          presenters.length
            ? "Medical students who presented their own research as talks and posters, and the prizes the judges awarded."
            : "This year's presenters will be listed here soon."
        }
      >
        {presenters.length > 0 && <PresenterStats presenters={presenters} />}
      </PageHero>
      {presenters.length > 0 && <StudentPresenters presenters={presenters} />}
    </>
  );
}
