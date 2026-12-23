import "server-only";
import PDFDocument from "pdfkit";
import SVGtoPDF from "svg-to-pdfkit";
import { certificateAssets, FACES, type Face } from "./assets";
import { certificateWording, conferenceName, type CertEdition, type CertificateData } from "./kinds";
import { PAGE, renderCertificateSvg } from "./render";

const MM = 72 / 25.4;

/**
 * The certificate as an A4 landscape PDF: vector throughout, so it prints
 * sharp at any size, with real (selectable, searchable) text in the
 * certificate's own fonts.
 */
export async function renderCertificatePdf(cert: Pick<CertificateData, "parts" | "positions" | "name" | "serial" | "issuedAt">, ed: CertEdition): Promise<Buffer> {
  const a = certificateAssets();
  const wd = certificateWording(cert, ed);
  const svg = renderCertificateSvg(cert, ed, { layer: "colour", fonts: "none" });
  const doc = new PDFDocument({
    size: [PAGE.w * MM, PAGE.h * MM],
    margin: 0,
    autoFirstPage: true,
    compress: true,
    info: {
      Title: `${wd.label}: ${cert.name}`,
      Author: "INSPIRE Lincoln",
      Subject: `${conferenceName(ed.year)}${cert.serial ? `. Certificate no. ${cert.serial}` : ""}`,
      Keywords: ["INSPIRE", "certificate", String(ed.year), cert.serial ?? ""].filter(Boolean).join(", "),
      Creator: "inspirelincoln.uk",
      CreationDate: cert.issuedAt ? new Date(cert.issuedAt) : new Date(),
    },
  });
  for (const face of Object.keys(FACES) as Face[]) doc.registerFont(face, a.fontFiles[face]);
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  SVGtoPDF(doc, svg, 0, 0, {
    width: PAGE.w * MM,
    height: PAGE.h * MM,
    preserveAspectRatio: "xMidYMid meet",
    fontCallback: (family) => {
      const name = family.replace(/['"]/g, "").trim() as Face;
      return name in FACES ? name : "Inter";
    },
  });
  doc.end();
  return done;
}
