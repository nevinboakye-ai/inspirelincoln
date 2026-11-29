import type { Session, Speaker, Workshop } from "@/lib/types";

/** The three groups on the Speakers page. One person can be in more than one. */
export type SpeakerRole = "keynote" | "workshop" | "support";

export const SPEAKER_ROLE_LABEL: Record<SpeakerRole, string> = {
  keynote: "Keynote speakers",
  workshop: "Workshop leads",
  support: "Supporting staff",
};

export const SPEAKER_ROLE_ONE: Record<SpeakerRole, string> = {
  keynote: "Keynote speaker",
  workshop: "Workshop lead",
  support: "Supporting staff",
};

export type SpeakerRoles = {
  roles: SpeakerRole[];
  /** Workshops this person led, by number. */
  workshops: { number: number; slug: string; title: string }[];
};

/** Names compared without titles, punctuation, accents or case, so "Prof. Jane O'Neil" matches "Professor Jane ONeil". */
export function nameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .split(/\s+/)
    .filter((w) => w && !["dr", "prof", "professor", "mr", "mrs", "ms", "miss", "mx", "sir"].includes(w))
    .join(" ");
}

/**
 * What each person did on the day, worked out from the programme rather than
 * stored separately: a keynote speaker is on a keynote session (or marked as
 * one), a workshop lead is named as a workshop's facilitator (or marked as
 * one), and everyone else supported the conference.
 */
export function speakerRoles(
  speakers: Pick<Speaker, "id" | "fullName" | "sessionType">[],
  sessions: Pick<Session, "category" | "speakerIds">[],
  workshops: Pick<Workshop, "number" | "slug" | "title" | "facilitator">[],
): Map<string, SpeakerRoles> {
  const onKeynote = new Set(sessions.filter((s) => s.category === "keynote").flatMap((s) => s.speakerIds));
  const out = new Map<string, SpeakerRoles>();
  for (const sp of speakers) {
    const key = nameKey(sp.fullName);
    const led = workshops
      .filter((w) => w.facilitator && w.facilitator.split(/\s*(?:,|&|\band\b)\s*/i).some((f) => nameKey(f) === key))
      .sort((a, b) => a.number - b.number)
      .map((w) => ({ number: w.number, slug: w.slug, title: w.title }));
    const roles: SpeakerRole[] = [];
    if (onKeynote.has(sp.id) || sp.sessionType === "keynote") roles.push("keynote");
    if (led.length || sp.sessionType === "workshop") roles.push("workshop");
    if (!roles.length) roles.push("support");
    out.set(sp.id, { roles, workshops: led });
  }
  return out;
}
