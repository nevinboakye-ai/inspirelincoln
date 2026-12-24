import type { Speaker, Workshop, WorkshopLead } from "@/lib/types";

const TITLES = /^(dr|doctor|prof|professor|mr|mrs|ms|miss|mx|sir|dame)\.?\s+/i;

/** A name reduced to compare: no titles, accents, punctuation or case. "Professor David O’Brien" → "david obrien". */
export function nameKey(name: string): string {
  let n = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  while (TITLES.test(n)) n = n.replace(TITLES, "");
  return n.toLowerCase().replace(/[^a-z\s-]/g, "").replace(/[\s-]+/g, " ").trim();
}

/** The names on a workshop's facilitator line, which may hold several ("A, B and C"). */
export function splitFacilitators(line: string | null): string[] {
  if (!line) return [];
  return line
    .split(/\s*(?:,|&|;|\band\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Each workshop's leads, with the portrait and page of the speaker who matches each name, where there is one. */
export function withLeads(workshops: Workshop[], speakers: Speaker[]): Workshop[] {
  const byKey = new Map(speakers.map((s) => [nameKey(s.fullName), s]));
  return workshops.map((w) => ({
    ...w,
    leads: splitFacilitators(w.facilitator).map((name): WorkshopLead => {
      const s = byKey.get(nameKey(name));
      return { name, portraitUrl: s?.portraitUrl ?? null, speakerSlug: s?.slug ?? null };
    }),
  }));
}
