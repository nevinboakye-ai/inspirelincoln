"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ChevronLeft, ChevronRight, FileWarning, Loader2, Maximize2, Minimize2, Minus, Plus, RotateCw, ScanSearch } from "lucide-react";
import { cn } from "@/lib/cn";
import { lockScroll } from "@/lib/scroll-lock";
import type { Presentation } from "@/lib/types";
import { drawPage, fileLink, inTurn, openPdf, pageSizes } from "./pdf";

/*
 * Reads a presenter's slides or poster on the page itself.
 *
 *   * Slides (PDF) play like a deck: one slide at a time, with arrows,
 *     the keyboard, swiping on phones and a strip of every slide below.
 *   * Posters (PDF or picture) open to fit the screen, then zoom in with the
 *     buttons or a double tap and pan by dragging or scrolling.
 *   * PowerPoint files go through Microsoft's viewer.
 *
 * Everything opens full screen too.
 */

type Size = { w: number; h: number };

/** The width and height of an element's content box (inside its padding), kept up to date. */
function useBox(el: HTMLElement | null) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!el) return;
    // The content box, inside any padding, so a page never spills past it.
    const ro = new ResizeObserver(([e]) => e && setBox({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return box;
}

/** Opens the PDF for a presentation and measures its pages. A null key (a picture) loads nothing. */
function usePdf(key: string | null, attempt: number) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<Size[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!key) return;
    let gone = false;
    setFailed(false);
    openPdf(key)
      .then(async (d) => {
        const s = await pageSizes(d);
        if (gone) return;
        setSizes(s);
        setDoc(d);
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [key, attempt]);
  return { doc, sizes, failed };
}

/** A page drawn into a box of the given width; the old drawing stays until the new one is ready. */
function PageCanvas({ doc, n, width, size, eager = true, className }: { doc: PDFDocumentProxy; n: number; width: number; size: Size; eager?: boolean; className?: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(eager);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    if (near) return;
    const el = holder.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near || width < 10) return;
    const signal = { cancelled: false };
    const t = setTimeout(() => {
      const job = () => drawPage(doc, n, width, signal);
      (eager ? job() : inTurn(job))
        .then((canvas) => {
          if (signal.cancelled || !holder.current) return;
          canvas.className = "block size-full";
          holder.current.replaceChildren(canvas);
          setDrawn(true);
        })
        .catch(() => {});
    }, drawnOnce(holder.current) ? 120 : 0);
    return () => {
      signal.cancelled = true;
      clearTimeout(t);
    };
  }, [doc, n, width, near, eager]);

  return (
    <div
      ref={holder}
      className={cn("bg-white", !drawn && "animate-pulse bg-paper-200", className)}
      style={{ width, aspectRatio: `${size.w} / ${size.h}` }}
    />
  );
}
const drawnOnce = (el: HTMLElement | null) => Boolean(el?.firstChild);

function Loading({ dark }: { dark?: boolean }) {
  return (
    <div className={cn("grid size-full min-h-60 place-items-center text-sm", dark ? "text-paper/70" : "text-slate-700")}>
      <span className="inline-flex items-center gap-2">
        <Loader2 aria-hidden className="size-4 animate-spin" /> Opening…
      </span>
    </div>
  );
}

function Failed({ noun, onRetry, dark }: { noun: string; onRetry: () => void; dark?: boolean }) {
  return (
    <div className={cn("grid size-full min-h-60 place-items-center p-6 text-center text-sm", dark ? "text-paper/80" : "text-slate-700")}>
      <div className="max-w-xs">
        <FileWarning aria-hidden className="mx-auto size-6 text-warning" />
        <p className="mt-2">The {noun} couldn&apos;t be opened just now.</p>
        <button
          type="button"
          onClick={onRetry}
          className={cn("mt-3 inline-flex min-h-11 items-center gap-2 rounded-full border px-4 font-semibold", dark ? "border-white/25 hover:bg-white/10" : "border-navy/15 bg-white hover:border-navy/40")}
        >
          <RotateCw aria-hidden className="size-4" /> Try again
        </button>
      </div>
    </div>
  );
}

/** The controls bar's round icon buttons. */
function Btn({ label, onClick, disabled, dark, children }: { label: string; onClick: () => void; disabled?: boolean; dark: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn("grid size-11 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-30", dark ? "text-paper hover:bg-white/10" : "text-ink hover:bg-paper-200")}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Slides

function Deck({ p, full, setFull, attempt, retry, canFull }: ViewProps) {
  const { doc, sizes, failed } = usePdf(p.key, attempt);
  const [n, setN] = useState(1);
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const box = useBox(stage);
  const strip = useRef<HTMLOListElement>(null);
  const count = sizes.length;
  const go = useCallback((to: number) => setN((cur) => (count ? Math.min(Math.max(1, to), count) : cur)), [count]);

  // Arrow keys, space and Home/End move through the deck while it's on screen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (!full && stage && stage.getBoundingClientRect().bottom < 0) return;
      if (e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && full)) setN((c) => Math.min(c + 1, count || c));
      else if (e.key === "ArrowLeft" || e.key === "PageUp") setN((c) => Math.max(c - 1, 1));
      else if (e.key === "Home") setN(1);
      else if (e.key === "End" && count) setN(count);
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [count, full, stage]);

  // Keep the current slide's thumbnail in view.
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>(`[data-n="${n}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [n]);

  // Swipe left and right on phones.
  const start = useRef<{ x: number; y: number } | null>(null);

  const size = sizes[n - 1];
  const fit = size && box.w ? Math.floor(Math.min(box.w, box.h ? (box.h * size.w) / size.h : box.w)) : 0;
  const dark = full;

  return (
    <div className={cn("flex min-h-0 flex-col", full && "flex-1")}>
      <div
        ref={setStage}
        className={cn("relative grid touch-pan-y select-none place-items-center", full ? "min-h-0 flex-1 px-2 sm:px-16" : "aspect-video max-h-[75dvh] w-full bg-midnight")}
        onPointerDown={(e) => (start.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const s = start.current;
          start.current = null;
          if (!s || e.pointerType === "mouse") return;
          const dx = e.clientX - s.x;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(e.clientY - s.y)) go(n + (dx < 0 ? 1 : -1));
        }}
      >
        {failed ? (
          <Failed noun="slides" onRetry={retry} dark />
        ) : !doc || !size || !fit ? (
          <Loading dark />
        ) : (
          <>
            <PageCanvas key={n} doc={doc} n={n} width={fit} size={size} className="shadow-[0_20px_60px_-20px_rgba(0,0,0,0.6)]" />
            {/* Draw the neighbours out of sight, so the next slide is ready. */}
            <div aria-hidden className="pointer-events-none absolute size-0 overflow-hidden opacity-0">
              {[n - 1, n + 1].filter((i) => i >= 1 && i <= count).map((i) => (
                <PageCanvas key={i} doc={doc} n={i} width={fit} size={sizes[i - 1]!} />
              ))}
            </div>
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => go(n - 1)}
              disabled={n <= 1}
              className="group absolute inset-y-0 left-0 hidden w-1/5 items-center justify-start pl-2 disabled:pointer-events-none disabled:opacity-0 sm:flex"
            >
              <span className="grid size-12 place-items-center rounded-full bg-midnight/70 text-paper opacity-0 shadow-lg ring-1 ring-white/15 backdrop-blur transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <ChevronLeft aria-hidden className="size-6" />
              </span>
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => go(n + 1)}
              disabled={n >= count}
              className="group absolute inset-y-0 right-0 hidden w-1/5 items-center justify-end pr-2 disabled:pointer-events-none disabled:opacity-0 sm:flex"
            >
              <span className="grid size-12 place-items-center rounded-full bg-midnight/70 text-paper opacity-0 shadow-lg ring-1 ring-white/15 backdrop-blur transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <ChevronRight aria-hidden className="size-6" />
              </span>
            </button>
          </>
        )}
      </div>

      <div className={cn("flex items-center gap-1 px-1.5 py-1", dark ? "text-paper" : "border-t border-navy/10 bg-white")}>
        <Btn label="Previous slide" onClick={() => go(n - 1)} disabled={!count || n <= 1} dark={dark}>
          <ChevronLeft aria-hidden className="size-5" />
        </Btn>
        <p aria-live="polite" className={cn("min-w-[5.5rem] text-center font-ui text-sm tabular-nums", dark ? "text-paper/85" : "text-slate-700")}>
          {count ? (
            <>
              Slide <span className="font-semibold">{n}</span> of {count}
            </>
          ) : (
            "Slides"
          )}
        </p>
        <Btn label="Next slide" onClick={() => go(n + 1)} disabled={!count || n >= count} dark={dark}>
          <ChevronRight aria-hidden className="size-5" />
        </Btn>
        <span className="flex-1" />
        {canFull && <FullButton full={full} setFull={setFull} dark={dark} />}
      </div>

      {doc && count > 1 && (
        <ol
          ref={strip}
          aria-label="All slides"
          className={cn("flex gap-2 overflow-x-auto overscroll-x-contain px-3 pb-3 pt-1 [scrollbar-width:thin]", dark ? "" : "bg-white")}
        >
          {sizes.map((s, i) => {
            const on = i + 1 === n;
            return (
              <li key={i} data-n={i + 1} className="shrink-0">
                <button
                  type="button"
                  onClick={() => go(i + 1)}
                  aria-label={`Slide ${i + 1}`}
                  aria-current={on ? "true" : undefined}
                  className={cn(
                    "relative block overflow-hidden rounded-md ring-2 ring-offset-2 transition",
                    dark ? "ring-offset-midnight" : "ring-offset-white",
                    on ? "ring-gold" : "ring-transparent opacity-70 hover:opacity-100",
                  )}
                >
                  <PageCanvas doc={doc} n={i + 1} width={Math.round((s.w / s.h) * 60)} size={s} eager={false} />
                  <span className="absolute bottom-0.5 right-1 rounded bg-midnight/75 px-1 text-[0.6rem] font-semibold tabular-nums text-paper">{i + 1}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Posters (and slides sent as a picture)

const ZOOMS = [1, 1.5, 2, 3, 4, 6];

function Poster({ p, full, setFull, attempt, retry, canFull }: ViewProps) {
  const pdf = p.view === "pdf";
  const { doc, sizes, failed: pdfFailed } = usePdf(pdf ? p.key : null, attempt);
  const [img, setImg] = useState<{ url: string; size: Size } | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const box = useBox(scroller);
  const zoomRef = useRef(zoom);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    if (pdf) return;
    let gone = false;
    setImgFailed(false);
    fileLink(p.key, attempt > 0)
      .then((url) => {
        const im = new Image();
        im.onload = () => !gone && setImg({ url, size: { w: im.naturalWidth, h: im.naturalHeight } });
        im.onerror = () => !gone && setImgFailed(true);
        im.src = url;
      })
      .catch(() => !gone && setImgFailed(true));
    return () => {
      gone = true;
    };
  }, [pdf, p.key, attempt]);

  const pages: Size[] = pdf ? sizes : img ? [img.size] : [];
  const first = pages[0];
  // At 100% the whole first page fits the space; zooming scales from there.
  const PAD = 24;
  const fitW = first && box.w ? Math.min(box.w - PAD, box.h ? ((box.h - PAD) * first.w) / first.h : box.w) : 0;
  const width = Math.max(0, Math.floor(fitW * zoom));
  const failed = pdf ? pdfFailed : imgFailed;

  // Zoom around a point (or the middle), keeping it under the pointer.
  const zoomTo = useCallback(
    (next: number, at?: { x: number; y: number }) => {
      const el = scrollRef.current;
      const z = Math.min(Math.max(next, ZOOMS[0]!), ZOOMS[ZOOMS.length - 1]!);
      if (!el) return setZoom(z);
      const r = el.getBoundingClientRect();
      const px = at ? at.x - r.left : el.clientWidth / 2;
      const py = at ? at.y - r.top : el.clientHeight / 2;
      const cx = el.scrollLeft + px;
      const cy = el.scrollTop + py;
      setZoom((old) => {
        const k = z / old;
        requestAnimationFrame(() => {
          el.scrollLeft = cx * k - px;
          el.scrollTop = cy * k - py;
        });
        return z;
      });
    },
    [],
  );
  const step = (dir: 1 | -1) => {
    const i = ZOOMS.findIndex((z) => z >= zoom - 0.001);
    zoomTo(ZOOMS[Math.min(Math.max((i < 0 ? 0 : i) + dir, 0), ZOOMS.length - 1)]!);
  };

  // Ctrl/⌘ + wheel (and trackpad pinch) zooms; plain scrolling pans.
  useEffect(() => {
    const el = scroller;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomTo(zoomRef.current * Math.exp(-e.deltaY / 300), { x: e.clientX, y: e.clientY });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [scroller, zoomTo]);

  // Drag to pan with a mouse (touch already scrolls).
  const drag = useRef<{ x: number; y: number; l: number; t: number; moved: boolean } | null>(null);

  const dark = full;
  const label = `${p.fullName}'s ${p.kind === "oral" ? "slides" : "poster"}`;

  return (
    <div className={cn("flex min-h-0 flex-col", full && "flex-1")}>
      <div
        ref={(el) => {
          scrollRef.current = el;
          setScroller(el);
        }}
        role="region"
        aria-label={`${label}. Use the zoom buttons, or double-click to zoom in.`}
        tabIndex={0}
        className={cn(
          "relative overflow-auto overscroll-contain outline-none [scrollbar-width:thin]",
          full ? "min-h-0 flex-1" : "h-[min(82dvh,60rem)] bg-[radial-gradient(ellipse_at_top,#eef2f8,#dfe5ee)]",
          zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in",
        )}
        onDoubleClick={(e) => zoomTo(zoom > 1 ? 1 : 2.5, { x: e.clientX, y: e.clientY })}
        onPointerDown={(e) => {
          const el = scrollRef.current;
          if (e.pointerType !== "mouse" || !el) return;
          drag.current = { x: e.clientX, y: e.clientY, l: el.scrollLeft, t: el.scrollTop, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          const el = scrollRef.current;
          if (!d || !el) return;
          el.scrollLeft = d.l - (e.clientX - d.x);
          el.scrollTop = d.t - (e.clientY - d.y);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerLeave={() => (drag.current = null)}
      >
        {failed ? (
          <Failed noun={p.kind === "oral" ? "slides" : "poster"} onRetry={retry} dark={dark} />
        ) : !first || !width ? (
          <Loading dark={dark} />
        ) : (
          <div className="flex min-h-full w-max min-w-full flex-col items-center justify-center gap-4 p-3">
            {pdf && doc
              ? pages.map((s, i) => (
                  <PageCanvas
                    key={i}
                    doc={doc}
                    n={i + 1}
                    width={Math.floor((width * s.w) / first.w)}
                    size={s}
                    eager={i === 0}
                    className="shadow-[0_24px_60px_-24px_rgba(15,27,46,0.55)] ring-1 ring-navy/10"
                  />
                ))
              : img && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={img.url}
                    alt={label}
                    draggable={false}
                    className="block max-w-none bg-white shadow-[0_24px_60px_-24px_rgba(15,27,46,0.55)] ring-1 ring-navy/10"
                    style={{ width }}
                  />
                )}
          </div>
        )}
      </div>

      <div className={cn("flex items-center gap-1 px-1.5 py-1", dark ? "text-paper" : "border-t border-navy/10 bg-white")}>
        <Btn label="Zoom out" onClick={() => step(-1)} disabled={zoom <= ZOOMS[0]! + 0.001} dark={dark}>
          <Minus aria-hidden className="size-4" />
        </Btn>
        <span className={cn("w-12 text-center font-ui text-xs tabular-nums", dark ? "text-paper/80" : "text-slate-700")}>{Math.round(zoom * 100)}%</span>
        <Btn label="Zoom in" onClick={() => step(1)} disabled={zoom >= ZOOMS[ZOOMS.length - 1]! - 0.001} dark={dark}>
          <Plus aria-hidden className="size-4" />
        </Btn>
        <Btn label="Fit to screen" onClick={() => zoomTo(1)} disabled={zoom === 1} dark={dark}>
          <ScanSearch aria-hidden className="size-4" />
        </Btn>
        <p className={cn("hidden flex-1 truncate px-2 text-xs sm:block", dark ? "text-paper/60" : "text-slate")}>Double-click to zoom in, then drag to move around.</p>
        <span className="flex-1 sm:hidden" />
        {canFull && <FullButton full={full} setFull={setFull} dark={dark} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// PowerPoint

function Office({ p, full, setFull, attempt, retry, canFull }: ViewProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    setFailed(false);
    fileLink(p.key, attempt > 0).then(
      (u) => !gone && setUrl(u),
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [p.key, attempt]);
  const dark = full;
  return (
    <div className={cn("flex min-h-0 flex-col", full && "flex-1")}>
      <div className={cn("relative", full ? "min-h-0 flex-1" : "aspect-[16/10] max-h-[80dvh] w-full bg-white")}>
        {failed ? (
          <Failed noun="slides" onRetry={retry} dark={dark} />
        ) : !url ? (
          <Loading dark={dark} />
        ) : (
          <iframe
            title={`${p.fullName}'s ${p.kind === "oral" ? "slides" : "poster"}`}
            src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`}
            className="absolute inset-0 size-full border-0 bg-white"
            allowFullScreen
          />
        )}
      </div>
      <div className={cn("flex items-center gap-1 px-1.5 py-1", dark ? "text-paper" : "border-t border-navy/10 bg-white")}>
        <p className={cn("flex-1 px-2 text-xs", dark ? "text-paper/60" : "text-slate")}>PowerPoint file, shown with Microsoft&apos;s viewer. Use its arrows to move between slides.</p>
        {canFull && <FullButton full={full} setFull={setFull} dark={dark} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

type ViewProps = { p: Presentation; full: boolean; setFull: (v: boolean) => void; attempt: number; retry: () => void; canFull: boolean };

function FullButton({ full, setFull, dark }: { full: boolean; setFull: (v: boolean) => void; dark: boolean }) {
  return (
    <Btn label={full ? "Exit full screen" : "Full screen"} onClick={() => setFull(!full)} dark={dark}>
      {full ? <Minimize2 aria-hidden className="size-4" /> : <Maximize2 aria-hidden className="size-4" />}
    </Btn>
  );
}

/**
 * `fill`: the viewer fills its parent on a dark background (the reader on the
 * Presenters page), with no full-screen button of its own.
 */
export function PresentationViewer({ p, fill = false }: { p: Presentation; fill?: boolean }) {
  const [fullState, setFull] = useState(false);
  const full = fill || fullState;
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  const root = useRef<HTMLDivElement>(null);

  // Full screen covers the page (it works the same on iPhones, which don't
  // let a page element go truly full screen). Escape closes it.
  useEffect(() => {
    if (!fullState) return;
    const release = lockScroll();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    document.addEventListener("keydown", onKey);
    root.current?.focus();
    return () => {
      release();
      document.removeEventListener("keydown", onKey);
    };
  }, [fullState]);

  const deck = p.kind === "oral" && p.view === "pdf";
  const props: ViewProps = { p, full, setFull, attempt, retry, canFull: !fill };
  return (
    <div
      ref={root}
      tabIndex={-1}
      role={fullState ? "dialog" : "group"}
      aria-modal={fullState || undefined}
      aria-label={`${p.fullName}'s ${p.kind === "oral" ? "slides" : "poster"}`}
      className={cn(
        "outline-none",
        fill
          ? "flex min-h-0 flex-1 flex-col"
          : fullState
            ? "fixed inset-0 z-[90] flex flex-col bg-midnight pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]"
            : "overflow-hidden rounded-2xl border border-navy/10 bg-white shadow-[0_1px_2px_rgba(15,27,46,0.06),0_24px_60px_-30px_rgba(15,27,46,0.45)]",
      )}
    >
      {fullState && (
        <p className="truncate px-4 pb-1 pt-3 text-center text-sm text-paper/70">
          <span className="font-semibold text-paper">{p.title ?? (p.kind === "oral" ? "Slides" : "Poster")}</span> · {p.fullName}
        </p>
      )}
      {p.view === "office" ? <Office {...props} /> : deck ? <Deck {...props} /> : <Poster {...props} />}
    </div>
  );
}
