/**
 * Draws one sample of every kind of certificate, as PDF and SVG, to check
 * the design without the database:
 *   npx tsx --conditions=react-server scripts/certificate-samples.mts /tmp/certificates
 */
import fs from "node:fs";
import path from "node:path";
import { renderCertificatePdf } from "../src/lib/certificates/pdf";
import { renderCertificateSvg } from "../src/lib/certificates/render";
import type { CertEdition, CertPart, CertificateData } from "../src/lib/certificates/kinds";

const out = process.argv[2] ?? "certificate-samples";
fs.mkdirSync(out, { recursive: true });

const ed: CertEdition = { year: 2026, theme: "Digital Health: From Innovation to Evidence", date: "2026-11-21", venueName: "Lincoln Medical School", venueInstitution: "University of Lincoln" };

type Sample = Pick<CertificateData, "parts" | "positions" | "name" | "serial" | "issuedAt"> & { file: string };
const att: CertPart = { kind: "attendance", ref: "", detail: {} };
const oral = (title: string): CertPart => ({ kind: "presentation", ref: "oral", detail: { presentation: "oral", title } });
const poster = (title: string): CertPart => ({ kind: "presentation", ref: "poster", detail: { presentation: "poster", title } });
const committee = (team: string, position: string | null = null): CertPart => ({ kind: "committee", ref: "", detail: { team, position } });

const samples: Sample[] = [
  { file: "1-delegate", parts: [att], positions: [], name: "Amara Okafor", serial: "IL26-ATT-K7MQ-2XRPH", issuedAt: null },
  { file: "2-oral", parts: [att, oral("Machine learning triage of diabetic retinopathy screening images in a rural UK cohort")], positions: [], name: "Amara Okafor", serial: "IL26-PRE-PWB8-M2ZPS", issuedAt: null },
  { file: "3-poster-long", parts: [att, poster("A mixed-methods evaluation of patient-facing symptom checkers in urgent care: accuracy, safety and acceptability across three NHS trusts in the East Midlands")], positions: [], name: "Bartholomew Alexander Fitzgerald-Montgomery", serial: "IL26-PRE-AB3D-EF4GH", issuedAt: null },
  { file: "4-prize-winner", parts: [att, oral("Machine learning triage of diabetic retinopathy screening images"), { kind: "award", ref: "oral", detail: { presentation: "oral", award: "winner", title: "Machine learning triage of diabetic retinopathy screening images" } }], positions: [], name: "Amara Okafor", serial: "IL26-AWD-QW2E-RT3YU", issuedAt: null },
  { file: "5-judge", parts: [{ kind: "judge", ref: "", detail: {} }], positions: [], name: "Dr Amara Okafor", serial: "IL26-JDG-6WL5-CSUKA", issuedAt: null },
  { file: "6-keynote", parts: [{ kind: "speaker", ref: "", detail: { keynote: true, title: "From algorithm to bedside: what counts as evidence in digital health" } }], positions: [], name: "Prof Amara Okafor", serial: "IL26-SPK-DLXW-22KM5", issuedAt: null },
  { file: "7-workshop-lead", parts: [{ kind: "workshop", ref: "5", detail: { title: "Theatre of the Future: Digital Surgery and Simulation", number: 5 } }], positions: [], name: "Dr Amara Okafor", serial: "IL26-WSL-B6NW-7Z4B3", issuedAt: null },
  { file: "8-vice-president-academic-lead", parts: [att, committee("vice_president", "Vice President")], positions: ["Vice President", "Academic Lead"], name: "Nevin Boakye", serial: "IL26-COM-7KQX-M3RT9", issuedAt: null },
  { file: "9-treasurer-and-poster", parts: [att, committee("executive_committee", "Treasurer"), poster("Wearables in the cardiology clinic: a feasibility study")], positions: ["Treasurer", "Finance Lead"], name: "Amara Okafor", serial: "IL26-COM-ABCD-EFGHJ", issuedAt: null },
  { file: "10-committee-team", parts: [att, committee("logistics_team")], positions: [], name: "Amara Okafor", serial: "IL26-COM-ZXCV-BNM23", issuedAt: null },
  { file: "11-judge-and-workshop", parts: [{ kind: "judge", ref: "", detail: {} }, { kind: "workshop", ref: "2", detail: { title: "Writing for publication" } }], positions: [], name: "Dr Amara Okafor", serial: "IL26-WSL-QQQQ-RRRR2", issuedAt: null },
];

for (const s of samples) {
  fs.writeFileSync(path.join(out, `${s.file}.svg`), renderCertificateSvg(s, ed, { fonts: "embed" }));
  fs.writeFileSync(path.join(out, `${s.file}-foil.svg`), renderCertificateSvg(s, ed, { layer: "foil", fonts: "embed" }));
  fs.writeFileSync(path.join(out, `${s.file}.pdf`), await renderCertificatePdf(s, ed));
  console.log(s.file);
}
fs.writeFileSync(path.join(out, "back.svg"), renderCertificateSvg(samples[0], ed, { layer: "back", fonts: "embed" }));
