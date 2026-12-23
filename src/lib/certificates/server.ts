import "server-only";
import { cache } from "react";
import { getEdition } from "@/lib/data/content";
import { createPublicClient } from "@/lib/supabase/server";
import type { AccountType } from "@/lib/types";
import { CERT_ORDER, isCertKind, type CertDetail, type CertEdition, type CertKind, type CertificateData } from "./kinds";

type Db = NonNullable<Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>>;

/** The conference as printed on its certificates. */
export const getCertEdition = cache(async (): Promise<CertEdition> => {
  const e = await getEdition();
  return { year: e.year, theme: e.theme, date: e.date, venueName: e.venueName, venueInstitution: e.venueInstitution };
});

const detailOf = (v: unknown): CertDetail => (v && typeof v === "object" && !Array.isArray(v) ? (v as CertDetail) : {});
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/** True when the database doesn't have certificates yet (the migration hasn't been run). */
export function missingMigration(error: { code?: string; message?: string } | null | undefined) {
  return Boolean(error && (error.code === "PGRST202" || error.code === "42883" || /does not exist|Could not find the function/i.test(error.message ?? "")));
}

export interface MyCertificate extends CertificateData {
  /** False when they weren't checked in (and nobody issued it anyway). */
  eligible: boolean;
}

export interface MyCertificates {
  /** The database is ready (the migration has been run). */
  ready: boolean;
  released: boolean;
  checkedIn: boolean;
  /** The name they chose to print, if they changed it. */
  certificateName: string | null;
  items: MyCertificate[];
}

/** The signed-in person's certificates. Numbers come back only once they're released. */
export async function getMyCertificates(db: Db): Promise<MyCertificates> {
  const { data, error } = await db.rpc("my_certificates");
  if (error || !data) {
    if (error && !missingMigration(error)) console.error("[certificates] my_certificates", error.message);
    return { ready: !missingMigration(error), released: false, checkedIn: false, certificateName: null, items: [] };
  }
  const d = data as Record<string, unknown>;
  const items = (Array.isArray(d.items) ? d.items : [])
    .map((r: Record<string, unknown>): MyCertificate | null =>
      isCertKind(r.kind)
        ? { kind: r.kind, ref: String(r.ref ?? ""), name: String(r.name ?? ""), detail: detailOf(r.detail), serial: str(r.serial), issuedAt: str(r.issued_at), eligible: Boolean(r.eligible) }
        : null,
    )
    .filter((r): r is MyCertificate => r !== null)
    .sort((a, b) => CERT_ORDER.indexOf(a.kind) - CERT_ORDER.indexOf(b.kind));
  return { ready: true, released: Boolean(d.released), checkedIn: Boolean(d.checked_in), certificateName: str(d.certificate_name), items };
}

export interface BoardRow extends CertificateData {
  userId: string;
  accountName: string | null;
  email: string | null;
  roles: AccountType[];
  checkedInAt: string | null;
  /** true: issued even though they weren't checked in. false: held back. null: follows check-in. */
  overrideInclude: boolean | null;
  overrideNote: string | null;
  eligible: boolean;
}

/** Everyone who could have a certificate, checked in or not, for the committee. Gives out numbers as it goes. */
export async function getCertificatesBoard(db: Db): Promise<{ ready: boolean; rows: BoardRow[]; error?: string }> {
  const { data, error } = await db.rpc("certificates_board");
  if (error) {
    if (missingMigration(error)) return { ready: false, rows: [] };
    console.error("[certificates] board", error.message);
    return { ready: true, rows: [], error: error.message };
  }
  const rows = ((data ?? []) as Record<string, unknown>[])
    .filter((r) => isCertKind(r.kind))
    .map(
      (r): BoardRow => ({
        userId: String(r.user_id),
        kind: r.kind as CertKind,
        ref: String(r.ref ?? ""),
        name: String(r.name ?? ""),
        detail: detailOf(r.detail),
        serial: str(r.serial),
        issuedAt: str(r.issued_at),
        accountName: str(r.account_name),
        email: str(r.email),
        roles: (Array.isArray(r.roles) ? r.roles : []) as AccountType[],
        checkedInAt: str(r.checked_in_at),
        overrideInclude: typeof r.override_include === "boolean" ? r.override_include : null,
        overrideNote: str(r.override_note),
        eligible: Boolean(r.eligible),
      }),
    );
  return { ready: true, rows };
}

export interface SerialCertificate extends CertificateData {
  serial: string;
  userId: string;
  eligible: boolean;
  released: boolean;
  /** The signed-in person's own. */
  mine: boolean;
}

/** One certificate by number: its owner once released, the committee at any time. Null otherwise. */
export async function getCertificateBySerial(db: Db, serial: string): Promise<SerialCertificate | null> {
  const { data, error } = await db.rpc("certificate_by_serial", { p_serial: serial });
  if (error) {
    if (!missingMigration(error)) console.error("[certificates] by serial", error.message);
    return null;
  }
  const r = data as Record<string, unknown> | null;
  if (!r || !isCertKind(r.kind)) return null;
  return {
    serial: String(r.serial),
    issuedAt: str(r.issued_at),
    userId: String(r.user_id),
    kind: r.kind,
    ref: String(r.ref ?? ""),
    name: String(r.name ?? ""),
    detail: detailOf(r.detail),
    eligible: Boolean(r.eligible),
    released: Boolean(r.released),
    mine: Boolean(r.mine),
  };
}

export type Verification =
  | { status: "valid"; serial: string; kind: CertKind; name: string; issuedAt: string | null; detail: CertDetail }
  | { status: "not_released" | "not_found" | "withdrawn" | "unavailable" };

/** Checks a certificate number for anyone, signed in or not. */
export async function verifyCertificate(serial: string): Promise<Verification> {
  const db = createPublicClient();
  if (!db) return { status: "unavailable" };
  const { data, error } = await db.rpc("verify_certificate", { p_serial: serial });
  if (error || !data) {
    if (error && !missingMigration(error)) console.error("[certificates] verify", error.message);
    return { status: "unavailable" };
  }
  const r = data as Record<string, unknown>;
  if (r.status === "valid" && isCertKind(r.kind)) {
    return { status: "valid", serial: String(r.serial), kind: r.kind, name: String(r.name ?? ""), issuedAt: str(r.issued_at), detail: detailOf(r.detail) };
  }
  return { status: r.status === "not_released" || r.status === "withdrawn" ? r.status : "not_found" };
}
