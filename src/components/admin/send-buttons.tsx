"use client";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { CalendarClock, Clock, Loader2, Send, X } from "lucide-react";
import type { ActionResult } from "@/app/portal/actions";
import { cn } from "@/lib/cn";
import { SCHEDULE_MAX_DAYS, SCHEDULE_MIN_LEAD_MINUTES, addDays, relativeTo, scheduledWhen, ukNowParts } from "@/lib/email/scheduled-shared";
import { zonedTimeToUtc } from "@/lib/time";
import { btn } from "./ui";

const small = "min-h-11 rounded-[3px] border border-navy/15 bg-white px-3 text-sm";

/** Quick choices: later today, tomorrow morning, next Monday morning. */
function quickPicks(now: Date) {
  const { date, time, weekday } = ukNowParts(now);
  const picks: { label: string; date: string; time: string }[] = [];
  const hour = Number(time.slice(0, 2));
  if (hour < 17) picks.push({ label: "This evening, 18:00", date, time: "18:00" });
  picks.push({ label: "Tomorrow, 09:00", date: addDays(date, 1), time: "09:00" });
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const toMonday = ((7 - days.indexOf(weekday)) % 7) || 7;
  if (toMonday > 1) picks.push({ label: "Monday, 09:00", date: addDays(date, toMonday), time: "09:00" });
  return picks;
}

/** The time now, kept up to date every 30 seconds. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** A send time that can be scheduled: far enough ahead, but not too far. */
export function isUsable(date: string, time: string, now: Date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return false;
  const at = zonedTimeToUtc(date, time).getTime();
  return at >= now.getTime() + SCHEDULE_MIN_LEAD_MINUTES * 60_000 && at <= now.getTime() + SCHEDULE_MAX_DAYS * 86_400_000;
}

/**
 * When to send. The time is UK time whatever the computer's own clock says,
 * and the summary underneath spells out the day, so there's no doubt.
 */
export function SendTimePicker({ date, time, onChange, idPrefix }: { date: string; time: string; onChange: (date: string, time: string) => void; idPrefix: string }) {
  const now = useNow();
  const today = ukNowParts(now).date;
  const at = date && /^\d{2}:\d{2}$/.test(time) ? zonedTimeToUtc(date, time) : null;
  const tooSoon = at && at.getTime() < now.getTime() + SCHEDULE_MIN_LEAD_MINUTES * 60_000;
  const tooFar = at && at.getTime() > now.getTime() + SCHEDULE_MAX_DAYS * 86_400_000;
  const picks = useMemo(() => quickPicks(now), [now]);
  return (
    // Changing the time isn't a change to the email, so it doesn't cancel a "Yes, send" step above.
    <div onChange={(e) => e.stopPropagation()} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {picks.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => onChange(p.date, p.time)}
            className={cn("min-h-10 rounded-full border px-3 text-sm font-medium", p.date === date && p.time === time ? "border-navy bg-navy text-paper" : "border-navy/15 bg-white text-ink hover:border-navy/40")}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-semibold text-ink" htmlFor={`${idPrefix}-date`}>
          Date
          <input id={`${idPrefix}-date`} type="date" min={today} max={addDays(today, SCHEDULE_MAX_DAYS)} value={date} onChange={(e) => onChange(e.target.value, time)} className={cn(small, "mt-1 block")} />
        </label>
        <label className="text-sm font-semibold text-ink" htmlFor={`${idPrefix}-time`}>
          Time (UK)
          <input id={`${idPrefix}-time`} type="time" step={300} value={time} onChange={(e) => onChange(date, e.target.value)} className={cn(small, "mt-1 block")} />
        </label>
      </div>
      <p className={cn("text-sm", tooSoon || tooFar ? "font-medium text-danger" : "text-slate-700")} aria-live="polite">
        {!at
          ? "Choose a date and time."
          : tooSoon
            ? `That's too soon. Choose a time at least ${SCHEDULE_MIN_LEAD_MINUTES} minutes from now, or send it straight away.`
            : tooFar
              ? `Choose a time within the next ${SCHEDULE_MAX_DAYS} days.`
              : <>Goes out on <strong className="text-ink">{scheduledWhen(at)}</strong> UK time, {relativeTo(at, now)}.</>}
      </p>
    </div>
  );
}

/** Starts a schedule at the next tidy time: tomorrow at 09:00. */
const defaultTime = () => ({ date: addDays(ukNowParts().date, 1), time: "09:00" });

/**
 * The buttons at the foot of each email form: a test to yourself, send now
 * (with a "Yes, send" step), or schedule for later. Scheduling submits the
 * form with intent "schedule" and the chosen UK time in "sendAt", and goes
 * through the same checks as sending, so a scheduled email is one that
 * would have gone if sent now.
 */
export function SendButtons({
  test,
  pending,
  disabled,
  confirming,
  setConfirming,
  sendLabel,
  confirmLabel,
  scheduleLabel,
  confirmNote,
  state,
  sendDisabled = false,
}: {
  /** The form's own "Send me a test" button. */
  test: ReactNode;
  pending: boolean;
  disabled: boolean;
  confirming: boolean;
  setConfirming: (v: boolean) => void;
  sendLabel: string;
  confirmLabel: string;
  scheduleLabel: string;
  confirmNote?: ReactNode;
  /** Sending now isn't possible yet, though scheduling is (certificates not released yet). */
  sendDisabled?: boolean;
  /** The last result, shown by the buttons too, since the form's own banner may be scrolled out of sight. */
  state?: ActionResult;
}) {
  const [scheduling, setScheduling] = useState(false);
  const [when, setWhen] = useState(defaultTime);
  const pickerId = useId();
  const now = useNow();
  const usable = isUsable(when.date, when.time, now);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {test}
        {confirming ? (
          <>
            <button name="intent" value="send" disabled={pending || disabled || sendDisabled} className={btn.primary}>
              {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4" />} {confirmLabel}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="min-h-11 px-3 text-sm font-medium text-slate-700">Cancel</button>
          </>
        ) : (
          <button type="button" onClick={() => { setConfirming(true); setScheduling(false); }} disabled={pending || disabled || sendDisabled} className={btn.primary}>
            <Send aria-hidden className="size-4" /> {sendLabel}
          </button>
        )}
        <button
          type="button"
          onClick={() => { setScheduling(!scheduling); setConfirming(false); }}
          disabled={pending || disabled}
          aria-expanded={scheduling}
          className={cn(btn.secondary, scheduling && "border-navy ring-1 ring-navy")}
        >
          <CalendarClock aria-hidden className="size-4" /> Schedule for later
        </button>
      </div>
      {confirming && confirmNote && <p className="text-sm text-slate-700">{confirmNote}</p>}
      {scheduling && (
        <div className="rounded-xl border border-navy/15 bg-paper p-4">
          <div className="mb-3 flex items-start justify-between gap-3">
            <p className="flex items-center gap-2 font-semibold text-ink"><Clock aria-hidden className="size-4" /> When should it go?</p>
            <button type="button" onClick={() => setScheduling(false)} aria-label="Close scheduling" className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-[3px] text-slate-700 hover:bg-white">
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <SendTimePicker idPrefix={pickerId} date={when.date} time={when.time} onChange={(date, time) => setWhen({ date, time })} />
          <input type="hidden" name="sendAt" value={usable ? `${when.date}T${when.time}` : ""} />
          <p className="mt-3 text-sm text-slate-700">
            At that time it goes exactly as if you pressed Send then, signed by you. Who gets it is worked out again when it goes, so anyone who joins these groups before then gets it too, and anyone you&apos;ve unticked still won&apos;t. Until then you can preview each person&apos;s email, change it or cancel it under Scheduled emails.
          </p>
          <button name="intent" value="schedule" disabled={pending || disabled || !usable} className={cn(btn.primary, "mt-3")}>
            {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <CalendarClock aria-hidden className="size-4" />} {scheduleLabel}
          </button>
        </div>
      )}
      {state && (state.error || state.message) && (
        <p role={state.error ? "alert" : "status"} className={cn("rounded-md border p-3 text-sm font-medium", state.error ? "border-danger/25 bg-danger/[0.06] text-danger" : "border-success/25 bg-success/[0.06] text-success")}>
          {state.error ?? state.message}
        </p>
      )}
    </div>
  );
}
