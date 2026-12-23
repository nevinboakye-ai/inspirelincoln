"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { saveShareWork } from "@/app/portal/actions";
import { cn } from "@/lib/cn";
import { ResultBanner } from "@/components/portal/profile-forms";

/**
 * A presenter's choice about their slides or poster on the public Slides &
 * posters page. Not answering counts as yes, as the notice email explained.
 */
export function ShareWorkForm({ current, noun, live }: { current: boolean | null; noun: "slides" | "poster"; live: boolean }) {
  const [state, action, pending] = useActionState(saveShareWork, null);
  const [pick, setPick] = useState<"yes" | "no">(current === false ? "no" : "yes");
  const saved = state?.ok ? pick : current === false ? "no" : "yes";
  const it = noun === "slides" ? "my slides" : "my poster";
  const options = [
    { value: "yes" as const, Icon: Eye, title: `Show ${it} on the website`, body: "Anyone can read it in their browser, with your name and university." },
    { value: "no" as const, Icon: EyeOff, title: `Keep ${it} off the website`, body: "Only you and the committee can see it, as before." },
  ];
  return (
    <form action={action}>
      <ResultBanner state={state} />
      <fieldset>
        <legend className="sr-only">Show {it} on the website?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {options.map((o) => {
            const on = pick === o.value;
            return (
              <label
                key={o.value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors",
                  on ? "border-navy bg-navy/[0.04] ring-1 ring-navy" : "border-navy/15 hover:border-navy/35",
                )}
              >
                <input type="radio" name="share" value={o.value} checked={on} onChange={() => setPick(o.value)} className="mt-0.5 size-5 shrink-0 accent-navy" />
                <span>
                  <span className="flex items-center gap-1.5 font-semibold text-ink">
                    <o.Icon aria-hidden className="size-4" /> {o.title}
                  </span>
                  <span className="mt-1 block text-sm text-slate-700">{o.body}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="submit"
          disabled={pending || (pick === saved && current !== null)}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[3px] bg-navy px-6 font-ui font-semibold text-paper hover:bg-navy-700 disabled:opacity-60"
        >
          {pending && <Loader2 aria-hidden className="size-4 animate-spin" />} Save my choice
        </button>
        {live && saved === "yes" && (
          <Link href="/presenters/work" className="text-sm font-medium text-electric-600 underline underline-offset-4">
            See the Slides &amp; posters page
          </Link>
        )}
      </div>
    </form>
  );
}
