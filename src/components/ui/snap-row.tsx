"use client";
import { Children, useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * A row of cards that scrolls sideways with snap points, so a long list takes
 * one screen's height instead of many. Swipe on phones; arrows and dots on
 * larger screens. Cards stay in the tab order and are read in sequence.
 *
 * On touch screens the row handles the swipe itself (touch-action: pan-y), so a
 * gesture is either a sideways swipe through the cards or a scroll down the
 * page, never both: the page can't drift up and down while you swipe. A swipe
 * moves one card at a time, and a quick flick counts even if it is short.
 */
export function SnapRow({
  children,
  label,
  itemClassName = "w-[82%] sm:w-[46%] lg:w-[31%]",
  tone = "light",
  className,
  bleed = true,
}: {
  children: ReactNode;
  label: string;
  /** Width of each card, as Tailwind classes. */
  itemClassName?: string;
  tone?: "light" | "dark";
  className?: string;
  /** Let the row run to the screen edge on phones. */
  bleed?: boolean;
}) {
  const items = Children.toArray(children);
  const ref = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  const [edges, setEdges] = useState({ start: true, end: items.length <= 1 });
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ id: number; x: number; left: number; from: number; lastX: number; lastT: number; v: number; moved: boolean } | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const kids = Array.from(el.children) as HTMLElement[];
    const left = el.scrollLeft;
    let best = 0;
    let dist = Infinity;
    kids.forEach((k, i) => {
      const d = Math.abs(k.offsetLeft - el.offsetLeft - left - parseFloat(getComputedStyle(el).paddingLeft || "0"));
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    setAt(best);
    setEdges({ start: left <= 4, end: left + el.clientWidth >= el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el) return;
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const go = (i: number) => {
    const el = ref.current;
    const kid = el?.children[Math.max(0, Math.min(items.length - 1, i))] as HTMLElement | undefined;
    if (!el || !kid) return;
    const pad = parseFloat(getComputedStyle(el).paddingLeft || "0");
    el.scrollTo({ left: kid.offsetLeft - el.offsetLeft - pad, behavior: "smooth" });
  };

  // Touch swipes, one card per swipe. The browser keeps vertical page scrolling
  // (pan-y); a gesture that starts sideways is ours until the finger lifts.
  const onPointerDown = (e: PointerEvent<HTMLUListElement>) => {
    const el = ref.current;
    if (e.pointerType !== "touch" || !el || drag.current) return;
    clearTimeout(settle.current);
    drag.current = { id: e.pointerId, x: e.clientX, left: el.scrollLeft, from: at, lastX: e.clientX, lastT: e.timeStamp, v: 0, moved: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLUListElement>) => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(dx) < 6) return;
      d.moved = true;
      setDragging(true);
    }
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.v = 0.7 * ((e.clientX - d.lastX) / dt) + 0.3 * d.v;
    d.lastX = e.clientX;
    d.lastT = e.timeStamp;
    // A little resistance past the first and last card.
    const max = el.scrollWidth - el.clientWidth;
    const want = d.left - dx;
    el.scrollLeft = want < 0 ? want / 3 : want > max ? max + (want - max) / 3 : want;
  };
  const endDrag = (e: PointerEvent<HTMLUListElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (!d.moved) return;
    const dx = e.type === "pointercancel" ? 0 : e.clientX - d.x;
    const step = dx < -32 || d.v < -0.3 ? 1 : dx > 32 || d.v > 0.3 ? -1 : 0;
    go(d.from + step);
    // Snapping stays off until the glide to the card has finished.
    settle.current = setTimeout(() => setDragging(false), 450);
  };
  // A swipe that ends on a button isn't a tap on it.
  const onClickCapture = (e: MouseEvent) => {
    if (!dragging) return;
    e.preventDefault();
    e.stopPropagation();
  };
  useEffect(() => () => clearTimeout(settle.current), []);

  const dark = tone === "dark";
  const arrow = cn(
    "tap grid size-10 place-items-center rounded-full border transition-opacity disabled:pointer-events-none disabled:opacity-30",
    dark ? "border-white/20 text-paper hover:bg-white/10" : "border-navy/15 bg-white text-ink hover:border-navy/40",
  );

  return (
    <div className={cn("relative", className)} role="region" aria-roledescription="carousel" aria-label={label}>
      <ul
        ref={ref}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        className={cn(
          "snap-row flex touch-pan-y gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain pb-1 sm:gap-4",
          dragging ? "snap-none" : "snap-x snap-mandatory",
          bleed && "-mx-5 scroll-px-5 px-5 sm:mx-0 sm:scroll-px-0 sm:px-0",
        )}
      >
        {items.map((child, i) => (
          <li key={i} className={cn("shrink-0 snap-start", itemClassName)}>
            {child}
          </li>
        ))}
      </ul>
      {items.length > 1 && !(edges.start && edges.end) && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" aria-hidden>
            {items.map((_, i) => (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                onClick={() => go(i)}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-300",
                  i === at ? "w-6 bg-[var(--snap-dot,currentColor)]" : "w-1.5",
                  i !== at && (dark ? "bg-white/25" : "bg-navy/20"),
                  i === at && (dark ? "text-gold-300" : "text-navy"),
                )}
              />
            ))}
          </div>
          <div className="hidden gap-2 sm:flex">
            <button type="button" className={arrow} onClick={() => go(at - 1)} disabled={edges.start} aria-label="Previous">
              <ChevronLeft aria-hidden className="size-4" />
            </button>
            <button type="button" className={arrow} onClick={() => go(at + 1)} disabled={edges.end} aria-label="Next">
              <ChevronRight aria-hidden className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
