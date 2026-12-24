"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface ZoomPanHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
}

/**
 * Lets the flat certificate be inspected as closely as the 3D one: scroll
 * or pinch to zoom towards the pointer, drag to look around, double-click
 * (or double-tap) to zoom in and back out, and + / - / 0 on the keyboard.
 *
 * The picture is moved with a transform, written straight to the element
 * rather than through React, so it keeps up with a finger. It's an SVG
 * image, so the browser redraws it sharp at each zoom once it settles.
 * While it isn't zoomed, a vertical swipe still scrolls the page.
 */
export function ZoomPan({
  children,
  max = 5,
  onControls,
  onZoom,
  className,
}: {
  children: ReactNode;
  max?: number;
  onControls?: (c: ZoomPanHandle | null) => void;
  onZoom?: (zoom: number) => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const controls = useRef(onControls);
  const zoomed = useRef(onZoom);
  useEffect(() => {
    controls.current = onControls;
    zoomed.current = onZoom;
  });

  useEffect(() => {
    const el = box.current;
    const pic = inner.current;
    if (!el || !pic) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const v = { z: 1, x: 0, y: 0 };
    let lastZ = 1;

    /** Keeps the picture covering the view when zoomed, and centred when not. */
    const clamp = () => {
      const bw = el.clientWidth;
      const bh = el.clientHeight;
      // The picture itself, centred in the full-size layer that moves.
      const art = (pic.firstElementChild as HTMLElement | null) ?? pic;
      const pw = art.offsetWidth * v.z;
      const ph = art.offsetHeight * v.z;
      const mx = Math.max(0, (pw - bw) / 2);
      const my = Math.max(0, (ph - bh) / 2);
      v.x = Math.max(-mx, Math.min(mx, v.x));
      v.y = Math.max(-my, Math.min(my, v.y));
    };
    const apply = (animate = false) => {
      clamp();
      pic.style.transition =
        animate && !reduced ? "transform 220ms cubic-bezier(.2,.7,.2,1)" : "";
      pic.style.transform = `translate3d(${v.x}px, ${v.y}px, 0) scale(${v.z})`;
      // At rest size a vertical swipe scrolls the page; zoomed in, it pans.
      el.style.touchAction = v.z > 1.001 ? "none" : "pan-y";
      el.style.cursor = v.z > 1.001 ? "grab" : "zoom-in";
      if (Math.abs(v.z - lastZ) > 0.001) {
        lastZ = v.z;
        zoomed.current?.(v.z);
      }
    };

    /** Zooms by a factor towards a point given relative to the box's centre. */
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
        zoomAt(s.d / Math.max(1, pinch.d), p.x, p.y);
        apply();
        pinch = s;
        moved += 10;
      } else if (pts.size === 1 && v.z > 1.001) {
        v.x += now.x - prev.x;
        v.y += now.y - prev.y;
        moved += Math.abs(now.x - prev.x) + Math.abs(now.y - prev.y);
        apply();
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
    const resize = new ResizeObserver(() => apply());
    resize.observe(el);

    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("dblclick", dbl);
    el.addEventListener("keydown", key);
    apply();
    zoomed.current?.(1);
    controls.current?.({
      zoomIn: () => zoomAt(1.5, 0, 0, true),
      zoomOut: () => zoomAt(1 / 1.5, 0, 0, true),
      reset: () => toggle(0, 0),
    });
    return () => {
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
  }, [max]);

  return (
    <div
      ref={box}
      tabIndex={0}
      aria-label="Zoomable picture of the certificate. Use plus and minus to zoom, arrow keys to look around."
      className={cn(
        "relative flex select-none items-center justify-center overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-paper/40",
        className,
      )}
    >
      <div
        ref={inner}
        className="flex h-full w-full origin-center items-center justify-center"
      >
        {children}
      </div>
    </div>
  );
}
