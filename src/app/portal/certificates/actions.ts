"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";

export type NameResult = { ok: boolean; status?: "requested" | "reset" | "unchanged" | "applied"; error?: string };

function failure(message: string, code?: string): NameResult {
  if (/VIEW_AS|read.only/i.test(`${code} ${message}`)) return { ok: false, error: "You're viewing as someone else, so nothing is saved." };
  if (/INVALID_NAME/.test(message)) return { ok: false, error: "Use letters, spaces, hyphens and apostrophes only, between 2 and 80 characters." };
  console.error("[certificates] name", message);
  return { ok: false, error: "That didn't send. Please try again." };
}

/**
 * Asks for the name printed on their certificate to change. The committee
 * approves it first, so a certificate always names the person who was
 * there. Blank goes straight back to the name on their account. The
 * database checks it (letters, spaces, hyphens and apostrophes, 2 to 80
 * characters).
 */
export async function saveCertificateName(raw: string): Promise<NameResult> {
  const { db } = await requireUser("/portal/certificates");
  const name = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const { data, error } = await db.rpc("set_my_certificate_name", { p_name: name || null });
  if (error) return failure(error.message, error.code);
  revalidatePath("/portal/certificates");
  revalidatePath("/admin/certificates");
  // Before the approval migration, the old function saved it straight away.
  const status = data === "requested" || data === "reset" || data === "unchanged" ? data : "applied";
  return { ok: true, status };
}

/** Withdraws a name change they asked for. */
export async function cancelCertificateNameRequest(): Promise<NameResult> {
  const { db } = await requireUser("/portal/certificates");
  const { error } = await db.rpc("cancel_my_certificate_name_request");
  if (error) return failure(error.message, error.code);
  revalidatePath("/portal/certificates");
  revalidatePath("/admin/certificates");
  return { ok: true };
}
