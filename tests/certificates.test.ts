import { describe, expect, it } from "vitest";
import { checkChar, checkSerial, normaliseSerial } from "@/lib/certificates/serial";
import { certificateFileName, certificateWording, type CertEdition, type CertPart } from "@/lib/certificates/kinds";
import { certificateEmail, certificateEmailLead, certificateEmailGroups, prizesToReceive, certificateGreeting, isProfessional } from "@/lib/email/certificate-email";
import { renderCertificateSvg } from "@/lib/certificates/render";

const ed: CertEdition = { year: 2026, theme: "Digital Health: From Innovation to Evidence", date: "2026-11-21", venueName: "Lincoln Medical School", venueInstitution: "University of Lincoln" };
const plain = (runs: { text: string }[]) => runs.map((r) => r.text).join("");

describe("certificate numbers", () => {
  const body = "ATTK7MQ2XRP";
  const serial = `IL26-ATT-K7MQ-2XRP${checkChar(body)}`;
  it("accepts a good number however it's typed", () => {
    expect(checkSerial(serial)).toEqual({ ok: true, serial });
    expect(checkSerial(serial.toLowerCase().replace(/-/g, " "))).toEqual({ ok: true, serial });
    expect(normaliseSerial(` ${serial.replace(/-/g, "")} `)).toBe(serial);
  });
  it("catches a mistyped character", () => {
    const wrong = serial.slice(0, -2) + (serial.at(-2) === "A" ? "B" : "A") + serial.at(-1);
    expect(checkSerial(wrong)).toEqual({ ok: false, reason: "check" });
  });
  it("rejects things that aren't numbers", () => {
    expect(checkSerial("hello")).toEqual({ ok: false, reason: "format" });
    expect(checkSerial("IL26-XYZ-AAAA-AAAAA")).toEqual({ ok: false, reason: "format" });
  });
  it("knows committee numbers", () => {
    const b = "COMABCDEFGH";
    expect(checkSerial(`IL26-COM-ABCD-EFGH${checkChar(b)}`).ok).toBe(true);
  });
});

const P = (kind: CertPart["kind"], detail: CertPart["detail"] = {}, ref = ""): CertPart => ({ kind, ref, detail });
const one = (parts: CertPart[], positions: string[] = []) => ({ parts, positions });

describe("what certificates say", () => {
  it("a delegate's names the conference, theme and date", () => {
    const w = certificateWording(one([P("attendance")]), ed);
    expect(w.of).toBe("Attendance");
    expect(w.kicker).toBe("Delegate");
    expect(plain(w.body)).toContain("Digital Health: From Innovation to Evidence");
    expect(plain(w.body)).toContain("Saturday 21 November 2026");
  });
  it("prizes name the prize, and the talk isn't named twice", () => {
    const w = certificateWording(one([P("attendance"), P("presentation", { presentation: "oral", title: "A study" }, "oral"), P("award", { presentation: "oral", award: "winner", title: "A study" }, "oral")]), ed);
    expect(w.of).toBe("Achievement");
    expect(w.roles).toEqual(["Prize winner"]);
    expect(plain(w.body)).toMatch(/won the Best Oral Presentation prize/);
    expect(plain(w.body)).not.toMatch(/presented original research/);
    expect(w.title).toBe("A study");
  });
  it("one certificate names every role, without 'delegate' beside a bigger one", () => {
    const w = certificateWording(one([P("attendance"), P("presentation", { presentation: "poster", title: "Wearables" }, "poster"), P("committee", { team: "executive_committee", position: "Treasurer" })], ["Treasurer", "Finance Lead"]), ed);
    expect(w.of).toBe("Recognition");
    expect(w.kicker).toBe("Treasurer · Finance Lead · Poster presenter");
    expect(w.kicker).not.toMatch(/Delegate/);
    expect(plain(w.body)).toContain("served as Treasurer and Finance Lead on the organising committee and presented original research as a poster presenter");
    expect(w.title).toBe("Wearables");
  });
  it("committee members without a set position are thanked for their team", () => {
    const pos = certificateWording(one([P("committee", { team: "executive_committee", position: "Treasurer" })]), ed);
    expect(pos.kicker).toBe("Treasurer");
    const team = certificateWording(one([P("committee", { team: "logistics_team" })]), ed);
    expect(team.kicker).toBe("Supporting Committee");
    expect(plain(team.body)).toContain("served on the Supporting Committee as a member of the Logistics Team");
    const officer = certificateWording(one([P("committee", { team: "logistics_team", position: "Logistics Officer" })], ["Logistics Officer"]), ed);
    expect(plain(officer.body)).toContain("served as Logistics Officer on the Supporting Committee");
    expect(officer.kicker).toBe("Logistics Officer · Supporting Committee");
    const lead = certificateWording(one([P("committee", { team: "academic_team" })], ["Events Coordinator"]), ed);
    expect(plain(lead.body)).toContain("served as Events Coordinator in the Academic Team of the Supporting Committee");
    const exec = certificateWording(one([P("committee", { team: "vice_president" })], ["Vice President", "Academic Lead"]), ed);
    expect(plain(exec.body)).toContain("served as Vice President and Academic Lead on the organising committee");
    const support = certificateWording(one([P("committee", { team: "supporting_committee" })]), ed);
    expect(support.kicker).toBe("Supporting Committee");
    expect(plain(support.body)).toContain("served on the Supporting Committee at the");
  });
  it("keynotes print what they presented; placeholder titles are left out", () => {
    const w = certificateWording(one([P("speaker", { keynote: true, title: "From algorithm to bedside" })]), ed);
    expect(w.title).toBe("From algorithm to bedside");
    expect(plain(w.body)).toContain("delivered an invited keynote address");
    expect(certificateWording(one([P("speaker", { keynote: true, title: "TBC" })]), ed).title).toBeNull();
  });
  it("workshop leads are named with their workshop, and judges with the rest", () => {
    const w = certificateWording(one([P("judge"), P("workshop", { title: "Suturing" }, "w1")]), ed);
    expect(w.kicker).toBe("Workshop lead · Judge");
    expect(plain(w.body)).toContain("designed and led the workshop Suturing and served as a judge");
    expect(w.of).toBe("Appreciation");
  });
  it("file names are safe", () => {
    expect(certificateFileName({ name: "Zoë O'Brien" }, 2026)).toBe("INSPIRE-2026-Certificate-Zoe-O-Brien.pdf");
  });
});

describe("the certificate drawing", () => {
  it("draws every kind, with the number and name, and escapes what people type", () => {
    const svg = renderCertificateSvg({ ...one([P("presentation", { presentation: "poster", title: "Risk <script> & reward" }, "poster")]), name: "Amara Okafor", serial: "IL26-PRE-AB3D-EF4GH" }, ed);
    expect(svg).toContain("IL26-PRE-AB3D-EF4GH");
    expect(svg).toContain("Amara Okafor");
    expect(svg).not.toContain("<script>");
    for (const kind of ["attendance", "award", "judge", "speaker", "workshop", "committee"] as const)
      expect(renderCertificateSvg({ ...one([P(kind)]), name: "A B", serial: null }, ed)).toContain("SPECIMEN");
  });
  it("draws the foil layer and the back", () => {
    expect(renderCertificateSvg({ ...one([P("attendance")]), name: "A B", serial: null }, ed, { layer: "foil" })).not.toContain("<image");
    expect(renderCertificateSvg({ ...one([P("attendance")]), name: "A B", serial: "IL26-ATT-K7MQ-2XRPH" }, ed, { layer: "back" })).toContain("inspirelincoln.uk/verify");
  });
});

describe("the copy on the check page", () => {
  it("is marked as a verified copy across the sheet, and the printed one isn't", () => {
    const c = { ...one([P("attendance")]), name: "A B", serial: "IL26-ATT-K7MQ-2XRPH" };
    expect(renderCertificateSvg(c, ed, { watermark: "VERIFIED COPY · IL26-ATT-K7MQ-2XRPH" })).toContain("VERIFIED COPY · IL26-ATT-K7MQ-2XRPH");
    expect(renderCertificateSvg(c, ed)).not.toContain("VERIFIED COPY");
  });
});

describe("special recognition", () => {
  const rec = { recognition: "played a major role in making the **INSPIRE Lincoln 2026 National Medical Research Conference** possible, supporting the organising committee throughout the months of planning", recognitionEmail: "INSPIRE Lincoln 2026 simply would not have happened without you.\n\nThank you." };
  it("makes a Certificate of Recognition in the committee's own words", () => {
    const w = certificateWording(one([P("committee", { team: "executive_committee", ...rec })]), ed);
    expect(w.label).toBe("Certificate of Recognition");
    expect(w.kicker).toBe("Special Recognition");
    expect(plain(w.body)).toBe("played a major role in making the INSPIRE Lincoln 2026 National Medical Research Conference possible, supporting the organising committee throughout the months of planning. Hosted at Lincoln Medical School, University of Lincoln, on Saturday 21 November 2026.");
    expect(w.body.find((r) => r.text.startsWith("INSPIRE Lincoln 2026 National"))?.style).toBe("bold");
  });
  it("still names the other parts they played, such as judging", () => {
    const parts = [P("judge", rec), P("attendance")];
    const w = certificateWording(one(parts), ed);
    expect(plain(w.body)).toBe("played a major role in making the INSPIRE Lincoln 2026 National Medical Research Conference possible, supporting the organising committee throughout the months of planning, and served as a judge. Hosted at Lincoln Medical School, University of Lincoln, on Saturday 21 November 2026.");
    expect(w.roles).toEqual(["Special recognition", "Judge"]);
    const e = certificateEmail({ siteUrl: "https://inspirelincoln.uk", ed, firstName: "Professor McLaughlin", cert: { name: "Prof Danny McLaughlin", parts, positions: [], serial: "IL26-JDG-AAAA-AAAAA" } });
    expect(e.html).toContain("simply would not have happened without you.");
    expect(e.html).toContain("And thank you for judging at INSPIRE 2026.");
  });
  it("never has anyone sign their own certificate", () => {
    const danny = { ...one([P("committee", { team: "executive_committee", ...rec })]), name: "Prof Danny McLaughlin", serial: "IL26-COM-AAAA-AAAAA" };
    const d = renderCertificateSvg(danny, ed);
    expect(d).not.toContain("DEPUTY HEAD OF LINCOLN MEDICAL SCHOOL");
    expect(d).toContain("CONFERENCE VICE CHAIR");
    expect(d).toContain("ON BEHALF OF THE INSPIRE COMMITTEE");
    const nevin = renderCertificateSvg({ ...one([P("committee", { team: "vice_president" })], ["Vice President"]), name: "Nevin Essel Boakye", serial: "IL26-COM-AAAA-AAAAB" }, ed);
    expect(nevin).not.toContain("CONFERENCE VICE CHAIR");
    expect(nevin).toContain("DEPUTY HEAD OF LINCOLN MEDICAL SCHOOL");
    expect(nevin).toContain("CONFERENCE CHAIR");
    expect(nevin).not.toContain("ON BEHALF OF");
    const nadhisha = renderCertificateSvg({ ...one([P("committee", { team: "president" })], ["Conference Chair"]), name: "Nadhisha Kesavan", serial: "IL26-COM-AAAA-AAAAC" }, ed);
    // Two names under the signatures, not three.
    expect(nadhisha.match(/font-size="3.3"/g)?.length).toBe(2);
    expect(renderCertificateSvg({ ...one([P("attendance")]), name: "Amara Okafor", serial: "IL26-ATT-AAAA-AAAAD" }, ed).match(/font-size="3.3"/g)?.length).toBe(3);
    expect(nadhisha).toContain("CONFERENCE VICE CHAIR");
    expect(nadhisha).toContain("DEPUTY HEAD OF LINCOLN MEDICAL SCHOOL");
    const other = renderCertificateSvg({ ...one([P("attendance")]), name: "Amara Okafor", serial: "IL26-ATT-AAAA-AAAAD" }, ed);
    for (const r of ["DEPUTY HEAD OF LINCOLN MEDICAL SCHOOL", "CONFERENCE VICE CHAIR"]) expect(other).toContain(r);
  });
  it("names only the people who signed it in the email", () => {
    const e = certificateEmail({ siteUrl: "https://inspirelincoln.uk", ed, firstName: "Nevin", cert: { name: "Nevin Essel Boakye", parts: [P("committee", { team: "vice_president" })], positions: ["Vice President"], serial: "IL26-COM-AAAA-AAAAB" } });
    expect(e.html).toContain("signed by Prof Danny McLaughlin and Nadhisha Kesavan, and carries");
    const f = certificateEmail({ siteUrl: "https://inspirelincoln.uk", ed, firstName: "Amara", cert: { name: "Amara Okafor", parts: [P("attendance")], positions: [], serial: "IL26-ATT-AAAA-AAAAD" } });
    expect(f.html).toContain("signed by Prof Danny McLaughlin, Nadhisha Kesavan and Nevin Essel Boakye");
  });
  it("opens the email with their paragraph instead of the usual thanks", () => {
    const e = certificateEmail({ siteUrl: "https://inspirelincoln.uk", ed, firstName: "Professor McLaughlin", cert: { name: "Prof Danny McLaughlin", parts: [P("committee", { team: "executive_committee", ...rec })], positions: [], serial: "IL26-COM-AAAA-AAAAA" } });
    expect(e.html).toContain("Dear Professor McLaughlin");
    expect(e.html).toContain("simply would not have happened without you.");
    expect(e.html).not.toMatch(/months of planning you and the team put in/);
    expect(e.html).not.toMatch(/signed by Prof Danny McLaughlin/);
    expect(e.subject).toMatch(/Certificate of Recognition/);
  });
});

describe("login details in the certificate email", () => {
  const base = { siteUrl: "https://inspirelincoln.uk", ed, firstName: "Dr Prayle", attached: true, cert: { parts: [P("workshop", { title: "Theatre of the Future" })], positions: [], serial: "IL26-WSL-AAAA-AAAAA" } };
  it("reminds someone with an account how to log in, without saying it was made for them", () => {
    const e = certificateEmail({ ...base, login: { kind: "existing", email: "a@b.co" } });
    expect(e.html).not.toMatch(/set up an INSPIRE Lincoln account for you/);
    expect(e.html).toContain("As a reminder, your login details are below");
    expect(e.html).toContain("Forgotten your password?");
    const t = certificateEmail({ ...base, login: { kind: "temporary", email: "a@b.co", password: "x" } });
    expect(t.html).not.toMatch(/set up an INSPIRE Lincoln account for you/);
    expect(t.html).toContain("new temporary one");
  });
  it("tells someone whose account was just made that it's been set up", () => {
    const e = certificateEmail({ ...base, login: { kind: "temporary", email: "a@b.co", password: "x", isNew: true } });
    expect(e.html).toContain("set up an INSPIRE Lincoln account for you");
  });
});

describe("certificate email groups", () => {
  it("counts someone in every group they're in, whichever their email leads with", () => {
    const parts = [P("attendance"), P("presentation", { presentation: "oral", title: "T" }, "oral"), P("award", { presentation: "oral", award: "winner", title: "T" }, "oral"), P("committee", { team: "publicity_team" })];
    expect(certificateEmailLead(parts)).toBe("award");
    expect(certificateEmailGroups(parts)).toEqual(["award", "committee", "presentation_oral", "attendance"]);
  });
});

describe("prize winners in the certificate email", () => {
  const base = { siteUrl: "https://inspirelincoln.uk", ed, firstName: "Amara" };
  const line = /separate email at a later date about receiving your prize/;
  it("tells winners and runners-up they'll hear about their prize, and nobody else", () => {
    const won = [P("attendance"), P("presentation", { presentation: "poster", title: "Triage" }, "poster"), P("award", { presentation: "poster", award: "winner", title: "Triage" }, "poster")];
    expect(certificateEmail({ ...base, cert: { parts: won, positions: [], serial: null } }).html).toMatch(line);
    const second = [P("award", { presentation: "oral", award: "runner_up", title: "Sepsis" }, "oral")];
    expect(certificateEmail({ ...base, cert: { parts: second, positions: [], serial: null } }).html).toMatch(line);
    expect(prizesToReceive(second)).toEqual([{ ref: "oral", award: "runner_up", prize: "Best Oral Presentation", place: "Runner-up", title: "Sepsis" }]);
    const hc = [P("award", { presentation: "oral", award: "highly_commended", title: "Sepsis" }, "oral")];
    expect(certificateEmail({ ...base, cert: { parts: hc, positions: [], serial: null } }).html).not.toMatch(line);
    for (const parts of [[P("attendance")], [P("presentation", { presentation: "oral", title: "X" }, "oral")], [P("judge")]])
      expect(certificateEmail({ ...base, cert: { parts, positions: [], serial: null } }).html).not.toMatch(/receiving your prize/);
  });
});

describe("the post-conference booklet in the certificate email", () => {
  const base = { siteUrl: "https://inspirelincoln.uk", ed, cert: { parts: [P("attendance")], positions: [], serial: "IL26-ATT-AAAA-AAAAA" } };
  const booklet = "https://inspirelincoln.uk/release";
  it("leaves the booklet out until its page is switched on", () => {
    const e = certificateEmail({ ...base, firstName: "Amara" });
    expect(e.html).not.toMatch(/booklet/i);
    expect(e.subject).toBe("Your INSPIRE 2026 certificate is ready to download");
  });
  it("announces both as ready and points to each", () => {
    const e = certificateEmail({ ...base, firstName: "Amara", booklet });
    expect(e.subject).toBe("Your INSPIRE 2026 certificate and post-conference booklet are ready");
    expect(e.html).toContain(`href="${booklet}"`);
    expect(e.html).toContain("Read the booklet");
    expect(e.html).toContain("no need to sign in");
    expect(e.html).toContain("https://inspirelincoln.uk/portal/certificates");
    expect(e.text).toContain("Post-conference booklet: out now");
    const judge = certificateEmail({ ...base, firstName: "Jo", cert: { parts: [P("judge")], positions: [], serial: null }, booklet });
    expect(judge.subject).toBe("Thank you for judging at INSPIRE 2026: your certificate and the booklet are ready");
  });
  it("doesn't ask people to sign in for the booklet once it's open to all", () => {
    const pro = { ...base, firstName: "Dr Prayle", attached: true, cert: { parts: [P("workshop", { title: "Suturing" })], positions: [], serial: "IL26-WSL-AAAA-AAAAA" }, login: { kind: "existing" as const, email: "a@b.co" } };
    expect(certificateEmail(pro).html).toContain("account for the post-conference booklet, photos");
    expect(certificateEmail({ ...pro, booklet }).html).toContain("account for photos from the day");
  });
});

describe("drawing for the browser", () => {
  it("draws every letter as a shape, so nothing waits on a font", () => {
    const c = { ...one([P("attendance")]), name: "Dr Andrew Prayle", serial: "IL26-ATT-K7MQ-2XRPH" };
    for (const layer of ["colour", "foil", "back"] as const) {
      const svg = renderCertificateSvg(c, ed, { layer, fonts: "outline", watermark: "VERIFIED COPY" });
      expect(svg).not.toContain("<text");
      expect(svg).not.toContain("@font-face");
      expect(svg).toMatch(/<use href="#g\d+-\d+"/);
      // Every glyph placed is defined.
      const used = new Set([...svg.matchAll(/href="#(g\d+-\d+)"/g)].map((m) => m[1]));
      for (const id of used) expect(svg).toContain(`<path id="${id}"`);
    }
  });
});

describe("the certificate-ready email", () => {
  const base = { siteUrl: "https://inspirelincoln.uk", ed };
  const cert = (parts: CertPart[], serial: string | null = null, positions: string[] = []) => ({ parts, positions, serial });
  it("leads with a prize and congratulates, without thanking twice for the same talk", () => {
    const parts = [P("attendance"), P("presentation", { presentation: "oral", title: "Triage" }, "oral"), P("award", { presentation: "oral", award: "winner", title: "Triage" }, "oral")];
    expect(certificateEmailLead(parts)).toBe("award");
    const e = certificateEmail({ ...base, firstName: "Amara", cert: cert(parts, "IL26-AWD-AAAA-AAAAA") });
    expect(e.subject).toMatch(/Congratulations/);
    expect(e.html).toContain("Dear Amara");
    expect(e.html).toContain("winning the <strong>Best Oral Presentation</strong> prize");
    expect(e.html).not.toMatch(/presenting your research/);
    expect(e.text).toContain("IL26-AWD-AAAA-AAAAA");
    expect(e.html).toContain("https://inspirelincoln.uk/portal/certificates");
    expect(e.html).toContain("happy holiday season");
    expect(e.html).toContain("https://inspirelincoln.uk/portal/after?form=1");
    expect(e.html).toContain("https://inspirelincoln.uk/portal/research/post");
    expect(e.html).not.toMatch(/next project/);
  });
  it("thanks each role for what they did", () => {
    const judge = certificateEmail({ ...base, firstName: "Jo", cert: cert([P("judge")]) });
    expect(judge.subject).toMatch(/judging/);
    const lead = certificateEmail({ ...base, firstName: "Wendy", cert: cert([P("workshop", { title: "Suturing" })]) });
    expect(lead.html).toContain("“Suturing”");
    const com = certificateEmail({ ...base, firstName: "Nevin", cert: cert([P("attendance"), P("committee", { team: "vice_president" })], null, ["Vice President", "Academic Lead"]) });
    expect(com.subject).toMatch(/making INSPIRE 2026 happen/);
    expect(com.html).toContain("<strong>Vice President</strong> and <strong>Academic Lead</strong>");
    expect(com.html).toContain("months of planning");
    const team = certificateEmail({ ...base, firstName: "Lee", cert: cert([P("committee", { team: "publicity_team" })]) });
    expect(team.subject).toMatch(/your contribution to INSPIRE 2026/);
    expect(team.html).toContain("Thank you for your contribution in the Publicity Team");
    expect(team.html).not.toContain("months of planning");
    const both = certificateEmail({ ...base, firstName: "Kay", cert: cert([P("judge"), P("speaker", { keynote: true, title: "Evidence" })]) });
    expect(both.html).toMatch(/keynote/);
    expect(both.html).toMatch(/And thank you for judging/);
    expect(both.html).toMatch(/names every part you played/);
  });
  it("attaches professionals' certificates, with login details", () => {
    const parts = [P("workshop", { title: "Suturing" })];
    expect(isProfessional(parts)).toBe(true);
    expect(isProfessional([P("attendance"), P("committee", { team: "publicity_team" })])).toBe(false);
    const fresh = certificateEmail({ ...base, firstName: "Wendy", cert: cert(parts, "IL26-WSL-AAAA-AAAAA"), attached: true, login: { kind: "temporary", email: "w@example.test", password: "k7Qm-xP4r-T9wd", isNew: true } });
    expect(fresh.html).toContain("attached to this email as a PDF");
    expect(fresh.html).toContain("set up an INSPIRE Lincoln account for you");
    expect(fresh.html).toContain("k7Qm-xP4r-T9wd");
    expect(fresh.html).toContain("https://inspirelincoln.uk/login");
    expect(fresh.html).toContain("https://inspirelincoln.uk/portal/after?form=1");
    expect(fresh.html).not.toContain("/portal/research/post");
    expect(fresh.html).toMatch(/Keep this email private/);
    const own = certificateEmail({ ...base, firstName: "Wendy", cert: cert(parts, "IL26-WSL-AAAA-AAAAA"), attached: true, login: { kind: "existing", email: "w@example.test" } });
    expect(own.html).toContain("log in to your INSPIRE Lincoln account");
    expect(own.html).toContain("the one you chose");
  });
  it("sends someone with no way to sign in nowhere that needs it", () => {
    const e = certificateEmail({ ...base, firstName: "Olu", cert: cert([P("workshop", { title: "Suturing" })], "IL26-WSL-AAAA-AAAAA"), attached: true });
    expect(e.html).toContain("attached to this email as a PDF");
    expect(e.html).toContain("https://inspirelincoln.uk/verify/IL26-WSL-AAAA-AAAAA");
    for (const page of ["/portal/after", "/portal/certificates", "/portal/gallery", "/portal/research"]) expect(e.html).not.toContain(page);
    expect(e.html).not.toContain("My Hub");
  });
  it("greets people by their title where they have one", () => {
    expect(certificateGreeting(null, "Dr Andrew Prayle")).toBe("Dr Prayle");
    expect(certificateGreeting("David O'Brien", "Professor David O'Brien")).toBe("Professor O'Brien");
    expect(certificateGreeting(null, "Prof Danny McLaughlin")).toBe("Professor McLaughlin");
    expect(certificateGreeting(null, "Dr Justin S. Bice")).toBe("Dr Bice");
    expect(certificateGreeting("Amara Okafor", "Amara Okafor")).toBe("Amara");
    const e = certificateEmail({ ...base, firstName: "Dr Prayle", cert: cert([P("workshop", { title: "Suturing" })]) });
    expect(e.html).toContain("Dear Dr Prayle");
    expect(e.html).toContain("Thank you, Dr Prayle");
    expect(e.html).toContain("welcome you back for INSPIRE 2027");
  });
  it("escapes names and notes", () => {
    const e = certificateEmail({ ...base, firstName: "<b>x</b>", note: "<img src=x>", cert: cert([P("attendance")]) });
    expect(e.html).not.toContain("<b>x</b>");
    expect(e.html).not.toContain("<img src=x>");
  });
});

describe("nothing is said twice", () => {
  const TEAMS = ["president", "vice_president", "executive_committee", "academic_team", "publicity_team", "finance_team", "logistics_team", "supporting_committee", undefined];
  const POSITIONS = [[], ["Publicity Team"], ["Publicity Team Member"], ["Member of the Publicity Team"], ["publicity team"], ["Publicity Lead"], ["Head of Publicity"], ["Supporting Committee Member"], ["Supporting Committee"], ["Academic Team"], ["Academic Lead"], ["Finance Team"], ["Finance Officer"], ["Logistics Team"], ["Logistics Coordinator"], ["Executive Committee"], ["Organising Committee Member"], ["Vice President", "Academic Lead"], ["Publicity Lead", "Publicity Lead"], ["Treasurer"], ["Events Coordinator"]];
  const OTHERS: CertPart[][] = [[], [P("attendance")], [P("presentation", { presentation: "poster", title: "Wearables in care" }, "p")], [P("judge")], [P("workshop", { title: "Suturing" }, "w")]];
  // Any run of three or more words that appears twice, or a team or committee named twice.
  const repeats = (text: string) => {
    const w = text.toLowerCase().replace(/<[^>]+>/g, " ").split(/[^a-z0-9]+/).filter(Boolean);
    const seen = new Set<string>();
    const out: string[] = [];
    for (let i = 0; i + 3 <= w.length; i++) {
      const g = w.slice(i, i + 3).join(" ");
      if (seen.has(g)) out.push(g);
      seen.add(g);
    }
    for (const t of ["academic", "publicity", "finance", "logistics"]) if ((text.toLowerCase().match(new RegExp(`\\b${t}\\b`, "g")) ?? []).length > 1) out.push(t);
    return out;
  };
  for (const team of TEAMS)
    for (const positions of POSITIONS)
      it(`${team ?? "no team"} with ${JSON.stringify(positions)}`, () => {
        for (const extra of OTHERS) {
          const parts = [P("committee", { team, position: positions[0] }), ...extra];
          const w = certificateWording(one(parts, positions), ed);
          expect(repeats(plain(w.body)), plain(w.body)).toEqual([]);
          expect(repeats(w.kicker), w.kicker).toEqual([]);
          const e = certificateEmail({ siteUrl: "https://inspirelincoln.uk", ed, firstName: "Sam", cert: { name: "Sam Lee", parts, positions, serial: "IL26-COM-AAAA-AAAAA" } });
          const para = e.html.match(/for (?:your contribution|everything you did)[^.]*\./)?.[0] ?? "";
          expect(para, e.html.slice(0, 400)).not.toBe("");
          expect(repeats(para), para).toEqual([]);
        }
      });
});
