import { ArrowUpRight } from "lucide-react";
import { LINKEDIN_URL } from "@/lib/site";
import { LinkedInMark } from "@/components/ui/social";
import { cn } from "@/lib/cn";

const NEW_TAB = <span className="sr-only"> (opens LinkedIn in a new tab)</span>;

/**
 * A prompt to follow the INSPIRE society's LinkedIn page.
 * - banner: one slim strip, for public pages (the homepage, Contact).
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
    <a
      href={LINKEDIN_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("group flex min-h-14 items-center gap-3 rounded-2xl border border-navy/10 bg-white px-4 py-2.5 hover:border-navy/25", className)}
    >
      <LinkedInMark className="size-5 shrink-0 text-[#0a66c2]" />
      <span className="min-w-0 flex-1 text-sm text-slate-700">
        <span className="font-semibold text-ink">Follow INSPIRE on LinkedIn</span>
        <span className="hidden sm:inline"> for next year&apos;s dates, research opportunities and news.</span>
        {NEW_TAB}
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 font-ui text-sm font-semibold text-electric-600">
        Follow <ArrowUpRight aria-hidden className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </span>
    </a>
  );
}
