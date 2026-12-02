"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { Heart, Loader2, MessageCircle, Send, Trash2 } from "lucide-react";
import { addComment, deleteComment, likePhoto } from "@/app/gallery/actions";
import type { PhotoComment } from "@/app/api/gallery/comments/route";
import { COMMENT_MAX } from "@/lib/post-conference/photos";
import { cn } from "@/lib/cn";

type Social = { signedIn: boolean; canReact: boolean; photos: Record<string, [likes: number, comments: number, liked: boolean]> };

/**
 * Live likes and comment counts for the gallery. The gallery pages are
 * cached, so these are fetched fresh in the browser once the page loads.
 */
export function useGallerySocial() {
  const [social, setSocial] = useState<Social | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/gallery/social", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Social | null) => live && d && setSocial(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const patch = useCallback((id: string, f: (v: [number, number, boolean]) => [number, number, boolean]) => {
    setSocial((s) => (s ? { ...s, photos: { ...s.photos, [id]: f(s.photos[id] ?? [0, 0, false]) } } : s));
  }, []);
  return { social, patch };
}

const when = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

/** The like button, the comment count, and (opened) the comments on one photo. */
export function PhotoReactions({
  photoId,
  social,
  patch,
  next = "/gallery",
}: {
  photoId: string;
  social: Social | null;
  patch: (id: string, f: (v: [number, number, boolean]) => [number, number, boolean]) => void;
  next?: string;
}) {
  const [likes, count, liked] = social?.photos[photoId] ?? [0, 0, false];
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [, startLike] = useTransition();
  const panelId = useId();
  const login = `/login?next=${encodeURIComponent(next)}`;

  // A note about one photo doesn't belong on the next.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clear the note when the photo changes
    setNote(null);
  }, [photoId]);

  const toggleLike = () => {
    if (!social) return;
    if (!social.signedIn || !social.canReact) {
      setNote(social.signedIn ? "Only approved INSPIRE accounts can like photos." : "login");
      return;
    }
    const on = !liked;
    patch(photoId, ([l, c]) => [Math.max(0, l + (on ? 1 : -1)), c, on]);
    startLike(async () => {
      const r = await likePhoto(photoId, on);
      if (r.ok && typeof r.likes === "number") patch(photoId, ([, c]) => [r.likes!, c, on]);
      else {
        patch(photoId, ([l, c]) => [Math.max(0, l + (on ? -1 : 1)), c, !on]);
        setNote(r.signedOut ? "login" : (r.error ?? "We couldn't save that."));
      }
    });
  };

  return (
    <div className="rounded-2xl border border-navy/10 bg-white">
      <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5 sm:px-3">
        <button
          type="button"
          onClick={toggleLike}
          aria-pressed={liked}
          disabled={!social}
          className={cn(
            "tap inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 font-ui text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-electric-600 disabled:opacity-60",
            liked ? "bg-coral/10 text-coral" : "text-ink hover:bg-paper-200",
          )}
          aria-label={`${liked ? "Unlike" : "Like"} this photo, ${likes} ${likes === 1 ? "like" : "likes"}`}
        >
          <Heart aria-hidden className={cn("size-5 transition-transform", liked && "scale-110 fill-current")} />
          <span className="tabular-nums">{likes}</span>
        </button>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={panelId}
          className="tap inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 font-ui text-sm font-semibold text-ink hover:bg-paper-200 focus-visible:outline-2 focus-visible:outline-electric-600"
        >
          <MessageCircle aria-hidden className="size-5" />
          <span className="tabular-nums">{count}</span>
          <span className="sr-only sm:not-sr-only">{count === 1 ? "comment" : "comments"}</span>
        </button>
        {note && (
          <p role="status" className="ml-auto px-2 text-xs font-medium text-slate-700 sm:text-sm">
            {note === "login" ? (
              <>
                <Link href={login} className="font-semibold text-navy underline underline-offset-4">
                  Log in
                </Link>{" "}
                to like and comment.
              </>
            ) : (
              note
            )}
          </p>
        )}
      </div>
      {open && (
        <div id={panelId} className="border-t border-navy/10">
          <Comments photoId={photoId} social={social} patch={patch} login={login} />
        </div>
      )}
    </div>
  );
}

function Comments({
  photoId,
  social,
  patch,
  login,
}: {
  photoId: string;
  social: Social | null;
  patch: (id: string, f: (v: [number, number, boolean]) => [number, number, boolean]) => void;
  login: string;
}) {
  const [items, setItems] = useState<PhotoComment[] | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const list = useRef<HTMLOListElement>(null);
  const fieldId = useId();

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/gallery/comments?photo=${photoId}`, { cache: "no-store" });
      const d = (await r.json()) as { comments: PhotoComment[] };
      setItems(d.comments ?? []);
      patch(photoId, ([l, , liked]) => [l, d.comments?.length ?? 0, liked]);
    } catch {
      setItems([]);
    }
  }, [photoId, patch]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- show a loading state while the new photo's comments arrive
    setItems(null);
    setError(null);
    void load();
  }, [load]);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    setError(null);
    start(async () => {
      const r = await addComment(photoId, body);
      if (!r.ok) return setError(r.signedOut ? "Please log in again to comment." : (r.error ?? "We couldn't post that."));
      setText("");
      await load();
      list.current?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  };

  const remove = (id: string) =>
    start(async () => {
      const r = await deleteComment(id);
      if (!r.ok) return setError(r.error ?? "We couldn't delete that.");
      await load();
    });

  return (
    <div className="px-3 py-3 sm:px-4">
      {items === null ? (
        <p className="flex items-center gap-2 py-2 text-sm text-slate">
          <Loader2 aria-hidden className="size-4 animate-spin" /> Loading comments…
        </p>
      ) : items.length === 0 ? (
        <p className="py-1 text-sm text-slate">No comments yet. {social?.canReact ? "Be the first." : ""}</p>
      ) : (
        <ol ref={list} className="max-h-72 space-y-3 overflow-y-auto pr-1">
          {items.map((c) => (
            <li key={c.id} className="flex items-start gap-3">
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-navy/10 font-ui text-xs font-bold text-navy">
                {c.author.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-slate">
                  <span className="font-semibold text-ink">{c.mine ? "You" : c.author}</span> · {when(c.createdAt)}
                </p>
                <p className="mt-0.5 whitespace-pre-line break-words text-sm text-slate-700">{c.body}</p>
              </div>
              {c.canDelete && (
                <button
                  type="button"
                  onClick={() => remove(c.id)}
                  disabled={pending}
                  className="tap -mr-1 grid size-9 shrink-0 place-items-center rounded-full text-slate hover:bg-paper-200 hover:text-danger"
                  aria-label="Delete this comment"
                >
                  <Trash2 aria-hidden className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ol>
      )}

      {social?.canReact ? (
        <form
          className="mt-3 flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label htmlFor={fieldId} className="sr-only">
            Add a comment
          </label>
          <textarea
            id={fieldId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            maxLength={COMMENT_MAX}
            rows={1}
            placeholder="Add a comment…"
            className="min-h-11 flex-1 resize-none rounded-xl border border-navy/15 bg-paper px-3 py-2.5 text-sm focus:border-navy focus:outline-none"
          />
          <button
            type="submit"
            disabled={pending || !text.trim()}
            className="tap grid size-11 shrink-0 place-items-center rounded-full bg-navy text-paper disabled:opacity-50"
            aria-label="Post comment"
          >
            {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4" />}
          </button>
        </form>
      ) : social?.signedIn ? (
        <p className="mt-3 text-sm text-slate">Only approved INSPIRE accounts can comment.</p>
      ) : (
        <p className="mt-3 text-sm text-slate-700">
          <Link href={login} className="font-semibold text-navy underline underline-offset-4">
            Log in
          </Link>{" "}
          to join the conversation.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
