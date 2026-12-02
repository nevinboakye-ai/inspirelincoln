"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Images } from "lucide-react";
import { photoCredit, shuffled, wrapIndex } from "@/lib/post-conference/photos";
import type { GalleryPhoto } from "@/lib/post-conference/gallery";
import { cn } from "@/lib/cn";

const EVERY_MS = 3000;

/**
 * A small window onto the gallery for the homepage. Photos fade from one to
 * the next every three seconds on their own, in an order of their own for
 * each visitor. The whole frame is a link into the full gallery; pointing at
 * it says so.
 */
export function GalleryPreview({ photos: input, className }: { photos: GalleryPhoto[]; className?: string }) {
  const [photos, setPhotos] = useState<GalleryPhoto[] | null>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a random order can only be picked after hydration
    setPhotos(shuffled(input));
    setIndex(0);
  }, [input]);

  const count = photos?.length ?? 0;
  const at = wrapIndex(index, count);

  // A new photo every three seconds, held while the tab is hidden.
  useEffect(() => {
    if (count < 2) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") setIndex((i) => wrapIndex(i + 1, count));
    }, EVERY_MS);
    return () => clearInterval(t);
  }, [count]);

  // Load the next photo before it's due.
  useEffect(() => {
    const next = photos?.[wrapIndex(at + 1, count)];
    if (next) new Image().src = next.url;
  }, [at, count, photos]);

  if (!input.length) return null;
  // The photo before stays drawn so it can fade out under the new one.
  const near = photos ? new Set([wrapIndex(at - 1, count), at, wrapIndex(at + 1, count)]) : new Set<number>();
  const photo = photos?.[at];

  return (
    <Link
      href="/gallery"
      aria-label="View the gallery: photos from the day"
      className={cn(
        "group relative isolate block overflow-hidden rounded-2xl bg-midnight ring-1 ring-white/15 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.9)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold",
        className,
      )}
    >
      {photos?.map((p, i) =>
        near.has(i) ? (
          <span key={p.id} aria-hidden className={cn("absolute inset-0 transition-opacity duration-1000 ease-in-out", i === at ? "opacity-100" : "opacity-0")}>
            {/* A soft, blurred copy fills the frame; the photo sits whole on top. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.thumbUrl} alt="" className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-xl" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={p.url}
              alt=""
              decoding="async"
              className="absolute inset-0 size-full object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.5)] transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            />
          </span>
        ) : null,
      )}
      {!photos && <span aria-hidden className="lanyard-grid absolute inset-0 opacity-20" />}

      {/* Top: what this is. */}
      <span className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-midnight/60 px-2.5 py-1 font-ui text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-paper backdrop-blur sm:left-3 sm:top-3">
        <Images aria-hidden className="size-3.5 text-gold-300" /> The day in pictures
      </span>

      {/* On hover (or keyboard focus): the way into the gallery. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 grid place-items-center bg-midnight/45 opacity-0 backdrop-blur-[1px] transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        <span className="inline-flex translate-y-1 items-center gap-2 rounded-full bg-gold px-5 py-2.5 font-ui text-sm font-semibold text-midnight shadow-lg transition-transform duration-300 group-hover:translate-y-0">
          View the gallery <ArrowUpRight className="size-4" />
        </span>
      </span>

      {/* Bottom: the caption and how far through. */}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-midnight/90 via-midnight/50 to-transparent px-3 pb-3 pt-10 sm:px-4">
        <span className="flex items-end justify-between gap-3">
          <span className="line-clamp-1 min-w-0 text-sm font-semibold text-paper">{photo ? (photo.caption ?? photoCredit(photo)) : ""}</span>
          <span className="inline-flex shrink-0 items-center gap-1 font-ui text-xs font-semibold text-gold-300 sm:hidden">
            View the gallery <ArrowUpRight className="size-3.5" />
          </span>
          {count > 0 && <span className="hidden shrink-0 font-ui text-xs tabular-nums text-paper/70 sm:inline">{at + 1} / {count}</span>}
        </span>
        {count > 1 && count <= 24 && (
          <span className="mt-2 flex gap-1">
            {photos!.map((p, i) => (
              <span key={p.id} className={cn("h-0.5 flex-1 rounded-full transition-colors duration-500", i === at ? "bg-gold-300" : "bg-white/25")} />
            ))}
          </span>
        )}
      </span>
    </Link>
  );
}
