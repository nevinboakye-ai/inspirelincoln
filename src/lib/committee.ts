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

/** The executive committee first, then the supporting committee, each in their admin order. */
export function committeeOrder<T extends Pick<CommitteeMember, "group">>(members: T[]) {
  return [...members.filter((m) => m.group === "executive"), ...members.filter((m) => m.group !== "executive")];
}
