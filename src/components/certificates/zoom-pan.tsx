"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { certificateArtUrl, type ArtSource } from "./load-art";

export interface ZoomPanHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
}

/** The sheet, in millimetres. */
const SHEET = { w: 297, h: 210 };

/**
 * The flat certificate, as closely as the 3D one: scroll or pinch to zoom
 * towards the pointer, drag to look around, double-click (or double-tap) to
 * zoom in and back out, and + / - / 0 and the arrow keys.
 *
 * It never scales up a picture of the whole sheet. That made a layer five
 * times the size of the screen, which browsers (Safari above all, and in
 * full screen especially) stop drawing past a size limit, so parts of the
 * certificate went missing. Instead an <svg> a little larger than the view
 * shows only the part in view, through its viewBox, drawn sharp at the
 * zoom it's at. While a finger or the wheel is moving, that same small
 * layer is moved and scaled (fast, on the graphics card); a moment after
 * it stops, the view is redrawn exactly. While it isn't zoomed, a vertical
 * swipe still scrolls the page.
 */
export function ZoomPan({
  serial,
  source = "owner",
  label,
  max = 5,
  onControls,
  onZoom,
  className,
}: {
  serial: string;
  source?: ArtSource;
  label: string;
  max?: number;
  onControls?: (c: ZoomPanHandle | null) => void;
  onZoom?: (zoom: number) => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const controls = useRef(onControls);
  const zoomed = useRef(onZoom);
  useEffect(() => {
    controls.current = onControls;
    zoomed.current = onZoom;
  });

  useEffect(() => {
    let live = true;
    certificateArtUrl(serial, "colour", source).then(
      (u) => live && setSrc(u),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [serial, source]);

  useEffect(() => {
    const el = box.current;
    const pic = svg.current;
    if (!el || !pic || !src) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // Where the sheet is: zoom, and its centre's offset from the view's centre (px).
    const v = { z: 1, x: 0, y: 0 };
    // What the <svg> was last drawn for.
    const c = { z: 1, x: 0, y: 0 };
    // How much bigger than the view the drawn layer is, so a pan doesn't
    // show an empty edge before it's redrawn.
    const M = 1.5;
    let lastZ = 1;
    let settle = 0;
    let drawnAt = 0;

    const size = () => {
      const bw = el.clientWidth;
      const bh = el.clientHeight;
      const pad = bw < 640 ? 16 : 32;
      // Millimetres to pixels at 100%: the whole sheet fits inside the padding.
      const s0 = Math.max(
        0.01,
        Math.min((bw - 2 * pad) / SHEET.w, (bh - 2 * pad) / SHEET.h),
      );
      return { bw, bh, s0 };
    };

    /** Keeps the sheet covering the view when zoomed, and centred when not. */
    const clamp = () => {
      const { bw, bh, s0 } = size();
      const mx = Math.max(0, (SHEET.w * s0 * v.z - bw) / 2);
      const my = Math.max(0, (SHEET.h * s0 * v.z - bh) / 2);
      v.x = Math.max(-mx, Math.min(mx, v.x));
      v.y = Math.max(-my, Math.min(my, v.y));
    };

    /** Redraws exactly what's in view, at the zoom it's at. */
    const commit = () => {
      const { bw, bh, s0 } = size();
      const W = bw * M;
      const H = bh * M;
      const k = s0 * v.z; // px per mm
      // The sheet's top-left, in the layer's pixels.
      const left = (W - SHEET.w * k) / 2 + v.x;
      const top = (H - SHEET.h * k) / 2 + v.y;
      pic.setAttribute("width", String(W));
      pic.setAttribute("height", String(H));
      pic.setAttribute("viewBox", `${-left / k} ${-top / k} ${W / k} ${H / k}`);
      pic.style.left = `${(bw - W) / 2}px`;
      pic.style.top = `${(bh - H) / 2}px`;
      pic.style.transition = "";
      pic.style.transform = "";
      c.z = v.z;
      c.x = v.x;
      c.y = v.y;
      drawnAt = performance.now();
    };

    /** Moves the drawn layer to where the sheet is now, until it's redrawn. */
    const apply = (animate = false) => {
      clamp();
      const { bw, bh } = size();
      const r = v.z / c.z;
      // Scale about the sheet's centre as it was drawn.
      pic.style.transformOrigin = `${(bw * M) / 2 + c.x}px ${(bh * M) / 2 + c.y}px`;
      pic.style.transition =
        animate && !reduced ? "transform 220ms cubic-bezier(.2,.7,.2,1)" : "";
      pic.style.transform = `translate(${v.x - c.x}px, ${v.y - c.y}px) scale(${r})`;
      el.style.touchAction = v.z > 1.001 ? "none" : "pan-y";
      el.style.cursor = v.z > 1.001 ? "grab" : "zoom-in";
      if (Math.abs(v.z - lastZ) > 0.001) {
        lastZ = v.z;
        zoomed.current?.(v.z);
      }
      window.clearTimeout(settle);
      // A long drag or pinch is redrawn as it goes, a few times a second, so
      // it never runs past the edge of what was drawn.
      if (!animate && performance.now() - drawnAt > 220) commit();
      else settle = window.setTimeout(commit, animate && !reduced ? 240 : 140);
    };

    /** Zooms by a factor towards a point given relative to the view's centre. */
    const zoomAt = (
      factor: number,
      px: number,
      py: number,
      animate = false,
    ) => {
      const next = Math.max(1, Math.min(max, v.z * factor));
      if (next === v.z) return;
      const k = next / v.z;
      v.x = px - (px - v.x) * k;
      v.y = py - (py - v.y) * k;
      v.z = next;
      apply(animate);
    };
    const local = (cx: number, cy: number) => {
      const r = el.getBoundingClientRect();
      return { x: cx - r.left - r.width / 2, y: cy - r.top - r.height / 2 };
    };

    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e.clientX, e.clientY);
      // Trackpad pinches arrive as wheel events with ctrlKey and small deltas.
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(Math.exp(-d * (e.ctrlKey ? 0.01 : 0.0022)), p.x, p.y);
    };

    const pts = new Map<number, { x: number; y: number }>();
    let pinch: { d: number; mx: number; my: number } | null = null;
    let lastTap = 0;
    let moved = 0;
    const spread = () => {
      const [a, b] = [...pts.values()];
      return {
        d: Math.hypot(a.x - b.x, a.y - b.y),
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2,
      };
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) moved = 0;
      if (pts.size === 2) pinch = spread();
      if (v.z > 1.001 || pts.size === 2) {
        el.setPointerCapture?.(e.pointerId);
        el.style.cursor = "grabbing";
      }
    };
    const move = (e: PointerEvent) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      const now = { x: e.clientX, y: e.clientY };
      pts.set(e.pointerId, now);
      if (pts.size === 2 && pinch) {
        const s = spread();
        const p = local(s.mx, s.my);
        v.x += s.mx - pinch.mx;
        v.y += s.my - pinch.my;
        const f = s.d / Math.max(1, pinch.d);
        pinch = s;
        moved += 10;
        if (f !== 1) zoomAt(f, p.x, p.y);
        else apply();
      } else if (pts.size === 1 && v.z > 1.001) {
        v.x += now.x - prev.x;
        v.y += now.y - prev.y;
        moved += Math.abs(now.x - prev.x) + Math.abs(now.y - prev.y);
        apply();
      }
    };
    const toggle = (cx: number, cy: number) => {
      if (v.z > 1.001) {
        v.z = 1;
        v.x = 0;
        v.y = 0;
        apply(true);
      } else {
        const p = local(cx, cy);
        zoomAt(2.5, p.x, p.y, true);
      }
    };
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size < 2) pinch = null;
      if (pts.size === 0) el.style.cursor = v.z > 1.001 ? "grab" : "zoom-in";
      // Double-tap on touch screens (double-click is handled below for mice).
      if (
        e.type === "pointerup" &&
        e.pointerType !== "mouse" &&
        pts.size === 0 &&
        moved < 8
      ) {
        const t = performance.now();
        if (t - lastTap < 320) {
          toggle(e.clientX, e.clientY);
          lastTap = 0;
        } else lastTap = t;
      }
    };
    const dbl = (e: MouseEvent) => {
      e.preventDefault();
      toggle(e.clientX, e.clientY);
    };
    const PAN: Record<string, [number, number]> = {
      ArrowLeft: [40, 0],
      ArrowRight: [-40, 0],
      ArrowUp: [0, 40],
      ArrowDown: [0, -40],
    };
    const key = (e: KeyboardEvent) => {
      const pan = PAN[e.key];
      if (e.key === "+" || e.key === "=") zoomAt(1.5, 0, 0, true);
      else if (e.key === "-" || e.key === "_") zoomAt(1 / 1.5, 0, 0, true);
      else if (e.key === "0") toggle(0, 0);
      else if (pan && v.z > 1.001) {
        v.x += pan[0];
        v.y += pan[1];
        apply(true);
      } else return;
      e.preventDefault();
    };
    // Entering or leaving full screen, or turning the phone: keep the same
    // spot in view, then redraw for the new size straight away.
    const resize = new ResizeObserver(() => {
      clamp();
      commit();
    });
    resize.observe(el);

    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("dblclick", dbl);
    el.addEventListener("keydown", key);
    commit();
    el.style.touchAction = "pan-y";
    el.style.cursor = "zoom-in";
    zoomed.current?.(1);
    controls.current?.({
      zoomIn: () => zoomAt(1.5, 0, 0, true),
      zoomOut: () => zoomAt(1 / 1.5, 0, 0, true),
      reset: () => toggle(0, 0),
    });
    return () => {
      window.clearTimeout(settle);
      controls.current?.(null);
      resize.disconnect();
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("dblclick", dbl);
      el.removeEventListener("keydown", key);
    };
  }, [max, src]);

  if (failed)
    return (
      <div
        className={cn(
          "absolute inset-0 grid place-items-center p-6 text-center text-sm text-paper/80",
          className,
        )}
      >
        {source === "verify"
          ? "Couldn't load the certificate. The details above still confirm it."
          : "Couldn't load the preview. The PDF still works."}
      </div>
    );

  return (
    <div
      ref={box}
      tabIndex={0}
      aria-label="Zoomable picture of the certificate. Use plus and minus to zoom, arrow keys to look around."
      onContextMenu={
        source === "verify" ? (e) => e.preventDefault() : undefined
      }
      className={cn(
        "absolute inset-0 select-none overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-paper/40",
        className,
      )}
    >
      {src ? (
        <svg
          ref={svg}
          role="img"
          aria-label={label}
          className="absolute max-w-none drop-shadow-[0_24px_32px_rgba(0,0,0,0.5)]"
          style={{ willChange: "transform" }}
        >
          <image
            href={src}
            x={0}
            y={0}
            width={SHEET.w}
            height={SHEET.h}
            preserveAspectRatio="none"
          />
        </svg>
      ) : (
        <div
          aria-hidden
          className="absolute inset-0 grid place-items-center p-4 sm:p-8"
        >
          <div className="aspect-[297/210] max-h-full w-full animate-pulse rounded-[3px] bg-white/10" />
        </div>
      )}
    </div>
  );
}
