import { describe, expect, it } from "vitest";
import { checkChar, checkSerial, normaliseSerial } from "@/lib/certificates/serial";
import { certificateFileName, certificateWording, type CertEdition } from "@/lib/certificates/kinds";
import { certificateEmail, certificateEmailLead } from "@/lib/email/certificate-email";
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

describe("what certificates say", () => {
  it("attendance names the conference, theme and date", () => {
    const w = certificateWording({ kind: "attendance", detail: {} }, ed);
    expect(w.of).toBe("Attendance");
    expect(plain(w.body)).toContain("Digital Health: From Innovation to Evidence");
    expect(plain(w.body)).toContain("Saturday 21 November 2026");
  });
  it("prizes name the place and prize", () => {
    const w = certificateWording({ kind: "award", detail: { presentation: "oral", award: "winner", title: "A study" } }, ed);
    expect(w.of).toBe("Achievement");
    expect(plain(w.body)).toMatch(/Best Oral Presentation/);
    expect(w.title).toBe("A study");
  });
  it("committee members are thanked with their position, or their team", () => {
    const pos = certificateWording({ kind: "committee", detail: { team: "executive_committee", position: "Treasurer" } }, ed);
    expect(pos.kicker).toBe("Treasurer");
    expect(plain(pos.body)).toContain("served as Treasurer on the organising committee");
    const team = certificateWording({ kind: "committee", detail: { team: "logistics_team" } }, ed);
    expect(team.kicker).toBe("Logistics Team");
    expect(plain(team.body)).toContain("as a member of the Logistics Team");
  });
  it("file names are safe", () => {
    expect(certificateFileName({ kind: "attendance", name: "Zoë O'Brien", serial: null, detail: {} }, 2026)).toBe("INSPIRE-2026-Certificate-Attendance-Zoe-O-Brien.pdf");
  });
});

describe("the certificate drawing", () => {
  it("draws every kind, with the number and name, and escapes what people type", () => {
    const svg = renderCertificateSvg({ kind: "presentation", detail: { presentation: "poster", title: "Risk <script> & reward" }, name: "Amara Okafor", serial: "IL26-PRE-AB3D-EF4GH" }, ed);
    expect(svg).toContain("IL26-PRE-AB3D-EF4GH");
    expect(svg).toContain("Amara Okafor");
    expect(svg).not.toContain("<script>");
    for (const kind of ["attendance", "award", "judge", "speaker", "workshop", "committee"] as const)
      expect(renderCertificateSvg({ kind, detail: {}, name: "A B", serial: null }, ed)).toContain("SPECIMEN");
  });
  it("draws the foil layer and the back", () => {
    expect(renderCertificateSvg({ kind: "attendance", detail: {}, name: "A B", serial: null }, ed, { layer: "foil" })).not.toContain("<image");
    expect(renderCertificateSvg({ kind: "attendance", detail: {}, name: "A B", serial: "IL26-ATT-K7MQ-2XRPH" }, ed, { layer: "back" })).toContain("inspirelincoln.uk/verify");
  });
});

describe("the certificate-ready email", () => {
  const base = { siteUrl: "https://inspirelincoln.uk", ed };
  it("leads with a prize and congratulates, without thanking twice for the same talk", () => {
    const certs = [
      { kind: "attendance" as const, detail: {}, serial: "IL26-ATT-AAAA-AAAAA" },
      { kind: "presentation" as const, detail: { presentation: "oral" as const, title: "Triage" }, serial: "IL26-PRE-AAAA-AAAAA" },
      { kind: "award" as const, detail: { presentation: "oral" as const, award: "winner", title: "Triage" }, serial: "IL26-AWD-AAAA-AAAAA" },
    ];
    expect(certificateEmailLead(certs)).toBe("award");
    const e = certificateEmail({ ...base, firstName: "Amara", certs });
    expect(e.subject).toMatch(/Congratulations/);
    expect(e.html).toContain("Dear Amara");
    expect(e.html).toContain("winning the <strong>Best Oral Presentation</strong> prize");
    expect(e.html).not.toMatch(/presenting your research/);
    expect(e.text).toContain("IL26-AWD-AAAA-AAAAA");
    expect(e.html).toContain("https://inspirelincoln.uk/portal/certificates");
  });
  it("thanks each role for what they did", () => {
    const judge = certificateEmail({ ...base, firstName: "Jo", certs: [{ kind: "judge", detail: {}, serial: null }] });
    expect(judge.subject).toMatch(/judging/);
    const lead = certificateEmail({ ...base, firstName: "Wendy", certs: [{ kind: "workshop", detail: { title: "Suturing" }, serial: null }] });
    expect(lead.html).toContain("“Suturing”");
    const com = certificateEmail({ ...base, firstName: "Sam", certs: [{ kind: "committee", detail: { position: "Treasurer" }, serial: null }] });
    expect(com.subject).toMatch(/making INSPIRE 2026 happen/);
    expect(com.html).toContain("<strong>Treasurer</strong>");
    const both = certificateEmail({ ...base, firstName: "Kay", certs: [{ kind: "judge", detail: {}, serial: null }, { kind: "speaker", detail: { keynote: true, title: "Evidence" }, serial: null }] });
    expect(both.html).toMatch(/keynote/);
    expect(both.html).toMatch(/And thank you for judging/);
  });
  it("escapes names and notes", () => {
    const e = certificateEmail({ ...base, firstName: "<b>x</b>", note: "<img src=x>", certs: [{ kind: "attendance", detail: {}, serial: null }] });
    expect(e.html).not.toContain("<b>x</b>");
    expect(e.html).not.toContain("<img src=x>");
  });
});
