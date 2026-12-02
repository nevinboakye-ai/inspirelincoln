import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createPublicClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export type PhotoComment = { id: string; body: string; author: string; createdAt: string; mine: boolean; canDelete: boolean };

/** The comments on one gallery photo, oldest first. Anyone can read them. */
export async function GET(req: NextRequest) {
  const photo = req.nextUrl.searchParams.get("photo") ?? "";
  if (!z.uuid().safeParse(photo).success) return NextResponse.json({ comments: [] }, { status: 400 });
  const current = await getCurrentUser();
  const db = current?.db ?? createPublicClient();
  if (!db) return NextResponse.json({ comments: [] });
  const { data } = await db.rpc("gallery_comments_for", { p_photo: photo });
  const comments: PhotoComment[] = ((data ?? []) as { id: string; body: string; author: string; created_at: string; mine: boolean; can_delete: boolean }[]).map((c) => ({
    id: c.id,
    body: c.body,
    author: c.author,
    createdAt: c.created_at,
    mine: c.mine,
    canDelete: c.can_delete,
  }));
  return NextResponse.json({ comments }, { headers: { "Cache-Control": "private, no-store" } });
}
