"use client";
import { Award as AwardIcon, Check, EyeOff, Loader2 } from "lucide-react";
import { useId, useState } from "react";
import { useFormStatus } from "react-dom";
import { savePresenterOutcome } from "@/app/admin/presenters/actions";
import { AWARDS, AWARD_LABEL, CITATION_MAX, type Award } from "@/lib/awards";
import { cn } from "@/lib/cn";
import { btn } from "@/components/admin/ui";

function Save({ dirty }: { dirty: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || !dirty} className={cn(btn.primary, "min-w-28")}>
      {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Check aria-hidden className="size-4" />}
      {pending ? "Saving" : "Save"}
    </button>
  );
}

const seg = "relative flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-electric/25";

/**
 * Whether one presenter presented, and their prize. Someone who didn't
 * present can't hold a prize, so choosing "Didn't present" clears it.
 */
export function PresenterOutcomeForm({
  presenterId,
  kind,
  noShow,
  award,
  citation,
}: {
  presenterId: string;
  kind: "oral" | "poster";
  noShow: boolean;
  award: Award | null;
  citation: string | null;
}) {
  const id = useId();
  const [status, setStatus] = useState<"presented" | "no_show">(noShow ? "no_show" : "presented");
  const [prize, setPrize] = useState<Award | "">(award ?? "");
  const [line, setLine] = useState(citation ?? "");
  const away = status === "no_show";
  const dirty = away !== noShow || (!away && ((prize || null) !== award || (prize !== "" && line.trim() !== (citation ?? ""))));

  return (
    <form action={savePresenterOutcome} className="space-y-3">
      <input type="hidden" name="presenter_id" value={presenterId} />
      <input type="hidden" name="kind" value={kind} />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto] lg:items-end">
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate">On the day</legend>
          <div className="flex gap-1 rounded-xl bg-paper-200 p-1">
            <label className={cn(seg, !away ? "bg-white text-ink shadow-sm" : "text-slate-700 hover:text-ink")}>
              <input type="radio" name="status" value="presented" checked={!away} onChange={() => setStatus("presented")} className="sr-only" />
              Presented
            </label>
            <label className={cn(seg, away ? "bg-danger text-white shadow-sm" : "text-slate-700 hover:text-ink")}>
              <input type="radio" name="status" value="no_show" checked={away} onChange={() => setStatus("no_show")} className="sr-only" />
              <EyeOff aria-hidden className="size-3.5" />
              Didn&apos;t present
            </label>
          </div>
        </fieldset>

        <fieldset disabled={away} className="min-w-0 disabled:opacity-50">
          <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate">Prize</legend>
          <div className="flex flex-wrap gap-1 rounded-xl bg-paper-200 p-1">
            {(["", ...AWARDS] as const).map((a) => {
              const on = prize === a && !away;
              return (
                <label
                  key={a || "none"}
                  className={cn(
                    seg,
                    "flex-none sm:flex-1",
                    on
                      ? a === "winner"
                        ? "bg-gradient-to-br from-gold-300 via-gold to-gold-600 text-midnight shadow-sm"
                        : a === "runner_up"
                          ? "bg-gradient-to-br from-white via-[#dfe5ee] to-[#aeb9c9] text-midnight shadow-sm"
                          : a === "highly_commended"
                            ? "bg-gradient-to-br from-[#f1d3b5] via-[#d9a77a] to-[#a8693c] text-midnight shadow-sm"
                            : "bg-white text-ink shadow-sm"
                      : "text-slate-700 hover:text-ink",
                  )}
                >
                  <input type="radio" name="award" value={a} checked={prize === a} onChange={() => setPrize(a)} className="sr-only" />
                  {a && <AwardIcon aria-hidden className="size-3.5" />}
                  {a ? AWARD_LABEL[a].label : "None"}
                </label>
              );
            })}
          </div>
        </fieldset>

        <Save dirty={dirty} />
      </div>

      {!away && prize && (
        <div className="pop-in">
          <label htmlFor={`${id}-c`} className="text-xs font-semibold uppercase tracking-wider text-slate">
            A line from the judges <span className="font-normal normal-case tracking-normal">(optional, shown on their card)</span>
          </label>
          <input
            id={`${id}-c`}
            name="citation"
            value={line}
            onChange={(e) => setLine(e.target.value)}
            maxLength={CITATION_MAX}
            placeholder="For example: A clear, confident talk with a genuinely useful finding."
            className="mt-1.5 min-h-11 w-full rounded-xl border border-navy/15 bg-white px-3.5 text-sm text-ink placeholder:text-slate focus:border-electric focus:outline-none focus:ring-4 focus:ring-electric/15"
          />
        </div>
      )}
      {away && (
        <p className="pop-in text-sm text-slate-700">
          They&apos;ll be taken off the public Presenters page. Their account, files and marks stay as they are, and you can switch this back at any time.
        </p>
      )}
    </form>
  );
}
