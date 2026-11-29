import { describe, expect, it } from "vitest";
import { AWARD_LABEL, awardsFirst, isAward } from "@/lib/awards";

describe("awards", () => {
  it("recognises only the three prizes", () => {
    expect(isAward("winner")).toBe(true);
    expect(isAward("runner_up")).toBe(true);
    expect(isAward("highly_commended")).toBe(true);
    expect(isAward("")).toBe(false);
    expect(isAward(null)).toBe(false);
    expect(isAward("gold")).toBe(false);
  });

  it("puts winners first, then runners-up and highly commended, keeping everyone else in order", () => {
    const list = [
      { n: "a", award: null },
      { n: "b", award: "highly_commended" },
      { n: "c", award: null },
      { n: "d", award: "winner" },
      { n: "e", award: "runner_up" },
      { n: "f", award: null },
    ] as const;
    expect(awardsFirst(list).map((x) => x.n)).toEqual(["d", "e", "b", "a", "c", "f"]);
  });

  it("keeps the running order between people with the same prize", () => {
    const list = [
      { n: "a", award: "winner" },
      { n: "b", award: "winner" },
    ] as const;
    expect(awardsFirst(list).map((x) => x.n)).toEqual(["a", "b"]);
  });

  it("labels the places", () => {
    expect(AWARD_LABEL.winner.label).toBe("Winner");
    expect(AWARD_LABEL.runner_up.place).toBe("2nd");
  });
});
