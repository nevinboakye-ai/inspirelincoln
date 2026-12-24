import "server-only";
import { cache } from "react";
import { getEdition } from "@/lib/data/content";
import { createPublicClient } from "@/lib/supabase/server";
import type { AccountType } from "@/lib/types";
import { isCertKind, type CertDetail, type CertEdition, type CertKind, type CertPart, type CertificateData } from "./kinds";

type Db = NonNullable<Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>>;

/** The conference as printed on its certificates. */
export const getCertEdition = cache(async (): Promise<CertEdition> => {
  const e = await getEdition();
  return { year: e.year, theme: e.theme, date: e.date, venueName: e.venueName, venueInstitution: e.venueInstitution };
});

const detailOf = (v: unknown): CertDetail => (v && typeof v === "object" && !Array.isArray(v) ? (v as CertDetail) : {});
const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : []);

/** The parts someone played, as the database lists them. */
export function partsOf(v: unknown): CertPart[] {
  return (Array.isArray(v) ? v : [])
    .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === "object" && isCertKind((p as Record<string, unknown>).kind))
    .map((p) => ({ kind: p.kind as CertKind, ref: String(p.ref ?? ""), detail: detailOf(p.detail) }));
}

/** True when the database doesn't have certificates yet (the migration hasn't been run). */
export function missingMigration(error: { code?: string; message?: string } | null | undefined) {
  return Boolean(error && (error.code === "PGRST202" || error.code === "42883" || error.code === "42703" || /does not exist|Could not find the function/i.test(error.message ?? "")));
}

function certificateOf(r: Record<string, unknown>): CertificateData | null {
  if (!isCertKind(r.kind)) return null;
  return {
    holder: String(r.holder ?? ""),
    kind: r.kind,
    parts: partsOf(r.parts),
    positions: strings(r.positions),
    name: String(r.name ?? ""),
    serial: str(r.serial),
    issuedAt: str(r.issued_at),
  };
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
  /** A new name they've asked for, waiting for the committee to approve. */
  certificateNameRequested: string | null;
  /** Their certificate, if they have one. */
  certificate: MyCertificate | null;
}

/** The signed-in person's certificate. Its number comes back only once released. */
export async function getMyCertificates(db: Db): Promise<MyCertificates> {
  const { data, error } = await db.rpc("my_certificates");
  if (error || !data) {
    if (error && !missingMigration(error)) console.error("[certificates] my_certificates", error.message);
    return { ready: !missingMigration(error), released: false, checkedIn: false, certificateName: null, certificateNameRequested: null, certificate: null };
  }
  const d = data as Record<string, unknown>;
  const first = (Array.isArray(d.items) ? d.items : [])[0] as Record<string, unknown> | undefined;
  const c = first ? certificateOf(first) : null;
  return {
    ready: true,
    released: Boolean(d.released),
    checkedIn: Boolean(d.checked_in),
    certificateName: str(d.certificate_name),
    certificateNameRequested: str(d.certificate_name_requested),
    certificate: c ? { ...c, eligible: Boolean(first!.eligible) } : null,
  };
}

export interface BoardRow extends CertificateData {
  userId: string | null;
  accountName: string | null;
  email: string | null;
  roles: AccountType[];
  checkedInAt: string | null;
  /** Only delegates and presenters need to have been checked in. */
  needsCheckIn: boolean;
  /** true: issued even though they weren't checked in. false: held back. null: the usual rule. */
  overrideInclude: boolean | null;
  overrideNote: string | null;
  /** The name the committee set (people without an account). */
  overrideName: string | null;
  /** The committee positions the committee set. */
  overridePositions: string[] | null;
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
  const rows = ((data ?? []) as Record<string, unknown>[]).flatMap((r): BoardRow[] => {
    const c = certificateOf({ ...r, kind: r.main_kind });
    if (!c) return [];
    return [
      {
        ...c,
        userId: str(r.user_id),
        accountName: str(r.account_name),
        email: str(r.email),
        roles: (Array.isArray(r.roles) ? r.roles : []) as AccountType[],
        checkedInAt: str(r.checked_in_at),
        needsCheckIn: Boolean(r.needs_check_in),
        overrideInclude: typeof r.override_include === "boolean" ? r.override_include : null,
        overrideNote: str(r.override_note),
        overrideName: str(r.override_name),
        overridePositions: Array.isArray(r.override_positions) ? strings(r.override_positions) : null,
        eligible: Boolean(r.eligible),
      },
    ];
  });
  return { ready: true, rows };
}

export interface SerialCertificate extends CertificateData {
  serial: string;
  userId: string | null;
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
  const c = r ? certificateOf(r) : null;
  if (!r || !c) return null;
  return { ...c, serial: String(r.serial), userId: str(r.user_id), eligible: Boolean(r.eligible), released: Boolean(r.released), mine: Boolean(r.mine) };
}

export type Verification =
  | { status: "valid"; serial: string; kind: CertKind; name: string; issuedAt: string | null; parts: CertPart[]; positions: string[] }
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
    return { status: "valid", serial: String(r.serial), kind: r.kind, name: String(r.name ?? ""), issuedAt: str(r.issued_at), parts: partsOf(r.parts), positions: strings(r.positions) };
  }
  return { status: r.status === "not_released" || r.status === "withdrawn" ? r.status : "not_found" };
}

export interface NameRequest {
  userId: string;
  holder: string;
  /** What their certificate says now. */
  printed: string;
  accountName: string | null;
  email: string | null;
  requested: string;
  requestedAt: string | null;
}

/** Name changes people have asked for, waiting for the committee. Empty before the migration is run. */
export async function getCertificateNameRequests(db: Db): Promise<NameRequest[]> {
  const { data, error } = await db.rpc("certificate_name_requests");
  if (error) {
    if (!missingMigration(error)) console.error("[certificates] name requests", error.message);
    return [];
  }
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    userId: String(r.user_id),
    holder: String(r.holder),
    printed: str(r.printed) ?? "",
    accountName: str(r.account_name),
    email: str(r.email),
    requested: str(r.requested) ?? "",
    requestedAt: str(r.requested_at),
  }));
}
