import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { csvCell } from "@/lib/admin/server";
import { ACCOUNT_TYPE_LABEL } from "@/lib/accounts";
import { getCertEdition, getCertificatesBoard } from "@/lib/certificates/server";
import { certificateWording } from "@/lib/certificates/kinds";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Every certificate, issued or not, as a spreadsheet. */
export async function GET() {
  const current = await getCurrentUser();
  if (!current) return new NextResponse("Please sign in", { status: 401 });
  const { access } = current.profile;
  if (!access.owner && !access.can.manage_certificates) return new NextResponse("Not authorised", { status: 403 });
  const [board, ed] = await Promise.all([getCertificatesBoard(current.db), getCertEdition()]);
  const head = ["Name as printed", "Account name", "Email", "Account types", "Certificate", "Printed roles", "Title", "Number", "Issued", "Checked in", "Changed by hand", "Note", "Check link"];
  const lines = [head.map(csvCell).join(",")];
  for (const r of board.rows) {
    const w = certificateWording(r, ed);
    lines.push(
      [
        r.name,
        r.accountName ?? "",
        r.email ?? (r.userId ? "" : "No account (from the website)"),
        r.roles.map((t) => ACCOUNT_TYPE_LABEL[t] ?? t).join("; "),
        w.label,
        w.roles.join("; "),
        w.title ?? "",
        r.serial ?? "",
        r.eligible ? "Yes" : "No",
        r.checkedInAt ? new Date(r.checkedInAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }) : "",
        [r.overrideInclude === null ? "" : r.overrideInclude ? "Issued anyway" : "Held back", r.overrideName ? `Name: ${r.overrideName}` : "", r.overridePositions ? `Positions: ${r.overridePositions.join(", ")}` : ""].filter(Boolean).join("; "),
        r.overrideNote ?? "",
        r.serial ? `${SITE_URL}/verify/${r.serial}` : "",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return new NextResponse(`\uFEFF${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="INSPIRE-${ed.year}-certificates.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
