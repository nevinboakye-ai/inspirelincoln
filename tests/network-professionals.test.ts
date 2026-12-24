import { describe, expect, it } from "vitest";
import { isProfessional, withProfessionals, withTitle, type NetworkPerson, type SpeakerEntry } from "@/lib/network-professionals";
import type { SpeakerRoles } from "@/lib/speaker-roles";

const person = (o: Partial<NetworkPerson>): NetworkPerson => ({
  id: "x", full_name: "X", institution: null, year_of_study: null, account_type: "delegate", committee_position: null,
  bio: null, linkedin_url: null, email: null, joined: true, ...o,
});
const speaker = (o: Partial<SpeakerEntry>): SpeakerEntry => ({
  id: "s", slug: "s", fullName: "S", credentials: null, position: null, institution: null, bio: null, portraitUrl: null, profileId: null, ...o,
});

describe("withProfessionals", () => {
  const roles = new Map<string, SpeakerRoles>([
    ["s1", { roles: ["keynote"], workshops: [] }],
    ["s2", { roles: ["workshop"], workshops: [] }],
    ["s3", { roles: ["support"], workshops: [] }],
  ]);

  it("adds speakers without an account as cards from the Speakers page", () => {
    const out = withProfessionals([person({ id: "d", full_name: "Dee" })], [speaker({ id: "s1", slug: "ada", fullName: "Dr Ada Lane", position: "Consultant", institution: "ULHT", portraitUrl: "/p.jpg" })], roles);
    const ada = out.find((p) => p.id === "speaker:ada")!;
    expect(ada).toMatchObject({ joined: false, email: null, position: "Consultant", avatar_url: "/p.jpg", pro_label: "Keynote speaker", speaker_slug: "ada" });
    expect(isProfessional(ada)).toBe(true);
    expect(out).toHaveLength(2);
  });

  it("fills in a linked account instead of adding a second card", () => {
    const acc = person({ id: "u1", full_name: "Ben Hart", account_type: "speaker", roles: ["speaker", "judge"] });
    const out = withProfessionals([acc], [speaker({ id: "s2", slug: "ben", fullName: "Mr Ben Hart", bio: "Surgeon", profileId: "u1" })], roles);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ bio: "Surgeon", pro_label: "Workshop lead · Judge", speaker_slug: "ben" });
  });

  it("matches an unlinked account by name, ignoring titles", () => {
    const acc = person({ id: "u2", full_name: "Cara Yu", account_type: "judge", roles: ["judge"], bio: "Mine" });
    const out = withProfessionals([acc], [speaker({ id: "s3", slug: "cara", fullName: "Prof. Cara Yu", bio: "Theirs" })], roles);
    expect(out).toHaveLength(1);
    expect(out[0].bio).toBe("Mine");
  });

  it("labels judges who aren't on the Speakers page, and leaves the committee alone", () => {
    const judge = person({ id: "j", full_name: "Jo", account_type: "judge", roles: ["judge"] });
    const committee = person({ id: "c", full_name: "Cy", account_type: "president", roles: ["president", "speaker"] });
    const out = withProfessionals([judge, committee], [], roles);
    expect(out.find((p) => p.id === "j")!.pro_label).toBe("Judge");
    expect(isProfessional(committee)).toBe(false);
    expect(out.find((p) => p.id === "c")!.pro_label).toBeUndefined();
  });

  it("doesn't list a committee member from the Speakers page twice", () => {
    const vp = person({ id: "v", full_name: "Vic Rae", account_type: "vice_president", roles: ["vice_president"] });
    const out = withProfessionals([vp], [speaker({ id: "s3", slug: "vic", fullName: "Dr Vic Rae" })], roles);
    expect(out).toHaveLength(1);
    expect(isProfessional(out[0])).toBe(false);
  });

  it("gives professionals their titles", () => {
    const judge = person({ id: "w", full_name: "Will English", account_type: "judge", roles: ["judge"] });
    const linked = person({ id: "u", full_name: "Andrew Prayle", account_type: "speaker", roles: ["speaker"] });
    const student = person({ id: "d", full_name: "Will English", account_type: "delegate" });
    const out = withProfessionals([judge, linked, student], [speaker({ id: "s2", slug: "ap", fullName: "Dr Andrew Prayle", profileId: "u" })], roles);
    expect(out.find((p) => p.id === "w")!.full_name).toBe("Dr Will English");
    expect(out.find((p) => p.id === "u")!.full_name).toBe("Dr Andrew Prayle");
    expect(out.find((p) => p.id === "d")!.full_name).toBe("Will English");
    expect(withTitle("Professor Bob Norman")).toBe("Professor Bob Norman");
    expect(withTitle("Justin S. Bice")).toBe("Dr Justin S. Bice");
    expect(withTitle("Sam Nobody")).toBe("Sam Nobody");
  });
});
