import { describe, expect, it } from "vitest";
import { committeeOrder, committeeSlug, contributionList, firstName } from "@/lib/committee";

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
      { id: "a", group: "supporting" as const },
      { id: "b", group: "executive" as const },
      { id: "c", group: "supporting" as const },
      { id: "d", group: "executive" as const },
    ]);
    expect(order.map((m) => m.id)).toEqual(["b", "d", "a", "c"]);
  });

  it("takes the first name, skipping a title", () => {
    expect(firstName("Dr Faiza Tasnim")).toBe("Faiza");
  });
});
