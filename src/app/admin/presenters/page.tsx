import type { Metadata } from "next";
import Link from "next/link";
import { Award as AwardIcon, ExternalLink, EyeOff, FileText, FileX, Gavel, Trophy, UserRoundX, Users } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { signAvatars } from "@/lib/avatar";
import { AWARD_LABEL, PRIZE_NAME, awardsFirst, isAward, type Award } from "@/lib/awards";
import { initials } from "@/lib/card";
import { cn } from "@/lib/cn";
import { rankResults, type JudgingKind } from "@/lib/judging";
import { loadJudging, loadMarks } from "@/lib/judging-server";
import { AdminHeader, Flash, btn } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { PresenterOutcomeForm } from "@/components/admin/presenter-outcome-form";

export const metadata: Metadata = { title: "Presenters page" };
export const dynamic = "force-dynamic";

type Kind = "oral" | "poster";
type Row = {
  id: string;
  kind: Kind;
  full_name: string;
  institution: string | null;
  presentation_title: string | null;
  avatar_path: string | null;
  room_name: string | null;
  talk: number | null;
  self_listed: boolean;
  no_show: boolean;
  award: string | null;
  citation: string | null;
};

const KIND_TAB: Record<Kind, string> = { oral: "Oral presenters", poster: "Poster presenters" };

const FLASH: Record<string, string> = {
  no_show: "Saved. They're no longer shown on the public Presenters page.",
  presented: "Saved. They're shown as a presenter again.",
  award: "Prize saved. Their card on the Presenters page now shows it.",
};

const ERROR: Record<string, string> = {
  view_as: "You're viewing as someone else, so changes are switched off.",
  needs_sql: "This needs a database update first. Run supabase/migrations/20261227000000_presenter_no_shows_and_winners.sql in the Supabase SQL editor, then try again.",
  invalid: "That didn't look right. Please check the prize and the judges' line, then try again.",
  error: "That couldn't be saved. Please try again.",
};

const MEDAL: Record<Award, string> = {
  winner: "bg-gradient-to-br from-gold-300 via-gold to-gold-600 text-midnight",
  runner_up: "bg-gradient-to-br from-white via-[#dfe5ee] to-[#aeb9c9] text-midnight",
  highly_commended: "bg-gradient-to-br from-[#f1d3b5] via-[#d9a77a] to-[#a8693c] text-midnight",
};

/** The judges' ranking for each presenter, to help choose the winners. Nothing if judging isn't set up. */
async function judgingRanks(db: Awaited<ReturnType<typeof requireAccess>>["db"], me: string) {
  const out = new Map<string, { rank: number | null; average: number | null }>();
  try {
    const j = await loadJudging(db, me);
    if (j.missing || j.failed) return out;
    const marks = await loadMarks(db, j.settings.editionId);
    for (const k of ["oral", "poster"] as JudgingKind[]) {
      for (const r of rankResults(j.entries, marks, j.criteria, k)) out.set(`${r.presenterId}:${k}`, { rank: r.rank, average: r.average });
    }
  } catch {
    /* Judging is optional here. */
  }
  return out;
}

export default async function PresentersPageAdmin({ searchParams }: { searchParams: Promise<{ kind?: string; saved?: string; error?: string }> }) {
  const sp = await searchParams;
  const { db, profile } = await requireAccess("manage_judging", "/admin/presenters");
  const [{ data, error }, ranks, sw, lib, libSw] = await Promise.all([
    db.rpc("presenter_outcomes_board"),
    judgingRanks(db, profile.id),
    db.from("site_switches").select("enabled").eq("key", "oral_presenters_public").maybeSingle(),
    // Their slides or poster, readable on the Presenters page (nothing before that setup SQL).
    db.rpc("presentation_library_board"),
    db.from("site_switches").select("enabled").eq("key", "presentation_library").maybeSingle(),
  ]);
  type WorkRow = { presenter_id: string; kind: Kind; has_file: boolean; keynote_only: boolean; share_presentation: boolean | null; shown: boolean };
  const work = new Map(((lib.data ?? []) as WorkRow[]).map((w) => [`${w.presenter_id}:${w.kind}`, w]));
  const workReady = !lib.error;
  const workOn = Boolean(libSw.data?.enabled);
  const needsSql = Boolean(error && (error.code === "PGRST202" || /does not exist|could not find/i.test(error.message)));
  const rows = ((data ?? []) as Row[]).map((r) => ({ ...r, award: isAward(r.award) ? r.award : null }));
  const photos = await signAvatars(db, rows.map((r) => r.avatar_path));
  const pageOn = Boolean(sw.data?.enabled);

  const kind: Kind = sp.kind === "poster" ? "poster" : sp.kind === "oral" ? "oral" : rows.some((r) => r.kind === "oral") ? "oral" : "poster";
  const people = awardsFirst(rows.filter((r) => r.kind === kind));
  const count = (k: Kind, f: (r: (typeof rows)[number]) => boolean) => rows.filter((r) => r.kind === k && f(r)).length;
  const shown = (r: Row) => r.self_listed && !r.no_show;

  return (
    <div>
      <AdminHeader
        title="Presenters page"
        description="Choose who appears on the public Presenters page after the conference. Mark anyone who confirmed but didn't present, so they're taken off the page, and award the prizes so the winners' cards stand out. Nothing else about the presenter changes."
        actions={
          <>
            <Link href="/admin/judging" className={btn.secondary}>
              <Gavel aria-hidden className="size-4" /> Judging results
            </Link>
            <a href="/presenters" target="_blank" rel="noreferrer" className={btn.primary}>
              <ExternalLink aria-hidden className="size-4" /> View the page
            </a>
          </>
        }
      />
      {sp.saved && FLASH[sp.saved] && <Flash>{FLASH[sp.saved]}</Flash>}
      {sp.error && (
        <p role="alert" className="mb-6 rounded-md border border-danger/25 bg-danger/[0.06] p-4 text-sm font-medium text-danger">
          {ERROR[sp.error] ?? ERROR.error}
        </p>
      )}
      {!pageOn && !needsSql && (
        <p className="mb-6 rounded-xl border border-warning/30 bg-warning/[0.07] p-4 text-sm text-[#7a4a00]">
          The Presenters page is switched off, so visitors can&apos;t see it yet. Switch on &ldquo;Presenters page&rdquo; under Settings when you&apos;re ready. You can make changes here either way.
        </p>
      )}

      {pageOn && workReady && !workOn && !needsSql && (
        <p className="mb-6 rounded-xl border border-navy/15 bg-white p-4 text-sm text-slate-700">
          <FileText aria-hidden className="mr-1.5 inline size-4 text-navy" />
          Slides and posters aren&apos;t readable on the Presenters page yet. Once presenters have been told their work will be shared (and how to opt out in My Hub &gt; My submission), switch on &ldquo;Slides &amp; posters&rdquo; under Settings.
        </p>
      )}
      {needsSql ? (
        <p className="rounded-xl border border-navy/10 bg-white p-6 text-slate-700">{ERROR.needs_sql}</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {(["oral", "poster"] as Kind[]).map((k) => (
              <div key={k} className="rounded-xl border border-navy/10 bg-white p-5">
                <p className="eyebrow text-slate">{KIND_TAB[k]}</p>
                <p className="mt-2 font-display text-3xl text-ink">
                  {count(k, shown)} <span className="text-base text-slate">shown</span>
                </p>
                <p className="mt-1 text-sm text-slate-700">
                  {count(k, (r) => r.no_show)} didn&apos;t present
                  {count(k, (r) => !r.self_listed) ? `, ${count(k, (r) => !r.self_listed)} hid themselves` : ""}
                </p>
                {workReady && (
                  <p className="mt-1 text-sm text-slate-700">
                    {count(k, (r) => Boolean(work.get(`${r.id}:${k}`)?.shown))} {k === "oral" ? "slide decks" : "posters"} {workOn ? "online" : "ready to go online"}
                    {count(k, (r) => work.get(`${r.id}:${k}`)?.share_presentation === false) ? `, ${count(k, (r) => work.get(`${r.id}:${k}`)?.share_presentation === false)} kept theirs off` : ""}
                  </p>
                )}
              </div>
            ))}
            {(["oral", "poster"] as Kind[]).map((k) => {
              const won = awardsFirst(rows.filter((r) => r.kind === k && r.award));
              return (
                <div key={`w-${k}`} className={cn("rounded-xl border p-5", won.length ? "border-gold/50 bg-gradient-to-br from-gold/10 to-white" : "border-navy/10 bg-white")}>
                  <p className="eyebrow flex items-center gap-1.5 text-slate">
                    <Trophy aria-hidden className="size-3.5 text-gold-600" /> {PRIZE_NAME[k]}
                  </p>
                  {won.length ? (
                    <ul className="mt-2 space-y-1 text-sm">
                      {won.map((r) => (
                        <li key={r.id} className="flex items-center gap-2">
                          <span className={cn("grid h-5 min-w-8 place-items-center rounded-full px-1.5 text-[0.65rem] font-bold", MEDAL[r.award!])}>{AWARD_LABEL[r.award!].place}</span>
                          <span className="truncate font-semibold text-ink">{r.full_name}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-slate-700">No prizes awarded yet.</p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-display text-2xl text-ink">
              <Users aria-hidden className="size-5 text-navy" /> Presenters
            </h2>
            <div role="tablist" className="flex gap-1 rounded-xl bg-paper-200 p-1">
              {(["oral", "poster"] as Kind[]).map((k) => (
                <Link key={k} role="tab" aria-selected={k === kind} href={`/admin/presenters?kind=${k}`} className={cn("min-h-10 rounded-lg px-4 py-2 text-sm font-semibold", k === kind ? "bg-white text-ink shadow-sm" : "text-slate-700")}>
                  {KIND_TAB[k]} <span className="ml-1 tabular-nums text-slate">{rows.filter((r) => r.kind === k).length}</span>
                </Link>
              ))}
            </div>
          </div>
          <p className="mt-2 text-sm text-slate-700">
            Prize winners are listed first. The judges&apos; ranking from the Judging page is shown beside each person to help you choose; it doesn&apos;t award anything by itself.
          </p>

          {people.length === 0 ? (
            <p className="mt-4 rounded-xl border border-navy/10 bg-white p-6 text-slate-700">No {KIND_TAB[kind].toLowerCase()} yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {people.map((r) => {
                const rank = ranks.get(`${r.id}:${kind}`);
                const photo = r.avatar_path ? photos.get(r.avatar_path) : null;
                return (
                  <li
                    key={r.id}
                    id={`p-${r.id}`}
                    className={cn(
                      "scroll-mt-28 rounded-2xl border bg-white p-4 sm:p-5",
                      r.award ? "border-gold/60 shadow-[0_14px_34px_-24px_rgba(165,128,42,0.7)]" : r.no_show ? "border-danger/25 bg-danger/[0.02]" : "border-navy/10",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      {photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photo} alt="" className={cn("size-12 shrink-0 rounded-full object-cover", r.no_show && "opacity-50 grayscale")} />
                      ) : (
                        <span aria-hidden className={cn("grid size-12 shrink-0 place-items-center rounded-full bg-paper-200 font-display text-lg text-navy", r.no_show && "opacity-50")}>
                          {initials(r.full_name)}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn("font-semibold text-ink", r.no_show && "text-slate line-through decoration-danger/50")}>{r.full_name}</span>
                          {r.award && (
                            <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold", MEDAL[r.award])}>
                              <AwardIcon aria-hidden className="size-3" /> {AWARD_LABEL[r.award].label}
                            </span>
                          )}
                          {r.no_show && (
                            <Badge tone="danger">
                              <UserRoundX aria-hidden className="size-3" /> Didn&apos;t present: hidden
                            </Badge>
                          )}
                          {!r.self_listed && (
                            <Badge tone="neutral">
                              <EyeOff aria-hidden className="size-3" /> Hid themselves
                            </Badge>
                          )}
                          {workReady && <WorkBadge w={work.get(`${r.id}:${kind}`)} k={kind} href={`/presenters?read=${kind}-${r.id}`} live={workOn} />}
                          {kind === "oral" && (r.room_name || r.talk) && <Badge tone="neutral">{[r.room_name, r.talk ? `talk ${r.talk}` : null].filter(Boolean).join(", ")}</Badge>}
                          {rank && rank.average !== null && (
                            <Badge tone={rank.rank && rank.rank <= 3 ? "electric" : "neutral"}>
                              <Gavel aria-hidden className="size-3" /> {rank.rank ? `Judges' #${rank.rank}` : "Provisional"} · {rank.average.toFixed(1)}%
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-sm text-slate-700">{[r.institution, r.presentation_title].filter(Boolean).join(" · ")}</p>
                      </div>
                    </div>
                    <div className="mt-4 border-t border-navy/10 pt-4">
                      <PresenterOutcomeForm presenterId={r.id} kind={kind} noShow={r.no_show} award={r.award} citation={r.citation} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/** Whether their slides or poster can be read on the Presenters page, and why not. */
function WorkBadge({ w, k, href, live }: { w?: { has_file: boolean; keynote_only: boolean; share_presentation: boolean | null; shown: boolean }; k: Kind; href: string; live: boolean }) {
  const noun = k === "oral" ? "Slides" : "Poster";
  if (!w || (!w.has_file && !w.keynote_only))
    return (
      <Badge tone="neutral">
        <FileX aria-hidden className="size-3" /> No {noun.toLowerCase()} uploaded
      </Badge>
    );
  if (w.keynote_only)
    return (
      <Badge tone="warning">
        <FileX aria-hidden className="size-3" /> Keynote only: can&apos;t be shown
      </Badge>
    );
  if (w.share_presentation === false)
    return (
      <Badge tone="neutral">
        <EyeOff aria-hidden className="size-3" /> Kept {k === "oral" ? "their slides" : "their poster"} off the website
      </Badge>
    );
  if (w.shown && live)
    return (
      <a href={href} target="_blank" rel="noreferrer" className="inline-flex">
        <Badge tone="electric">
          <FileText aria-hidden className="size-3" /> {noun} online
        </Badge>
      </a>
    );
  return (
    <Badge tone="neutral">
      <FileText aria-hidden className="size-3" /> {w.shown ? `${noun} ready, page off` : `${noun} not shown`}
    </Badge>
  );
}
