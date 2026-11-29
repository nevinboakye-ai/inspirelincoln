/**
 * Prizes for student presenters, and the presenters who didn't present.
 * The committee sets both on Committee dashboard > Presenters page; the
 * database decides who the public sees (supabase/migrations/
 * 20261227000000_presenter_no_shows_and_winners.sql).
 */

export type Award = "winner" | "runner_up" | "highly_commended";
export const AWARDS: Award[] = ["winner", "runner_up", "highly_commended"];

export const isAward = (v: unknown): v is Award => v === "winner" || v === "runner_up" || v === "highly_commended";

export const AWARD_LABEL: Record<Award, { label: string; place: string; rank: number }> = {
  winner: { label: "Winner", place: "1st", rank: 1 },
  runner_up: { label: "Runner-up", place: "2nd", rank: 2 },
  highly_commended: { label: "Highly commended", place: "HC", rank: 3 },
};

/** The prize itself, for example "Best oral presentation". */
export const PRIZE_NAME = { oral: "Best oral presentation", poster: "Best poster" } as const;

export const CITATION_MAX = 200;

/** Prize winners first (winner, runner-up, highly commended), keeping the original order otherwise. */
export function awardsFirst<T extends { award: Award | null }>(list: readonly T[]): T[] {
  const rank = (a: Award | null) => (a ? AWARD_LABEL[a].rank : 9);
  return list
    .map((x, i) => [x, i] as const)
    .sort((a, b) => rank(a[0].award) - rank(b[0].award) || a[1] - b[1])
    .map(([x]) => x);
}
