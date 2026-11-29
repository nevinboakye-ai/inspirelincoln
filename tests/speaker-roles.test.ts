import { describe, expect, it } from "vitest";
import { nameKey, speakerRoles } from "@/lib/speaker-roles";

const ws = (number: number, facilitator: string | null) => ({ number, slug: `w${number}`, title: `W${number}`, facilitator });

describe("speaker roles", () => {
  it("matches names without titles, accents or punctuation", () => {
    expect(nameKey("Dr André Tulloch")).toBe(nameKey("andre tulloch"));
    expect(nameKey("Professor David O'Brien")).toBe(nameKey("Prof David OBrien"));
  });

  it("puts each person in every group they belong to", () => {
    const roles = speakerRoles(
      [
        { id: "a", fullName: "Dr Ann Key", sessionType: null },
        { id: "b", fullName: "Dr Both Roles", sessionType: "workshop" },
        { id: "c", fullName: "Prof Lead Only", sessionType: null },
        { id: "d", fullName: "Dr Helper", sessionType: null },
      ],
      [
        { category: "keynote", speakerIds: ["a"] },
        { category: "keynote", speakerIds: ["b"] },
        { category: "workshop", speakerIds: [] },
      ],
      [ws(5, "Dr Both Roles"), ws(3, "Professor Lead Only & Dr Someone Else")],
    );
    expect(roles.get("a")!.roles).toEqual(["keynote"]);
    expect(roles.get("b")!.roles).toEqual(["keynote", "workshop"]);
    expect(roles.get("b")!.workshops.map((w) => w.number)).toEqual([5]);
    expect(roles.get("c")!.roles).toEqual(["workshop"]);
    expect(roles.get("d")!.roles).toEqual(["support"]);
  });
});
