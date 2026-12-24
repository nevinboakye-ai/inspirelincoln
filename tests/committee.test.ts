import { describe, expect, it } from "vitest";
import { distinctRole, metaLine, yearLabel, byTeam, committeeOrder, committeeSlug, contributionList, firstName, teamLabel } from "@/lib/committee";

describe("committee profiles", () => {
  it("makes a profile address from the name", () => {
    expect(committeeSlug({ name: "Nadhisha Kesavan" })).toBe("nadhisha-kesavan");
    expect(committeeSlug({ name: "  Zoë O'Brien-Smith " })).toBe("zoe-o-brien-smith");
  });

  it("lists contributions one per line, without typed bullets", () => {
    expect(contributionList("- Ran the abstract review\n\n• Booked the venue\n3. Chaired the day\r\nWrote the programme")).toEqual([
      "Ran the abstract review",
      "Booked the venue",
      "Chaired the day",
      "Wrote the programme",
    ]);
    expect(contributionList(null)).toEqual([]);
  });

  it("puts the executive committee before the supporting committee", () => {
    const order = committeeOrder([
      { id: "a", group: "supporting" as const, team: "logistics_team" },
      { id: "b", group: "executive" as const, team: null },
      { id: "c", group: "supporting" as const, team: null },
      { id: "d", group: "executive" as const, team: null },
      { id: "e", group: "supporting" as const, team: "academic_team" },
    ]);
    expect(order.map((m) => m.id)).toEqual(["b", "d", "e", "a", "c"]);
  });

  it("groups the supporting committee by team, leaving out empty teams", () => {
    const teams = byTeam([
      { id: "a", team: "finance_team" },
      { id: "b", team: null },
      { id: "c", team: "academic_team" },
      { id: "d", team: "finance_team" },
    ]);
    expect(teams.map((t) => [t.label, t.members.map((m) => m.id)])).toEqual([
      ["Academic Team", ["c"]],
      ["Finance Team", ["a", "d"]],
      ["Supporting committee", ["b"]],
    ]);
    expect(teamLabel("publicity_team")).toBe("Publicity Team");
    expect(teamLabel(null)).toBe("Supporting committee");
  });

  it("takes the first name, skipping a title", () => {
    expect(firstName("Dr Faiza Tasnim")).toBe("Faiza");
  });

  it("tidies years and drops a position that only repeats the team", () => {
    expect(yearLabel("3")).toBe("Year 3");
    expect(yearLabel("year 2")).toBe("Year 2");
    expect(yearLabel("Y4")).toBe("Year 4");
    expect(yearLabel("Intercalating")).toBe("Intercalating");
    expect(yearLabel(" ")).toBeNull();
    expect(distinctRole({ role: "Academic team", team: "academic_team" })).toBeNull();
    expect(distinctRole({ role: "Supporting committee", team: null })).toBeNull();
    expect(distinctRole({ role: "Publicity Officer", team: "publicity_team" })).toBe("Publicity Officer");
    expect(metaLine({ institution: "University of Lincoln", yearOfStudy: "3" })).toBe("University of Lincoln · Year 3");
    expect(metaLine({ institution: null, yearOfStudy: null })).toBe("");
  });
});
