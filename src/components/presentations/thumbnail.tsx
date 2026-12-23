"use client";
import { useEffect, useRef, useState } from "react";
import { Presentation as SlidesIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Presentation } from "@/lib/types";
import { drawPage, fileLink, inTurn, openPdf } from "./pdf";

/**
 * The first slide or the poster itself, drawn when the card scrolls near the
 * screen. PowerPoint files can't be drawn without Microsoft's viewer, so they
 * get a cover made from the title instead. With `cover`, the box is always
 * 16:9 and a poster fills it from the top, like a peek at the page.
 */
export function Thumbnail({ p, width = 480, cover = false, aspect, className }: { p: Presentation; width?: number; cover?: boolean; aspect?: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [state, setState] = useState<"idle" | "ready" | "failed">("idle");
  const [img, setImg] = useState<string | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || near || p.view === "office") return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "400px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near, p.view]);

  useEffect(() => {
    if (!near) return;
    const signal = { cancelled: false };
    if (p.view === "image") {
      fileLink(p.key).then((u) => !signal.cancelled && setImg(u), () => !signal.cancelled && setState("failed"));
    } else if (p.view === "pdf") {
      inTurn(async () => {
        if (signal.cancelled) return;
        const doc = await openPdf(p.key);
        const canvas = await drawPage(doc, 1, width, signal);
        if (signal.cancelled || !box.current) return;
        canvas.className = cover ? "absolute inset-0 size-full object-cover object-top" : "absolute inset-0 m-auto max-h-full max-w-full object-contain";
        box.current.querySelector("[data-canvas]")?.replaceChildren(canvas);
        setState("ready");
      }).catch(() => !signal.cancelled && setState("failed"));
    }
    return () => {
      signal.cancelled = true;
    };
  }, [near, p.key, p.view, width, cover]);

  const slides = p.kind === "oral";
  return (
    <div
      ref={box}
      className={cn(
        "relative overflow-hidden",
        aspect ?? (slides || cover ? "aspect-video" : "aspect-[4/5]"),
        p.view === "office" ? "bg-gradient-to-br from-midnight via-navy to-navy-600" : "bg-paper-200",
        className,
      )}
    >
      {p.view === "office" || state === "failed" ? (
        <Cover p={p} />
      ) : (
        <>
          <div data-canvas className={cn("absolute transition-opacity duration-500", cover ? "inset-0" : "inset-2", state === "ready" ? "opacity-100" : "opacity-0")} />
          {img && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={img}
              alt=""
              loading="lazy"
              decoding="async"
              onLoad={() => setState("ready")}
              onError={() => setState("failed")}
              className={cn(
                "absolute transition-opacity duration-500",
                cover ? "inset-0 size-full object-cover object-top" : "inset-2 m-auto max-h-[calc(100%-1rem)] max-w-[calc(100%-1rem)] object-contain",
                state === "ready" ? "opacity-100" : "opacity-0",
              )}
            />
          )}
          {state !== "ready" && <div aria-hidden className="absolute inset-0 animate-pulse bg-gradient-to-br from-paper-200 via-white to-paper-200" />}
        </>
      )}
    </div>
  );
}

/** A title card for files that can't be drawn here. */
function Cover({ p }: { p: Presentation }) {
  return (
    <div className="absolute inset-0 flex flex-col justify-between p-4 text-paper sm:p-5">
      <div aria-hidden className="quarter-lattice absolute inset-0 opacity-30" />
      <span className="relative inline-flex w-fit items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-paper/80">
        <SlidesIcon aria-hidden className="size-3.5" /> {p.view === "office" ? "PowerPoint" : p.kind === "oral" ? "Slides" : "Poster"}
      </span>
      <p className="relative line-clamp-4 font-display text-lg leading-snug sm:text-xl">{p.title ?? p.fullName}</p>
    </div>
  );
}
