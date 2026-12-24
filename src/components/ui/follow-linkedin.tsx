import { ArrowUpRight } from "lucide-react";
import { LINKEDIN_URL } from "@/lib/site";
import { LinkedInMark } from "@/components/ui/social";
import { cn } from "@/lib/cn";

const NEW_TAB = <span className="sr-only"> (opens LinkedIn in a new tab)</span>;

/**
 * A prompt to follow the INSPIRE society's LinkedIn page.
 * - banner: a full-width band, for public pages (the homepage, Contact).
 * - row: one row in a list of links, as in "Stay in touch" on My Hub.
 * - note: a quiet line, for pages where LinkedIn already comes up (certificates).
 */
export function FollowLinkedIn({ variant, className }: { variant: "banner" | "row" | "note"; className?: string }) {
  if (variant === "row") {
    return (
      <a
        href={LINKEDIN_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={cn("tap flex min-h-14 items-center gap-3 rounded-xl border border-navy/10 px-3 py-2 hover:border-navy/25", className)}
      >
        <span className="icon-chip-sm bg-[#0a66c2] text-white">
          <LinkedInMark className="size-4" />
        </span>
        <span className="min-w-0 flex-1 text-sm font-semibold text-ink">
          Follow INSPIRE on LinkedIn
          <span className="block text-xs font-normal text-slate-700">News, research opportunities and next year&apos;s dates</span>
          {NEW_TAB}
        </span>
        <ArrowUpRight aria-hidden className="size-4 shrink-0 text-electric-600" />
      </a>
    );
  }

  if (variant === "note") {
    return (
      <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-navy/10 bg-white px-4 py-3 text-sm text-slate-700", className)}>
        <LinkedInMark className="size-4 shrink-0 text-[#0a66c2]" />
        <span>Adding your certificate to LinkedIn? Follow INSPIRE there too, to hear about next year first.</span>
        <a href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1 font-semibold text-electric-600 hover:underline">
          Follow INSPIRE <ArrowUpRight aria-hidden className="size-3.5" />
          {NEW_TAB}
        </a>
      </p>
    );
  }

  return (
    <div className={cn("relative isolate flex flex-col gap-4 overflow-hidden rounded-3xl bg-[#0a66c2] p-5 text-white sm:flex-row sm:items-center sm:gap-6 sm:p-7", className)}>
      <LinkedInMark className="pointer-events-none absolute -bottom-10 -right-6 -z-10 size-44 text-white/10" />
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-[#0a66c2]">
        <LinkedInMark className="size-6" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-2xl font-normal leading-tight sm:text-3xl">Follow INSPIRE on LinkedIn</h2>
        <p className="mt-1 text-sm text-white/85 sm:text-base">Be the first to hear about next year&apos;s conference, research opportunities and news from the society.</p>
      </div>
      <a
        href={LINKEDIN_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="tap inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-white px-6 font-ui text-sm font-semibold text-[#0a66c2] hover:bg-white/90"
      >
        Follow us <ArrowUpRight aria-hidden className="size-4" />
        {NEW_TAB}
      </a>
    </div>
  );
}
