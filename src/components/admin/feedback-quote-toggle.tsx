"use client";
import { useOptimistic, useState, useTransition } from "react";
import { Check, House } from "lucide-react";
import { setFeedbackQuote } from "@/app/admin/feedback/actions";
import type { QuoteField } from "@/lib/post-conference/feedback";
import { cn } from "@/lib/cn";

/** A button on one feedback comment that puts it on the homepage, without a name, or takes it off. */
export function FeedbackQuoteToggle({ refId, field, featured }: { refId: string; field: QuoteField; featured: boolean }) {
  const [on, setOn] = useOptimistic(featured, (_: boolean, next: boolean) => next);
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-pressed={on}
        onClick={() =>
          start(async () => {
            setError(null);
            setOn(!on);
            const res = await setFeedbackQuote({ ref: refId, field, on: !on });
            if (!res.ok) setError(res.error ?? "That couldn't be saved.");
          })
        }
        className={cn(
          "tap inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ring-1",
          on ? "bg-success/10 text-success ring-success/25" : "bg-white text-slate-700 ring-navy/15 hover:bg-paper-200",
        )}
      >
        {on ? <Check aria-hidden className="size-3.5" /> : <House aria-hidden className="size-3.5" />}
        {on ? "On the homepage" : "Show on homepage"}
      </button>
      {error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
