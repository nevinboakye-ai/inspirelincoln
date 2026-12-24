import type { Metadata } from "next";
import { Download, Eye } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getSwitches } from "@/lib/switches";
import { ComingSoon } from "@/components/ui/coming-soon";
import { BookletReader } from "@/components/release/booklet-reader";
import { CertificatePrompt } from "@/components/release/certificate-prompt";
import type { BookletManifest } from "@/components/release/flipbook-engine";
import booklet from "@/lib/release/booklet.json";

// Checked on each visit, so the committee can preview the booklet before it's released.
export const dynamic = "force-dynamic";

const m = booklet as BookletManifest;

export const metadata: Metadata = {
  title: "Release: the post-conference booklet",
  description:
    "Read the INSPIRE 2026 post-conference booklet: the winners, every oral and poster presenter, the speakers, workshops and photos from the day. Leaf through it in 3D or download the PDF.",
  alternates: { canonical: "/release" },
  openGraph: { images: [{ url: `${m.base}/m/01.webp`, width: m.sizes.m, height: Math.round(m.sizes.m * m.aspect) }] },
};

export default async function ReleasePage() {
  const switches = await getSwitches();
  let preview = false;
  if (!switches.booklet_release) {
    const me = await getCurrentUser();
    const a = me?.profile.access;
    preview = Boolean(a && (a.owner || a.can.manage_platform || a.can.edit_website));
    if (!preview)
      return (
        <div className="bg-paper px-4 pb-20 pt-28 sm:pt-36">
          <div className="mx-auto max-w-3xl space-y-6">
            <ComingSoon eyebrow="Post-conference booklet">
              The INSPIRE 2026 booklet, with every presenter, speaker and photo from the day, is nearly ready. Check back here soon.
            </ComingSoon>
            <CertificatePrompt released={switches.certificates} />
          </div>
        </div>
      );
  }

  const pdfMb = (m.pdf.bytes / 1e6).toFixed(0);
  // One wrapper at the top of the page: on a client-side visit, Next.js scrolls the
  // page's first element into view, and without this it picked the certificate
  // section below the reader, so the page opened scrolled down past the booklet.
  return (
    <div className="relative">
      <link rel="preload" as="image" href={`${m.base}/thumbs.webp`} fetchPriority="high" />
      <link rel="preload" as="image" href={`${m.base}/m/01.webp`} fetchPriority="high" />
      <h1 className="sr-only">INSPIRE 2026 post-conference booklet</h1>
      {preview && (
        <p className="fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex w-fit max-w-[92%] items-center gap-2 rounded-full bg-warning px-4 py-2 text-sm font-semibold text-white shadow-lg lg:bottom-4">
          <Eye aria-hidden className="size-4 shrink-0" /> Preview: only the committee can see this. Turn it on in Platform, Site switches.
        </p>
      )}
      <BookletReader manifest={m} />
      <div className="bg-paper px-4 py-14 sm:py-20">
        <div className="mx-auto max-w-5xl space-y-10">
          <CertificatePrompt released={switches.certificates} />
          <section aria-labelledby="about-booklet" className="grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
            <div className="max-w-2xl">
              <p className="eyebrow text-electric-600">The record of the day</p>
              <h2 id="about-booklet" className="mt-2 font-display text-3xl text-ink sm:text-4xl">INSPIRE 2026, in {m.pages} pages</h2>
              <p className="mt-3 text-slate-700">
                Everything from Digital Health: From Innovation to Evidence: the prize winners, every oral and poster presenter, our keynote speakers and workshops, the people who made it happen, and the photos from the day.
              </p>
            </div>
            <a
              href="/release/download"
              download={m.pdf.name}
              className="tap inline-flex min-h-12 items-center justify-center gap-2 rounded-[4px] bg-navy px-6 font-ui font-semibold text-paper hover:bg-navy-800"
            >
              <Download aria-hidden className="size-4" /> Download the PDF ({pdfMb} MB)
            </a>
          </section>
        </div>
      </div>
    </div>
  );
}
