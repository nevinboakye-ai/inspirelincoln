/**
 * Draws one sample of every kind of certificate, as PDF and SVG, to check
 * the design without the database:
 *   npx tsx --conditions=react-server scripts/certificate-samples.mts /tmp/certificates
 */
import fs from "node:fs";
import path from "node:path";
import { renderCertificatePdf } from "../src/lib/certificates/pdf";
import { renderCertificateSvg } from "../src/lib/certificates/render";
import type { CertEdition, CertificateData } from "../src/lib/certificates/kinds";

const out = process.argv[2] ?? "certificate-samples";
fs.mkdirSync(out, { recursive: true });

const ed: CertEdition = { year: 2026, theme: "Digital Health: From Innovation to Evidence", date: "2026-11-21", venueName: "Lincoln Medical School", venueInstitution: "University of Lincoln" };

const samples: (Pick<CertificateData, "kind" | "detail" | "name" | "serial" | "issuedAt"> & { file: string })[] = [
  { file: "1-attendance", kind: "attendance", detail: {}, name: "Amara Okafor", serial: "IL26-ATT-K7MQ-2XRPH", issuedAt: null },
  { file: "2-presentation-oral", kind: "presentation", detail: { presentation: "oral", title: "Machine learning triage of diabetic retinopathy screening images in a rural UK cohort" }, name: "Amara Okafor", serial: "IL26-PRE-PWB8-M2ZPS", issuedAt: null },
  { file: "3-presentation-poster-long", kind: "presentation", detail: { presentation: "poster", title: "A mixed-methods evaluation of patient-facing symptom checkers in urgent care: accuracy, safety and acceptability across three NHS trusts in the East Midlands" }, name: "Bartholomew Alexander Fitzgerald-Montgomery", serial: "IL26-PRE-AB3D-EF4GH", issuedAt: null },
  { file: "4-award", kind: "award", detail: { presentation: "oral", award: "winner", title: "Machine learning triage of diabetic retinopathy screening images" }, name: "Amara Okafor", serial: "IL26-AWD-QW2E-RT3YU", issuedAt: null },
  { file: "5-highly-commended", kind: "award", detail: { presentation: "poster", award: "highly_commended", title: "Wearables in the cardiology clinic" }, name: "Sam Lee", serial: "IL26-AWD-HC22-HC33K", issuedAt: null },
  { file: "6-judge", kind: "judge", detail: {}, name: "Dr Amara Okafor", serial: "IL26-JDG-6WL5-CSUKA", issuedAt: null },
  { file: "7-speaker", kind: "speaker", detail: { keynote: true, title: "From algorithm to bedside: what counts as evidence in digital health" }, name: "Prof Amara Okafor", serial: "IL26-SPK-DLXW-22KM5", issuedAt: null },
  { file: "9-committee-position", kind: "committee", detail: { team: "executive_committee", position: "Head of Academic Affairs" }, name: "Amara Okafor", serial: "IL26-COM-7KQX-M3RT9", issuedAt: null },
  { file: "10-committee-team", kind: "committee", detail: { team: "logistics_team" }, name: "Amara Okafor", serial: "IL26-COM-ABCD-EFGHJ", issuedAt: null },
  { file: "8-workshop", kind: "workshop", detail: { title: "Theatre of the Future: Digital Surgery and Simulation", number: 5 }, name: "Dr Amara Okafor", serial: "IL26-WSL-B6NW-7Z4B3", issuedAt: null },
];

for (const s of samples) {
  fs.writeFileSync(path.join(out, `${s.file}.svg`), renderCertificateSvg(s, ed, { fonts: "embed" }));
  fs.writeFileSync(path.join(out, `${s.file}-foil.svg`), renderCertificateSvg(s, ed, { layer: "foil", fonts: "embed" }));
  fs.writeFileSync(path.join(out, `${s.file}.pdf`), await renderCertificatePdf(s, ed));
  console.log(s.file);
}
fs.writeFileSync(path.join(out, "back.svg"), renderCertificateSvg(samples[0], ed, { layer: "back", fonts: "embed" }));
