import type { CommitteeMember } from "@/lib/types";

/** The address of a committee member's profile: their name, in lower case with hyphens. */
export function committeeSlug(m: Pick<CommitteeMember, "name">) {
  return m.name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const committeeHref = (m: Pick<CommitteeMember, "name">) => `/about/committee/${committeeSlug(m)}`;

/** First name, for "About Nadhisha" and similar. */
export const firstName = (name: string) => name.replace(/^(Dr|Prof|Professor|Mr|Mrs|Ms|Miss)\.?\s+/i, "").split(/\s+/)[0];

/** Contributions as a list: one per line, with any bullet or number the writer typed taken off. */
export function contributionList(text: string | null) {
  return (text ?? "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-•*–]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
}

/** The executive committee first, then the supporting committee team by team, as the About page shows them. */
export function committeeOrder<T extends Pick<CommitteeMember, "group" | "team">>(members: T[]) {
  return [...members.filter((m) => m.group === "executive"), ...byTeam(members.filter((m) => m.group !== "executive")).flatMap((t) => t.members)];
}

/** The supporting committee teams, in the order the About page shows them. */
export const COMMITTEE_TEAMS = [
  { key: "academic_team", label: "Academic Team" },
  { key: "publicity_team", label: "Publicity Team" },
  { key: "finance_team", label: "Finance Team" },
  { key: "logistics_team", label: "Logistics Team" },
  { key: "supporting_committee", label: "Supporting committee" },
] as const;

export const teamLabel = (team: string | null | undefined) => COMMITTEE_TEAMS.find((t) => t.key === team)?.label ?? "Supporting committee";

/** The supporting committee split into its teams, in COMMITTEE_TEAMS order; people added in admin go under "Supporting committee". */
export function byTeam<T extends Pick<CommitteeMember, "team">>(members: T[]) {
  return COMMITTEE_TEAMS.map((t) => ({ ...t, members: members.filter((m) => (m.team ?? "supporting_committee") === t.key) })).filter((t) => t.members.length);
}
