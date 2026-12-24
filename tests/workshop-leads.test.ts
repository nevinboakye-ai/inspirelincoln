import { describe, expect, it } from "vitest";
import { nameKey, splitFacilitators, withLeads } from "@/lib/workshops/leads";
import type { Speaker, Workshop } from "@/lib/types";

const speaker = (fullName: string, slug: string, portraitUrl: string | null = `/p/${slug}.jpg`) => ({ id: slug, slug, fullName, portraitUrl }) as Speaker;
const workshop = (facilitator: string | null) => ({ id: "w", slug: "w", number: 1, facilitator }) as Workshop;

describe("workshop leads", () => {
  it("compares names without titles, accents or apostrophes", () => {
    expect(nameKey("Professor David O’Brien")).toBe(nameKey("Prof David O'Brien"));
    expect(nameKey("Dr André Tulloch")).toBe("andre tulloch");
  });

  it("splits a facilitator line with several names", () => {
    expect(splitFacilitators("Dr A One, Dr B Two and Prof C Three")).toEqual(["Dr A One", "Dr B Two", "Prof C Three"]);
    expect(splitFacilitators(null)).toEqual([]);
  });

  it("matches each lead to a speaker's portrait", () => {
    const [w] = withLeads([workshop("Professor David O'Brien & Dr Someone Else")], [speaker("Professor David O’Brien", "david-obrien")]);
    expect(w.leads).toEqual([
      { name: "Professor David O'Brien", portraitUrl: "/p/david-obrien.jpg", speakerSlug: "david-obrien" },
      { name: "Dr Someone Else", portraitUrl: null, speakerSlug: null },
    ]);
  });
});
