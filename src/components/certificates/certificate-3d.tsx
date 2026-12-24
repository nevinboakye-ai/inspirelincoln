"use client";

import { useEffect, useRef } from "react";
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  NoColorSpace,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  SRGBColorSpace,
  Scene,
  Vector3,
  WebGLRenderer,
  type Texture,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { certificateImage, type ArtSource } from "./load-art";

/** A4 landscape, in metres. */
const W = 0.297;
const H = 0.21;
/** Card stock, a little thicker than life so the edge catches the light. */
const DEPTH = 0.0011;

export type ViewerState = "loading" | "ready" | "failed";

export interface Certificate3DHandle {
  flip: () => void;
  reset: () => void;
  /** Zoom in or out a step, towards the middle of the view. */
  zoomIn: () => void;
  zoomOut: () => void;
}

/** How far in you can zoom: enough to read the microtext round the card. */
export const MAX_ZOOM = 5;

/**
 * The certificate as a sheet of card you can turn in your hands. Drag (or
 * swipe) to turn it; it carries on a little when you let go and settles back
 * towards you. The gold foil (the seal, rules and ribbon) is metal, so it
 * catches the light as it turns; the paper is matt with a slight sheen, and
 * the foil is pressed very slightly into the surface.
 *
 * Zoom with the wheel, a pinch, a double-click, the + and − keys or the
 * buttons, towards wherever you point; drag to look around once zoomed in.
 *
 * Draws only while something is moving, stops when it's off screen, and
 * keeps still for people who've asked for reduced motion.
 */
export function Certificate3D({
  serial,
  label,
  onState,
  onControls,
  onZoom,
  source = "owner",
}: {
  serial: string;
  /** The holder's own copy, or the check page's "Verified copy". */
  source?: ArtSource;
  /** Read out to screen readers. */
  label: string;
  onState?: (s: ViewerState) => void;
  /** Called with the turn-over and face-me controls once it's set up, and null when it goes. */
  onControls?: (c: Certificate3DHandle | null) => void;
  /** Called with the zoom level (1 is the whole sheet) when it changes. */
  onZoom?: (zoom: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const report = useRef(onState);
  const controls = useRef(onControls);
  const zoomed = useRef(onZoom);
  useEffect(() => {
    report.current = onState;
    controls.current = onControls;
    zoomed.current = onZoom;
  });

  useEffect(() => {
    const setState = (s: ViewerState) => report.current?.(s);
    setState("loading");
    zoomed.current?.(1);
    const el = host.current;
    if (!el) return;
    let disposed = false;
    const cleanups: (() => void)[] = [];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setState("failed");
      return;
    }
    // Phones have very dense screens; 1.5× looks the same there and draws far fewer pixels.
    const phone = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 700;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2));
    renderer.outputColorSpace = SRGBColorSpace;
    // Neutral tone mapping keeps the navy and gold true to the printed colours.
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setClearColor(0x000000, 0);
    const canvas = renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.touchAction = "pan-y";
    canvas.style.userSelect = "none";
    canvas.setAttribute("aria-hidden", "true");
    el.appendChild(canvas);
    cleanups.push(() => {
      renderer.dispose();
      canvas.remove();
    });

    const scene = new Scene();
    const pmrem = new PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.035).texture;
    room.dispose();
    pmrem.dispose();
    scene.environment = env;
    // Kept low: a bright room washes out the fine guilloche, microtext and
    // watermark. The key light does the work, so the print reads as it would on paper.
    scene.environmentIntensity = 0.26;
    cleanups.push(() => env.dispose());

    const camera = new PerspectiveCamera(26, 1, 0.01, 10);
    camera.position.set(0, 0, 0.62);

    // A key light that follows the pointer, so the foil glints where you look.
    const key = new DirectionalLight(0xfff6e8, 1.25);
    key.position.set(0.4, 0.5, 1);
    scene.add(key);
    const fill = new DirectionalLight(0xdbe8ff, 0.25);
    fill.position.set(-0.6, -0.3, 0.7);
    scene.add(fill);

    // A soft shadow under the sheet.
    const shadowTex = (() => {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 128;
      const g = c.getContext("2d")!;
      const grad = g.createRadialGradient(128, 64, 8, 128, 64, 120);
      grad.addColorStop(0, "rgba(10,20,40,0.42)");
      grad.addColorStop(0.6, "rgba(10,20,40,0.12)");
      grad.addColorStop(1, "rgba(10,20,40,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 128);
      return new CanvasTexture(c);
    })();
    const shadowMat = new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
    const shadow = new Mesh(new PlaneGeometry(W * 1.35, H * 0.55), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, -H / 2 - 0.035, 0);
    scene.add(shadow);

    const sheet = new Group();
    scene.add(sheet);

    // ---- Size ----------------------------------------------------------------
    const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
    // The camera distance that fits the whole sheet; zooming divides it.
    let baseZ = 0.62;
    // Zoom and pan: where the view is, and where it's easing to.
    const view = { z: 1, x: 0, y: 0 };
    const target = { z: 1, x: 0, y: 0 };
    let reportedZoom = 1;
    const placeCamera = () => camera.position.set(view.x, view.y, baseZ / view.z);
    const resize = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Fit the sheet, with room to turn, whatever the shape of the box.
      const fitH = (H * 1.42) / 2 / tanHalf;
      const fitW = (W * 1.32) / 2 / tanHalf / camera.aspect;
      baseZ = Math.max(fitH, fitW);
      placeCamera();
      camera.updateProjectionMatrix();
      wake();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    cleanups.push(() => ro.disconnect());

    // ---- Motion ------------------------------------------------------------------
    // yaw and pitch in radians; the sheet springs towards its rest pose.
    const rot = { yaw: -0.32, pitch: 0.1, vy: 0, vp: 0 };
    let rest = { yaw: 0, pitch: 0 };
    let dragging = false;
    let last = { x: 0, y: 0, t: 0 };
    const light = new Vector3(0.4, 0.5, 1);
    const lightTarget = light.clone();
    let visible = true;
    let running = false;
    let idleT = 0;
    let lastFrame = 0;
    let lastInput = performance.now();

    const frame = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, lastFrame ? (now - lastFrame) / 1000 : 1 / 60);
      lastFrame = now;
      let moving = false;

      // Ease the zoom and pan towards where they're headed.
      {
        const e = reduced.matches ? 1 : 1 - Math.exp(-dt * 14);
        view.z += (target.z - view.z) * e;
        view.x += (target.x - view.x) * e;
        view.y += (target.y - view.y) * e;
        if (Math.abs(target.z - view.z) > 1e-4 || Math.abs(target.x - view.x) + Math.abs(target.y - view.y) > 1e-6) moving = true;
        else Object.assign(view, target);
        placeCamera();
      }

      if (!dragging) {
        // Inertia, then a spring back to rest (the nearest face).
        const k = reduced.matches ? 60 : 9;
        const damp = reduced.matches ? 1 : 4.2;
        rot.vy += (rest.yaw - rot.yaw) * k * dt - rot.vy * damp * dt;
        rot.vp += (rest.pitch - rot.pitch) * k * dt - rot.vp * damp * dt;
        rot.yaw += rot.vy * dt;
        rot.pitch += rot.vp * dt;
        if (Math.abs(rot.vy) + Math.abs(rot.vp) + Math.abs(rest.yaw - rot.yaw) + Math.abs(rest.pitch - rot.pitch) > 0.0004) moving = true;
      } else moving = true;

      // A gentle breathing sway while nobody touches it, which fades out
      // after a while so it isn't drawing (and using battery) for ever.
      let swayY = 0;
      let swayP = 0;
      const idle = now - lastInput;
      if (!reduced.matches && !dragging && target.z < 1.02 && idle > 2500 && idle < 16000) {
        idleT += dt;
        const ramp = Math.min(1, (idle - 2500) / 2000) * Math.min(1, (16000 - idle) / 3000);
        swayY = Math.sin(idleT * 0.55) * 0.13 * ramp;
        swayP = Math.sin(idleT * 0.37 + 1.1) * 0.05 * ramp;
        moving = true;
      }

      sheet.rotation.set(rot.pitch + swayP, rot.yaw + swayY, 0, "YXZ");
      light.lerp(lightTarget, 1 - Math.exp(-dt * 6));
      if (light.distanceToSquared(lightTarget) > 1e-6) moving = true;
      key.position.copy(light);

      // The shadow narrows as the sheet turns side on.
      const facing = Math.abs(Math.cos(sheet.rotation.y));
      shadow.scale.set(0.35 + 0.65 * facing, 1, 1);
      shadowMat.opacity = 0.55 + 0.45 * facing;

      renderer.render(scene, camera);
      if (moving && visible && !document.hidden) requestAnimationFrame(frame);
      else {
        running = false;
        lastFrame = 0;
      }
    };
    function wake() {
      if (running || disposed || !visible) return;
      running = true;
      requestAnimationFrame(frame);
    }

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) wake();
    });
    io.observe(el);
    cleanups.push(() => io.disconnect());
    const onVis = () => !document.hidden && wake();
    document.addEventListener("visibilitychange", onVis);
    cleanups.push(() => document.removeEventListener("visibilitychange", onVis));
    const onMotion = () => wake();
    reduced.addEventListener("change", onMotion);
    cleanups.push(() => reduced.removeEventListener("change", onMotion));

    // Rest on whichever face is nearer: front (yaw 0) or back (yaw π).
    const settle = () => {
      const turns = Math.round(rot.yaw / Math.PI);
      rest = { yaw: turns * Math.PI, pitch: 0 };
    };

    const point = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      lightTarget.set(nx * 0.9, -ny * 0.7 + 0.15, 1).normalize();
    };
    // ---- Zoom ----------------------------------------------------------------------
    // Keeps the view over the sheet: the further in, the further you can look around.
    const clampPan = () => {
      const sx = (W / 2) * (1 - 1 / target.z) * 1.08;
      const sy = (H / 2) * (1 - 1 / target.z) * 1.12;
      target.x = Math.max(-sx, Math.min(sx, target.x));
      target.y = Math.max(-sy, Math.min(sy, target.y));
    };
    const tellZoom = () => {
      const z = Math.round(target.z * 100) / 100;
      if (z === reportedZoom) return;
      reportedZoom = z;
      canvas.style.touchAction = z > 1.01 ? "none" : "pan-y";
      canvas.style.cursor = z > 1.01 ? "move" : "grab";
      zoomed.current?.(z);
    };
    /** Zooms by `factor`, keeping the point under (nx, ny) (-1 to 1, up is +) where it is. */
    const zoomAt = (factor: number, nx = 0, ny = 0) => {
      const next = Math.max(1, Math.min(MAX_ZOOM, target.z * factor));
      if (next === target.z) return;
      const z0 = baseZ / target.z;
      const z1 = baseZ / next;
      const wx = target.x + nx * z0 * tanHalf * camera.aspect;
      const wy = target.y + ny * z0 * tanHalf;
      target.x = wx - nx * z1 * tanHalf * camera.aspect;
      target.y = wy - ny * z1 * tanHalf;
      target.z = next;
      if (next <= 1.001) {
        target.z = 1;
        target.x = 0;
        target.y = 0;
      }
      clampPan();
      // Zoomed in, the sheet turns to face you and holds still.
      if (target.z > 1) {
        rest = { yaw: Math.round(rot.yaw / Math.PI) * Math.PI, pitch: 0 };
        idleT = 0;
      }
      lastInput = performance.now();
      tellZoom();
      wake();
    };
    const ndc = (x: number, y: number) => {
      const r = canvas.getBoundingClientRect();
      return { nx: ((x - r.left) / r.width) * 2 - 1, ny: -(((y - r.top) / r.height) * 2 - 1) };
    };
    /** Moves the view by a drag of (dx, dy) pixels. */
    const panBy = (dx: number, dy: number) => {
      const perPx = (2 * (baseZ / target.z) * tanHalf) / Math.max(1, canvas.clientHeight);
      target.x -= dx * perPx;
      target.y += dy * perPx;
      clampPan();
      wake();
    };

    const touches = new Map<number, { x: number; y: number }>();
    let pinch: { dist: number; zoom: number; mid: { x: number; y: number } } | null = null;
    const pinchState = () => {
      const [a, b] = [...touches.values()];
      return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    };

    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvas.setPointerCapture(e.pointerId);
      lastInput = performance.now();
      idleT = 0;
      if (touches.size === 2) {
        // Two fingers: pinch to zoom, and move together to look around.
        const p = pinchState();
        pinch = { dist: p.dist, zoom: target.z, mid: p.mid };
        if (dragging) {
          dragging = false;
          settle();
        }
        wake();
        return;
      }
      if (touches.size > 2) return;
      dragging = true;
      last = { x: e.clientX, y: e.clientY, t: performance.now() };
      rot.vy = 0;
      rot.vp = 0;
      canvas.style.cursor = target.z > 1.01 ? "move" : "grabbing";
      wake();
    };
    const move = (e: PointerEvent) => {
      point(e);
      lastInput = performance.now();
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && touches.size === 2) {
        const p = pinchState();
        const at = ndc(p.mid.x, p.mid.y);
        zoomAt((pinch.zoom * p.dist) / pinch.dist / target.z, at.nx, at.ny);
        if (target.z > 1) panBy(p.mid.x - pinch.mid.x, p.mid.y - pinch.mid.y);
        pinch.mid = p.mid;
        e.preventDefault();
        return;
      }
      if (dragging) {
        const now = performance.now();
        const dx = e.clientX - last.x;
        const dy = e.clientY - last.y;
        if (target.z > 1.01) {
          // Zoomed in: drag to look around.
          panBy(dx, dy);
          last = { x: e.clientX, y: e.clientY, t: now };
          e.preventDefault();
          return;
        }
        const dt = Math.max(1, now - last.t) / 1000;
        const per = 3.2 / Math.max(320, canvas.clientWidth);
        rot.yaw += dx * per;
        rot.pitch = Math.max(-0.75, Math.min(0.75, rot.pitch + dy * per * 0.8));
        rot.vy = rot.vy * 0.6 + ((dx * per) / dt) * 0.4;
        rot.vp = rot.vp * 0.6 + ((dy * per * 0.8) / dt) * 0.4;
        last = { x: e.clientX, y: e.clientY, t: now };
        // Swiping up and down scrolls the page on phones unless the swipe is mostly sideways.
        if (e.pointerType !== "mouse" && Math.abs(dx) > Math.abs(dy)) e.preventDefault();
      }
      wake();
    };
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      if (pinch) {
        if (touches.size < 2) pinch = null;
        // Carry on with the finger that's left as a fresh drag.
        const left = [...touches.values()][0];
        if (left) {
          dragging = true;
          last = { x: left.x, y: left.y, t: performance.now() };
        }
        return;
      }
      if (!dragging) return;
      dragging = false;
      canvas.style.cursor = target.z > 1.01 ? "move" : "grab";
      // A flick turns it further, then it settles face on.
      if (!reduced.matches && target.z <= 1.01) rot.yaw += rot.vy * 0.18;
      settle();
      lastInput = performance.now();
      wake();
    };
    const leave = () => {
      lightTarget.set(0.4, 0.5, 1).normalize();
      wake();
    };
    // The wheel (or a trackpad pinch) zooms towards the pointer.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      const at = ndc(e.clientX, e.clientY);
      zoomAt(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0022)), at.nx, at.ny);
    };
    canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("wheel", wheel, { passive: false });
    // Double-click (or double-tap) zooms in there, or back out.
    const dbl = (e: MouseEvent) => {
      if (target.z > 1.01) zoomAt(1 / target.z);
      else {
        const at = ndc(e.clientX, e.clientY);
        rot.yaw = ((rot.yaw % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
        zoomAt(2.5, at.nx, at.ny);
      }
    };
    canvas.addEventListener("dblclick", dbl);
    cleanups.push(() => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("dblclick", dbl);
    });

    // Keyboard: arrows turn it (or look around, zoomed in), + and − zoom,
    // Home puts it back. The host element is focusable.
    const keyDown = (e: KeyboardEvent) => {
      const step = 0.35;
      if (e.key === "+" || e.key === "=") zoomAt(1.5);
      else if (e.key === "-" || e.key === "_") zoomAt(1 / 1.5);
      else if (e.key === "0") zoomAt(1 / target.z);
      else if (target.z > 1.01 && e.key.startsWith("Arrow")) {
        const d = 60;
        panBy(e.key === "ArrowLeft" ? d : e.key === "ArrowRight" ? -d : 0, e.key === "ArrowUp" ? d : e.key === "ArrowDown" ? -d : 0);
      } else if (e.key === "ArrowLeft") rot.yaw -= step;
      else if (e.key === "ArrowRight") rot.yaw += step;
      else if (e.key === "ArrowUp") rot.pitch = Math.max(-0.75, rot.pitch - step / 2);
      else if (e.key === "ArrowDown") rot.pitch = Math.min(0.75, rot.pitch + step / 2);
      else if (e.key === "Home" || e.key === "Escape") {
        rest = { yaw: 0, pitch: 0 };
        zoomAt(1 / target.z);
      } else return;
      e.preventDefault();
      lastInput = performance.now();
      if (e.key.startsWith("Arrow") && target.z <= 1.01) {
        rest = { yaw: Math.round(rot.yaw / Math.PI) * Math.PI, pitch: 0 };
        // Hold the tilt for a moment so you can see the light move.
        rot.vy = 0;
        rot.vp = 0;
      }
      wake();
    };
    el.addEventListener("keydown", keyDown);
    cleanups.push(() => el.removeEventListener("keydown", keyDown));

    {
      controls.current?.({
        flip: () => {
          zoomAt(1 / target.z);
          rest = { yaw: rest.yaw + Math.PI, pitch: 0 };
          lastInput = performance.now();
          wake();
        },
        reset: () => {
          rot.yaw = ((rot.yaw % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
          rest = { yaw: 0, pitch: 0 };
          zoomAt(1 / target.z);
          lastInput = performance.now();
          wake();
        },
        zoomIn: () => zoomAt(1.6),
        zoomOut: () => zoomAt(1 / 1.6),
      });
      cleanups.push(() => controls.current?.(null));
    }

    // ---- The sheet ---------------------------------------------------------------
    const maxTex = Math.min(renderer.capabilities.maxTextureSize, phone ? 3072 : 4096);
    const texW = maxTex;
    const texH = Math.round((maxTex * H) / W);
    const aniso = renderer.capabilities.getMaxAnisotropy();

    const paint = (img: HTMLImageElement, w: number, h: number, after?: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d", { willReadFrequently: Boolean(after) })!;
      g.drawImage(img, 0, 0, w, h);
      after?.(g);
      return c;
    };
    const texture = (c: HTMLCanvasElement, colour: boolean): Texture => {
      const t = new CanvasTexture(c);
      t.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
      t.anisotropy = aniso;
      t.minFilter = LinearMipmapLinearFilter;
      t.magFilter = LinearFilter;
      t.generateMipmaps = true;
      return t;
    };

    // In two steps, so it appears quickly: the printed colours first (on
    // matt paper), then the foil's shine and the label on the back.
    (async () => {
      try {
        const front = await certificateImage(serial, "colour", source);
        if (disposed) return;
        const frontTex = texture(paint(front, texW, texH), true);
        const frontMat = new MeshPhysicalMaterial({
          map: frontTex,
          roughness: 0.85,
          metalness: 0,
          specularIntensity: 0.12,
          sheen: 0.04,
          sheenRoughness: 0.9,
          sheenColor: new Color(0xffffff),
        });
        const backMat = new MeshStandardMaterial({ color: 0xf3f1ea, roughness: 0.72, metalness: 0 });
        const edgeMat = new MeshStandardMaterial({ color: 0xf3f1ea, roughness: 0.85, metalness: 0 });
        // A box bent very slightly, as a sheet of card is when you hold it.
        const geo = new BoxGeometry(W, H, DEPTH, 96, 8, 1);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i) / (W / 2);
          pos.setZ(i, pos.getZ(i) - 0.006 * x * x);
        }
        geo.computeVertexNormals();
        sheet.add(new Mesh(geo, [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, backMat]));
        cleanups.push(() => {
          geo.dispose();
          for (const m of [frontMat, backMat, edgeMat]) m.dispose();
          frontTex.dispose();
        });
        // Start a quarter-turn away, so it swings round to face you.
        rot.yaw = reduced.matches ? 0 : -0.9;
        rot.pitch = reduced.matches ? 0 : 0.18;
        setState("ready");
        lastInput = performance.now();
        wake();

        const [foil, back] = await Promise.all([certificateImage(serial, "foil", source), certificateImage(serial, "back", source)]);
        if (disposed) return;
        // Let the first frames draw before the heavier work.
        await new Promise((r) => setTimeout(r, 120));
        if (disposed) return;
        const backTex = texture(paint(back, texW / 2, texH / 2), true);
        backMat.color.set(0xffffff);
        backMat.map = backTex;
        backMat.needsUpdate = true;
        cleanups.push(() => backTex.dispose());

        // From the foil drawing: roughness in green and metalness in blue
        // (how three.js reads them), and a height map for the pressed foil.
        const fw = texW / 2;
        const fh = texH / 2;
        const px = paint(foil, fw, fh, () => {}).getContext("2d")!.getImageData(0, 0, fw, fh);
        const rm = new ImageData(fw, fh);
        const bump = new ImageData(fw, fh);
        const src = px.data;
        const rd = rm.data;
        const bd = bump.data;
        // A fine, random tooth like the surface of card.
        let seed = 7;
        for (let i = 0; i < src.length; i += 4) {
          seed = (seed * 16807) % 2147483647;
          const grain = seed / 2147483647;
          const f = src[i] / 255; // 1 where it's foil
          rd[i] = 255;
          rd[i + 1] = 255 * (0.9 + grain * 0.08 - f * 0.55); // paper ~0.94 (matt), foil ~0.4
          rd[i + 2] = 255 * f * 0.5;
          rd[i + 3] = 255;
          bd[i] = bd[i + 1] = bd[i + 2] = 128 + grain * 10 - f * 40; // foil is stamped into the card
          bd[i + 3] = 255;
        }
        const toCanvas = (d: ImageData) => {
          const c = document.createElement("canvas");
          c.width = fw;
          c.height = fh;
          c.getContext("2d")!.putImageData(d, 0, 0);
          return c;
        };
        const rmTex = texture(toCanvas(rm), false);
        const bumpTex = texture(toCanvas(bump), false);
        cleanups.push(() => {
          rmTex.dispose();
          bumpTex.dispose();
        });
        if (disposed) return;
        Object.assign(frontMat, { roughness: 1, metalness: 1, roughnessMap: rmTex, metalnessMap: rmTex, bumpMap: bumpTex, bumpScale: 0.55 });
        frontMat.needsUpdate = true;
        wake();
      } catch {
        if (!disposed) setState("failed");
      }
    })();

    const lost = (e: Event) => {
      e.preventDefault();
      setState("failed");
    };
    canvas.addEventListener("webglcontextlost", lost);
    cleanups.push(() => canvas.removeEventListener("webglcontextlost", lost));
    cleanups.push(() => {
      shadow.geometry.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
    });

    return () => {
      disposed = true;
      for (const c of cleanups.reverse()) c();
    };
  }, [serial, source]);

  return (
    <div
      ref={host}
      role="img"
      aria-label={`${label}. Drag to turn it over; arrow keys turn it, plus and minus zoom in and out, Home puts it back.`}
      tabIndex={0}
      className="relative size-full outline-none focus-visible:ring-2 focus-visible:ring-electric-500 focus-visible:ring-offset-2 rounded-2xl"
    />
  );
}
