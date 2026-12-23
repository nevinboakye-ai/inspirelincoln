import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Links last an hour; the viewer asks again if one runs out. */
const TTL = 60 * 60;
const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * A fresh link to one presenter's slides or poster on the Slides & posters
 * page, as JSON ({ url }). Uses the visitor's anonymous access, so storage
 * rules decide: only files currently shown on the page can be opened, and
 * nothing else in the private submissions folder.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const m = /^(oral|poster)-([0-9a-f-]{36})$/i.exec(key);
  const db = createPublicClient();
  if (!m || !db) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  const [, kind, id] = m;
  const { data, error } = await db.rpc("public_presentations");
  const row = (data as { presenter_id: string; kind: string; file_path: string; file_name: string }[] | null)?.find(
    (r) => r.presenter_id === id && r.kind === kind,
  );
  if (error || !row) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  const { data: signed } = await db.storage.from("submissions").createSignedUrl(row.file_path, TTL);
  if (!signed?.signedUrl) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  return NextResponse.json({ url: signed.signedUrl, expiresIn: TTL }, { headers: NO_STORE });
}
