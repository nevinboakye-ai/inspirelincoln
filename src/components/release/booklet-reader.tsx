"use client";

import {
  BookOpen,
  Box,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  Maximize2,
  Minimize2,
  RotateCcw,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useScrollLock } from "@/lib/scroll-lock";
import { trackContent } from "@/lib/metrics/track";
import type { BookletManifest, Flipbook, FlipbookState, Mode } from "./flipbook-engine";

const MB = (b: number) => `${(b / 1e6).toFixed(b > 1e7 ? 0 : 1)} MB`;

/** The page from the link (#page=12), from 0. */
function pageFromHash(pages: number) {
  const m = /page=(\d+)/.exec(window.location.hash);
  if (!m) return 0;
  return Math.max(0, Math.min(pages - 1, Number(m[1]) - 1));
}

function webglWorks() {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") ?? c.getContext("webgl");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function pageLabel(pages: number[], total: number) {
  if (!pages.length) return "";
  const nums = pages.map((p) => p + 1);
  if (nums[0] === 1) return `Cover`;
  if (nums[0] === total && nums.length === 1) return `Back cover`;
  return nums.length === 2 ? `Pages ${nums[0]}–${nums[1]}` : `Page ${nums[0]}`;
}

/** One page's thumbnail, cut from the contact sheet. */
function Thumb({ m, page, className }: { m: BookletManifest; page: number; className?: string }) {
  const { w, h, cols } = m.thumb;
  const rows = Math.ceil(m.pages / cols);
  const style: CSSProperties = {
    backgroundImage: `url(${m.base}/thumbs.webp)`,
    backgroundSize: `${cols * 100}% ${rows * 100}%`,
    backgroundPosition: `${((page % cols) / (cols - 1)) * 100}% ${(Math.floor(page / cols) / Math.max(1, rows - 1)) * 100}%`,
    aspectRatio: `${w} / ${h}`,
  };
  return <span aria-hidden className={cn("block bg-paper-200 bg-no-repeat", className)} style={style} />;
}

/**
 * The post-conference booklet as a book to read: a 3D flip book where WebGL
 * works, and plain pages where it doesn't. Turn with a drag, a tap, the
 * arrows or the keyboard; zoom to read the small print; switch to 3D to turn
 * the whole book in your hands.
 */
export function BookletReader({ manifest: m }: { manifest: BookletManifest }) {
  const shell = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const book = useRef<Flipbook | null>(null);
  const [state, setState] = useState<FlipbookState>({ pages: [0], zoom: 1, mode: "read", single: false, atStart: true, atEnd: false });
  const [phase, setPhase] = useState<"loading" | "ready" | "flat">("loading");
  const [panel, setPanel] = useState<"pages" | "text" | null>(null);
  const [full, setFull] = useState(false);
  const [canFull, setCanFull] = useState(false);
  const [hint, setHint] = useState(false);
  // Pages in view when drawn flat (no WebGL).
  const [flatPage, setFlatPage] = useState(0);
  const [wide, setWide] = useState(true);
  // The page the link asked for, read once (effects run twice in development).
  const startPage = useRef<number | null>(null);

  useScrollLock(panel !== null);

  // ---- Start the book ----------------------------------------------------------------
  useEffect(() => {
    const host = stage.current;
    if (!host) return;
    setCanFull(Boolean(document.fullscreenEnabled));
    let gone = false;
    let fb: Flipbook | null = null;
    startPage.current ??= pageFromHash(m.pages);
    const start = startPage.current;
    setFlatPage(start % 2 === 1 || start === 0 ? start : start - 1);
    // No WebGL: flat pages, without downloading the 3D code at all.
    if (!webglWorks()) {
      setPhase("flat");
      return;
    }
    import("./flipbook-engine")
      .then(({ Flipbook }) => {
        if (gone) return;
        try {
          fb = new Flipbook(host, m, {
            startPage: start,
            onState: (s) => setState(s),
            onReady: () => {
              if (gone) return;
              setPhase("ready");
              try {
                if (!localStorage.getItem("il-booklet-hint")) setHint(true);
              } catch {}
            },
          });
          book.current = fb;
          if (process.env.NODE_ENV !== "production") (window as unknown as { __flipbook?: Flipbook }).__flipbook = fb;
        } catch {
          setPhase("flat");
        }
      })
      .catch(() => !gone && setPhase("flat"));
    return () => {
      gone = true;
      fb?.dispose();
      book.current = null;
    };
  }, [m]);

  // The flat pages go one or two at a time, like the book.
  useEffect(() => {
    const el = stage.current;
    if (!el || phase !== "flat") return;
    const ro = new ResizeObserver(() => setWide(el.clientWidth / Math.max(1, el.clientHeight) >= 1.05));
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);

  const flatPages = (() => {
    if (!wide || flatPage === 0 || flatPage === m.pages - 1) return [flatPage];
    const left = flatPage % 2 === 1 ? flatPage : flatPage - 1;
    return left + 1 < m.pages ? [left, left + 1] : [left];
  })();
  const pages = phase === "flat" ? flatPages : state.pages;

  // Counted for Release metrics: opening the booklet, and each page the first
  // time it's in view, to see how far people read.
  const seen = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (phase === "loading") return;
    if (!seen.current) {
      seen.current = new Set();
      trackContent({ item: "booklet", action: "view" });
    }
    for (const p of pages) {
      if (seen.current.has(p)) continue;
      seen.current.add(p);
      trackContent({ item: "booklet", action: "page", page: p + 1 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages.join(","), phase]);

  // Keep the link pointing at the page in view, so it can be shared.
  const label = pageLabel(pages, m.pages);
  useEffect(() => {
    if (phase === "loading") return;
    const first = pages[0] ?? 0;
    const hash = first > 0 ? `#page=${first + 1}` : "";
    if (window.location.hash !== hash) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages.join(","), phase]);

  const dismissHint = useCallback(() => {
    setHint(false);
    try {
      localStorage.setItem("il-booklet-hint", "1");
    } catch {}
  }, []);

  const next = useCallback(() => {
    dismissHint();
    if (book.current) return book.current.next();
    setFlatPage(Math.min(m.pages - 1, flatPages[flatPages.length - 1] + 1));
  }, [dismissHint, flatPages, m.pages]);
  const prev = useCallback(() => {
    dismissHint();
    if (book.current) return book.current.prev();
    setFlatPage(Math.max(0, flatPages[0] - 1));
  }, [dismissHint, flatPages]);
  const goTo = useCallback((p: number) => {
    setPanel(null);
    if (book.current) book.current.goTo(p);
    else setFlatPage(p);
  }, []);
  const setMode = (mode: Mode) => {
    dismissHint();
    book.current?.setMode(mode);
  };

  // ---- Fullscreen ---------------------------------------------------------------------
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === shell.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else shell.current?.requestFullscreen?.().catch(() => {});
  };

  // ---- Keyboard ------------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || panel) return;
      const a = document.activeElement;
      const inside = shell.current?.contains(a);
      // Only when they're on the book, or nothing else has focus.
      if (!inside && a && a !== document.body) return;
      if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) return;
      // Leave the page scroll alone unless the book is on screen.
      const r = shell.current?.getBoundingClientRect();
      if (!inside && r && (r.bottom < 120 || r.top > window.innerHeight - 120)) return;
      const k = e.key;
      if (k === "ArrowRight" || k === "PageDown") next();
      else if (k === "ArrowLeft" || k === "PageUp") prev();
      else if (k === "Home") goTo(0);
      else if (k === "End") goTo(m.pages - 1);
      else if (k === "+" || k === "=") book.current?.zoomBy(1.4);
      else if (k === "-" || k === "_") book.current?.zoomBy(1 / 1.4);
      else if (k === "0") book.current?.resetView();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, goTo, panel, m.pages]);

  const mode = state.mode;
  const ready = phase === "ready";
  const atStart = phase === "flat" ? flatPages[0] === 0 : state.atStart && (!state.single || pages[0] === 0);
  const atEnd = phase === "flat" ? flatPages[flatPages.length - 1] >= m.pages - 1 : state.atEnd;
  // Through /release/download, so downloads are counted.
  const pdfHref = "/release/download";

  return (
    <section
      ref={shell}
      aria-label="The INSPIRE 2026 post-conference booklet"
      className={cn(
        "relative isolate flex flex-col overflow-hidden bg-midnight text-paper",
        "h-[calc(100svh-4.75rem-env(safe-area-inset-bottom))] min-h-[30rem] pt-[var(--header-h)] lg:h-svh lg:min-h-[36rem]",
        "[&:fullscreen]:h-screen [&:fullscreen]:pt-0",
      )}
    >
      {/* Backdrop: a soft pool of light the book sits in. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,#24406b_0%,#12233f_45%,#0c182c_80%)]" />
        <div className="quarter-lattice absolute inset-0 opacity-20" />
      </div>

      {/* Top bar */}
      <div className="relative z-10 flex items-center gap-2 px-3 py-2 sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="eyebrow hidden text-[0.62rem] text-cyan/80 sm:block">Post-conference booklet</p>
          <p className="truncate font-display text-lg leading-tight sm:text-xl" aria-hidden>
            {label}
            <span className="ml-2 font-ui text-sm text-paper/55">of {m.pages}</span>
          </p>
        </div>
        <ToolButton label="All pages and contents" onClick={() => setPanel("pages")}>
          <LayoutGrid className="size-[1.1rem]" />
        </ToolButton>
        <ToolButton label="Read the text on these pages" onClick={() => setPanel("text")} className="hidden sm:grid">
          <Type className="size-[1.1rem]" />
        </ToolButton>
        {phase !== "flat" && (
          <div role="group" aria-label="View" className="flex rounded-full border border-white/15 bg-white/[0.06] p-0.5">
            <ModeButton on={mode === "read"} onClick={() => setMode("read")} label="Read">
              <BookOpen className="size-4" />
            </ModeButton>
            <ModeButton on={mode === "3d"} onClick={() => setMode("3d")} label="3D">
              <Box className="size-4" />
            </ModeButton>
          </div>
        )}
        <a
          href={pdfHref}
          download={m.pdf.name}
          className="tap hidden min-h-10 items-center gap-2 rounded-full bg-gold px-4 font-ui text-sm font-semibold text-midnight hover:bg-gold-300 md:inline-flex"
        >
          <Download aria-hidden className="size-4" /> Download <span className="font-normal text-midnight/70">PDF, {MB(m.pdf.bytes)}</span>
        </a>
        <a href={pdfHref} download={m.pdf.name} aria-label={`Download the booklet (PDF, ${MB(m.pdf.bytes)})`} className="tap grid size-10 place-items-center rounded-full bg-gold text-midnight md:hidden">
          <Download aria-hidden className="size-[1.1rem]" />
        </a>
      </div>

      {/* The book */}
      <div className="relative min-h-0 flex-1">
        <div
          ref={stage}
          onPointerDown={hint ? dismissHint : undefined}
          className={cn("absolute inset-0 transition-opacity duration-500", phase === "loading" ? "opacity-0" : "opacity-100")}
        />

        {phase !== "flat" && (
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 grid place-items-center p-6 transition-opacity duration-500",
              phase === "loading" ? "opacity-100" : "opacity-0",
            )}
          >
            {/* The cover straight away, sharp, while the book gets ready; it fades out as the book fades in. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${m.base}/m/01.webp`}
              alt=""
              fetchPriority="high"
              className="h-auto max-h-[88%] w-auto max-w-[78%] rounded-[2px] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.6)]"
            />
          </div>
        )}

        {phase === "flat" && <FlatPages m={m} pages={flatPages} onNext={next} onPrev={prev} />}

        {/* Side arrows */}
        <ArrowButton side="left" disabled={atStart} onClick={prev} />
        <ArrowButton side="right" disabled={atEnd} onClick={next} />

        {hint && ready && (
          <button
            type="button"
            onClick={dismissHint}
            className="absolute inset-x-0 top-2 mx-auto flex w-fit max-w-[90%] items-center gap-2 rounded-full bg-midnight/85 px-4 py-2 text-sm text-paper/90 shadow-lg ring-1 ring-white/10 backdrop-blur"
          >
            <span>
              {mode === "3d"
                ? "Drag to turn the book. Tap a page to turn it."
                : "Drag a page corner, swipe or tap to turn. Pinch to zoom."}
            </span>
            <X aria-hidden className="size-4 shrink-0 opacity-70" />
            <span className="sr-only">Dismiss</span>
          </button>
        )}
      </div>

      {/* Bottom bar */}
      {/* Leaves room on the left for the site owner's floating eye, which sat on the slider. */}
      <div className="relative z-10 flex items-center gap-2 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 sm:gap-3 sm:px-5 [:root[data-view-as-launcher]_&]:pl-[4.75rem] lg:[:root[data-view-as-launcher]_&]:pl-[5.5rem]">
        <Scrubber m={m} page={pages[0] ?? 0} onGo={goTo} />
        {phase !== "flat" && (
          <div className="flex items-center gap-1">
            <ToolButton label="Zoom out" onClick={() => book.current?.zoomBy(1 / 1.5)} disabled={state.zoom <= 1.001} className="hidden sm:grid">
              <ZoomOut className="size-[1.1rem]" />
            </ToolButton>
            <ToolButton label="Zoom in" onClick={() => book.current?.zoomBy(1.5)} disabled={state.zoom >= 3.99}>
              <ZoomIn className="size-[1.1rem]" />
            </ToolButton>
            {(state.zoom > 1.001 || mode === "3d") && (
              <ToolButton label="Reset the view" onClick={() => book.current?.resetView()}>
                <RotateCcw className="size-[1.1rem]" />
              </ToolButton>
            )}
          </div>
        )}
        {canFull && (
          <ToolButton label={full ? "Leave full screen" : "Full screen"} onClick={toggleFull}>
            {full ? <Minimize2 className="size-[1.1rem]" /> : <Maximize2 className="size-[1.1rem]" />}
          </ToolButton>
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {label}
      </p>

      {panel === "pages" && <PagesPanel m={m} current={pages} onGo={goTo} onClose={() => setPanel(null)} onText={() => setPanel("text")} />}
      {panel === "text" && <TextPanel m={m} pages={pages} onClose={() => setPanel(null)} />}
    </section>
  );
}

function ToolButton({ label, onClick, children, disabled, className }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "tap grid size-10 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.06] text-paper/85 hover:border-white/35 hover:text-paper disabled:pointer-events-none disabled:opacity-35",
        className,
      )}
    >
      {children}
    </button>
  );
}

function ModeButton({ on, onClick, label, children }: { on: boolean; onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex h-9 items-center gap-1.5 rounded-full px-3 font-ui text-sm font-semibold transition-colors",
        on ? "bg-paper text-midnight" : "text-paper/70 hover:text-paper",
      )}
    >
      <span aria-hidden>{children}</span>
      {label}
    </button>
  );
}

function ArrowButton({ side, disabled, onClick }: { side: "left" | "right"; disabled: boolean; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === "left" ? "Previous page" : "Next page"}
      className={cn(
        "tap absolute top-1/2 z-10 hidden size-12 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-midnight/60 text-paper shadow-lg backdrop-blur transition-opacity hover:bg-midnight/85 disabled:pointer-events-none disabled:opacity-0 sm:grid",
        side === "left" ? "left-3 lg:left-6" : "right-3 lg:right-6",
      )}
    >
      <Icon aria-hidden className="size-6" />
    </button>
  );
}

/** A slider to leaf quickly to any page. */
function Scrubber({ m, page, onGo }: { m: BookletManifest; page: number; onGo: (p: number) => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const shown = drag ?? page;
  const commit = (p: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      onGo(p);
      setDrag(null);
    }, 220);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const pct = (shown / (m.pages - 1)) * 100;
  return (
    <div className="relative flex min-w-0 flex-1 items-center gap-3">
      <span className="hidden w-12 shrink-0 text-right font-ui text-xs tabular-nums text-paper/60 sm:block">{shown + 1}</span>
      <div className="relative flex-1">
        {drag !== null && (
          <div className="pointer-events-none absolute bottom-7 -translate-x-1/2" style={{ left: `${pct}%` }}>
            <Thumb m={m} page={drag} className="w-16 rounded-[2px] shadow-xl ring-1 ring-white/20" />
            <p className="mt-1 text-center font-ui text-[0.7rem] text-paper/80">{drag + 1}</p>
          </div>
        )}
        <input
          type="range"
          min={0}
          max={m.pages - 1}
          step={1}
          value={shown}
          aria-label="Go to page"
          aria-valuetext={`Page ${shown + 1} of ${m.pages}`}
          onChange={(e) => {
            const p = Number(e.target.value);
            setDrag(p);
            commit(p);
          }}
          className="booklet-range block h-10 w-full cursor-pointer appearance-none bg-transparent"
          style={{ "--pct": `${pct}%` } as CSSProperties}
        />
      </div>
      <span className="hidden w-8 shrink-0 font-ui text-xs tabular-nums text-paper/45 sm:block">{m.pages}</span>
    </div>
  );
}

/** Without WebGL: the same pages, flat, one or two at a time. */
function FlatPages({ m, pages, onNext, onPrev }: { m: BookletManifest; pages: number[]; onNext: () => void; onPrev: () => void }) {
  const start = useRef<number | null>(null);
  return (
    <div
      className="absolute inset-0 flex items-center justify-center p-3 sm:p-8"
      onPointerDown={(e) => (start.current = e.clientX)}
      onPointerUp={(e) => {
        if (start.current === null) return;
        const dx = e.clientX - start.current;
        start.current = null;
        if (dx < -40) onNext();
        else if (dx > 40) onPrev();
      }}
      style={{ touchAction: "pan-y" }}
    >
      <div className="flex h-full max-h-full items-center justify-center shadow-[0_30px_60px_-20px_rgb(0_0_0/0.6)]">
        {pages.map((p) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={p}
            src={`${m.base}/m/${String(p + 1).padStart(2, "0")}.webp`}
            alt={`Page ${p + 1}`}
            className="h-auto max-h-full w-auto object-contain"
            style={{ maxWidth: pages.length === 2 ? "50%" : "100%" }}
          />
        ))}
      </div>
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && box.current) {
        const f = box.current.querySelectorAll<HTMLElement>("a, button, [tabindex='0']");
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      back?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="absolute inset-0 z-30 flex items-end justify-center bg-midnight/70 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88%] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl bg-[#101f38] text-paper shadow-2xl ring-1 ring-white/10 sm:max-h-[85%] sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
          <h2 className="font-display text-xl">{title}</h2>
          <button ref={close} type="button" onClick={onClose} aria-label="Close" className="grid size-10 place-items-center rounded-full border border-white/15 hover:border-white/35">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

function PagesPanel({ m, current, onGo, onClose, onText }: { m: BookletManifest; current: number[]; onGo: (p: number) => void; onClose: () => void; onText: () => void }) {
  return (
    <Sheet title="Contents" onClose={onClose}>
      <button type="button" onClick={onText} className="tap mb-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-paper px-4 font-ui text-sm font-semibold text-midnight sm:hidden">
        <Type aria-hidden className="size-4" /> Read this page as text
      </button>
      <ul className="flex flex-wrap gap-2">
        {m.contents.map((c) => (
          <li key={c.page}>
            <button
              type="button"
              onClick={() => onGo(c.page - 1)}
              className="tap inline-flex min-h-10 items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-3.5 text-sm hover:border-gold/60"
            >
              {c.title} <span className="font-ui text-xs text-paper/50">{c.page}</span>
            </button>
          </li>
        ))}
      </ul>
      <ul className="mt-5 grid grid-cols-4 gap-3 sm:grid-cols-6 md:grid-cols-8">
        {Array.from({ length: m.pages }, (_, p) => (
          <li key={p}>
            <button
              type="button"
              onClick={() => onGo(p)}
              aria-label={`Page ${p + 1}`}
              aria-current={current.includes(p) ? "page" : undefined}
              className={cn(
                "tap group block w-full rounded-[3px] p-1 text-center",
                current.includes(p) ? "bg-gold/25 ring-1 ring-gold" : "hover:bg-white/10",
              )}
            >
              <Thumb m={m} page={p} className="w-full rounded-[2px] shadow" />
              <span className="mt-1 block font-ui text-[0.7rem] text-paper/65">{p + 1}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

let textCache: Promise<string[]> | null = null;

function TextPanel({ m, pages, onClose }: { m: BookletManifest; pages: number[]; onClose: () => void }) {
  const [text, setText] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    textCache ??= fetch(`${m.base}/text.json`).then((r) => {
      if (!r.ok) throw new Error();
      return r.json();
    });
    textCache.then(setText, () => {
      textCache = null;
      setFailed(true);
    });
  }, [m.base]);
  return (
    <Sheet title={pageLabel(pages, m.pages)} onClose={onClose}>
      {failed ? (
        <p className="text-paper/75">The text couldn&apos;t be loaded. Try again, or download the PDF.</p>
      ) : !text ? (
        <p className="text-paper/60">Loading…</p>
      ) : (
        <div className="space-y-6">
          {pages.map((p) => (
            <article key={p}>
              <h3 className="eyebrow text-[0.65rem] text-gold">Page {p + 1}</h3>
              <div className="mt-2 whitespace-pre-line text-[0.95rem] leading-relaxed text-paper/85">{text[p]?.trim() || "No text on this page."}</div>
            </article>
          ))}
        </div>
      )}
    </Sheet>
  );
}
