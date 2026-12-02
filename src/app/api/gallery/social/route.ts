import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createPublicClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Likes and comment counts for every gallery photo, live (the gallery pages
 * themselves are cached), plus which photos the person viewing has liked and
 * whether they can like and comment at all.
 */
export async function GET() {
  const current = await getCurrentUser();
  const db = current?.db ?? createPublicClient();
  const canReact = Boolean(current && (current.profile.accountStatus === "approved" || current.profile.access.owner));
  if (!db) return NextResponse.json({ signedIn: false, canReact: false, photos: {} });
  const { data } = await db.rpc("gallery_social");
  const photos: Record<string, [number, number, boolean]> = {};
  for (const r of (data ?? []) as { id: string; likes: number; comments: number; liked: boolean }[]) photos[r.id] = [r.likes, r.comments, r.liked];
  return NextResponse.json({ signedIn: Boolean(current), canReact, photos }, { headers: { "Cache-Control": "private, no-store" } });
}
