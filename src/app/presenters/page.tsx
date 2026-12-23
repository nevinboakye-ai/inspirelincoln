import type { Metadata } from "next";
import { PageHero } from "@/components/layout/page-hero";
import { PresenterStats } from "@/components/speakers/presenter-stats";
import { StudentPresenters } from "@/components/speakers/student-presenters";
import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import { getPresentations, getStudentPresenters } from "@/lib/data/content";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Presenters",
  description: "The medical students who presented their own research as oral and poster presenters at the INSPIRE National Medical Research Conference, the prize winners, and their slides and posters to read.",
  alternates: { canonical: "/presenters" },
};

export default async function PresentersPage() {
  const [presenters, work] = await Promise.all([getStudentPresenters(), getPresentations()]);
  const decks = work.filter((w) => w.kind === "oral").length;
  const posters = work.length - decks;
  return (
    <>
      <PageHero
        size="compact"
        eyebrow="2026 Presenters"
        title={
          <>
            Presenters <em className="text-gold-300">&amp; winners</em>
          </>
        }
        intro={
          presenters.length
            ? work.length
              ? "Medical students who presented their own research as talks and posters, the prizes the judges awarded, and their slides and posters to read."
              : "Medical students who presented their own research as talks and posters, and the prizes the judges awarded."
            : "This year's presenters will be listed here soon."
        }
      >
        {presenters.length > 0 && <PresenterStats presenters={presenters} />}
        {work.length > 0 && (
          <Link
            href="#everyone"
            className="group mt-4 inline-flex min-h-11 items-center gap-2.5 rounded-full bg-gold py-1.5 pl-2 pr-4 font-ui text-sm font-semibold text-midnight shadow-[0_10px_30px_-12px_rgba(232,180,60,0.8)] transition-colors hover:bg-gold-300 sm:mt-6"
          >
            <span className="grid size-8 place-items-center rounded-full bg-midnight/10">
              <FileText aria-hidden className="size-4" />
            </span>
            Read the slides &amp; posters
            <span className="hidden font-normal text-midnight/70 sm:inline">
              {[decks && `${decks} deck${decks === 1 ? "" : "s"}`, posters && `${posters} poster${posters === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
            </span>
            <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        )}
      </PageHero>
      {presenters.length > 0 && <StudentPresenters presenters={presenters} work={work} />}
    </>
  );
}
