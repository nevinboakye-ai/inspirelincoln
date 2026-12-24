"use client";

import { useState } from "react";
import { Check, Download, Layers, Loader2, Printer } from "lucide-react";
import { cn } from "@/lib/cn";
import { Lanyard, type LanyardProps } from "@/components/portal/lanyard";
import { certificateImage } from "./load-art";

/** The Delegate Card as the certificate page shows it: what the lanyard on My Hub needs. */
export type StudioCard = Omit<LanyardProps, "keepsake" | "surface" | "countdown" | "previewNote">;

/** The card's own drawing, front or back, as an image the browser can paint. */
export const CARD_SVG = (side: "front" | "back") => `/portal/certificates/card?side=${side}`;
/** Its shape: the same 5 : 7.6 as the lanyard (100 × 152 mm when printed). */
const RATIO = 7.6 / 5;

const cache = new Map<string, Promise<HTMLImageElement>>();
function loadImage(url: string) {
  const hit = cache.get(url);
  if (hit) return hit;
  const p = fetch(url, { credentials: "same-origin" })
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`card ${r.status}`))))
    .then(async (b) => {
      const img = new Image();
      img.src = URL.createObjectURL(new Blob([b], { type: "image/svg+xml" }));
      await img.decode();
      return img;
    });
  p.catch(() => cache.delete(url));
  cache.set(url, p);
  return p;
}

/** The dark lit stage the pictures sit on, as on the certificate page. */
function stage(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, "#13233f");
  base.addColorStop(1, "#0c182c");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const glow = (x: number, y: number, r: number, colour: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colour);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };
  glow(w / 2, h * 0.15, Math.max(w, h) * 0.55, "rgba(201,216,236,0.2)");
  glow(w / 2, h * 0.95, Math.max(w, h) * 0.4, "rgba(212,175,90,0.12)");
}

/** Paints a picture with a soft shadow beneath it, as if lying on the stage. */
function place(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, radius = 0) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = Math.round(w * 0.05);
  ctx.shadowOffsetY = Math.round(w * 0.025);
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.restore();
  ctx.drawImage(img, x, y, w, h);
}

function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

/**
 * Hands the picture over: on a phone, the share sheet (so "Save Image" puts
 * it in Photos); elsewhere, a download.
 */
async function deliver(canvas: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("no image"))), "image/png"));
  const file = new File([blob], name, { type: "image/png" });
  const phone = window.matchMedia("(pointer: coarse)").matches;
  if (phone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const slug = (s: string) => s.normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-") || "INSPIRE";

/** Front and back side by side. */
async function saveCard(card: StudioCard) {
  const [front, back] = await Promise.all([loadImage(CARD_SVG("front")), loadImage(CARD_SVG("back"))]);
  const w = 1000;
  const h = Math.round(w * RATIO);
  const pad = 170;
  const gap = 130;
  const [c, ctx] = canvasOf(pad * 2 + w * 2 + gap, pad * 2 + h);
  stage(ctx, c.width, c.height);
  place(ctx, front, pad, pad, w, h, 62);
  place(ctx, back, pad + w + gap, pad, w, h, 62);
  await deliver(c, `INSPIRE-${card.year}-Delegate-Card-${slug(card.name)}.png`);
}

/** The certificate with the card beside it, as one picture to share. */
async function saveTogether(card: StudioCard, serial: string) {
  const [cert, front] = await Promise.all([certificateImage(serial, "colour"), loadImage(CARD_SVG("front"))]);
  const h = 1960;
  const certW = Math.round((h * 297) / 210);
  const cardW = Math.round(h / RATIO);
  const pad = 170;
  const gap = 140;
  const [c, ctx] = canvasOf(pad * 2 + certW + gap + cardW, pad * 2 + h);
  stage(ctx, c.width, c.height);
  place(ctx, cert, pad, pad, certW, h, 6);
  place(ctx, front, pad + certW + gap, pad, cardW, h, Math.round(cardW * 0.062));
  await deliver(c, `INSPIRE-${card.year}-Certificate-and-Card-${slug(card.name)}.png`);
}

/**
 * Front and back at the lanyard's own size, 100 × 152 mm, side by side on
 * A4 landscape, joined at the fold: cut round the outside, fold down the
 * middle, and it fits a standard A6 lanyard pocket.
 */
async function printCard(card: StudioCard) {
  const [front, back] = await Promise.all([loadImage(CARD_SVG("front")), loadImage(CARD_SVG("back"))]);
  const win = window.open("", "_blank");
  if (!win) throw new Error("Your browser blocked the print window. Allow pop-ups for this site and try again.");
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(card.name)}: INSPIRE ${card.year} Delegate Card</title>
<style>
@page { size: A4 landscape; margin: 0 }
* { box-sizing: border-box }
html, body { margin: 0; background: #fff; font: 11px/1.4 system-ui, sans-serif; color: #3c4655 }
.sheet { width: 297mm; height: 210mm; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7mm }
.pair { display: flex; outline: 0.2mm dashed #9aa3b0; outline-offset: 0 }
.pair img { width: 100mm; height: 152mm; display: block }
.fold { width: 0; border-left: 0.2mm dashed #9aa3b0 }
p { margin: 0; text-align: center }
@media screen { body { background: #e7ebf1 } .sheet { margin: 16px auto; background: #fff; box-shadow: 0 10px 40px rgba(0,0,0,.15) } }
</style></head><body><div class="sheet">
<div class="pair"><img alt="Front" src="${front.src}"><span class="fold"></span><img alt="Back" src="${back.src}"></div>
<p>Print at 100% (actual size). Cut round the dashed line, fold down the middle, and slip it into a lanyard holder.</p>
</div></body></html>`);
  win.document.close();
  const imgs = [...win.document.images];
  await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((ok) => ((i.onload = ok), (i.onerror = ok))))));
  win.focus();
  win.print();
}

/** The Delegate Card hanging on the dark stage, to turn round and look at. */
export function CardStage({ card }: { card: StudioCard }) {
  return (
    <div className="flex justify-center px-4 pb-6 pt-2 sm:pt-4">
      <Lanyard {...card} keepsake surface="dark" />
    </div>
  );
}

type Job = "card" | "together" | "print";

/** What someone can do with their card: keep it as a picture, alone or with the certificate, or print it. */
export function CardActions({ card, serial }: { card: StudioCard; serial: string | null }) {
  const [busy, setBusy] = useState<Job | null>(null);
  const [done, setDone] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = (job: Job, fn: () => Promise<void>) => async () => {
    if (busy) return;
    setBusy(job);
    setError(null);
    setDone(null);
    try {
      await fn();
      setDone(job);
      setTimeout(() => setDone((d) => (d === job ? null : d)), 2400);
    } catch (e) {
      setError(e instanceof Error && e.message.includes("pop-ups") ? e.message : "That didn't work. Please try again in a moment.");
    } finally {
      setBusy(null);
    }
  };
  const icon = (job: Job, Icon: typeof Download) =>
    busy === job ? <Loader2 aria-hidden className="size-4 animate-spin" /> : done === job ? <Check aria-hidden className="size-4" /> : <Icon aria-hidden className="size-4" />;
  const btn = "tap inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 font-ui text-sm font-semibold transition-colors disabled:opacity-60";
  return (
    <>
      <div>
        <p className="font-ui text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-gold-700">INSPIRE {card.year}</p>
        <h2 className="mt-1 font-display text-xl leading-tight text-ink">Your Delegate Card</h2>
        <p className="mt-1 text-sm text-slate-700">The lanyard card from the day, to keep beside your certificate.</p>
      </div>
      <dl className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-paper px-3 py-2.5">
          <dt className="font-ui text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-slate">Card code</dt>
          <dd className="mt-0.5 font-ui text-sm font-semibold tracking-wide text-navy">{card.reference ?? "None"}</dd>
        </div>
        <div className="rounded-xl bg-paper px-3 py-2.5">
          <dt className="font-ui text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-slate">On the day</dt>
          <dd className={cn("mt-0.5 flex items-center gap-1 font-ui text-sm font-semibold", card.checkedIn ? "text-success" : "text-slate-700")}>
            {card.checkedIn && <Check aria-hidden className="size-3.5" />}
            {card.checkedIn ? "Checked in" : "Not scanned in"}
          </dd>
        </div>
      </dl>
      <button type="button" onClick={run("card", () => saveCard(card))} disabled={Boolean(busy)} aria-busy={busy === "card"} className={cn(btn, "bg-navy text-paper hover:bg-navy-700")}>
        {icon("card", Download)} {busy === "card" ? "Preparing…" : "Save card as image"}
      </button>
      {serial && (
        <button type="button" onClick={run("together", () => saveTogether(card, serial))} disabled={Boolean(busy)} aria-busy={busy === "together"} className={cn(btn, "border border-navy/15 text-ink hover:border-navy/35")}>
          {icon("together", Layers)} {busy === "together" ? "Preparing…" : "Save with my certificate"}
        </button>
      )}
      <button type="button" onClick={run("print", () => printCard(card))} disabled={Boolean(busy)} aria-busy={busy === "print"} className={cn(btn, "border border-navy/15 text-ink hover:border-navy/35")}>
        {icon("print", Printer)} Print card
      </button>
      <p role="status" aria-live="polite" className={cn("text-sm", error ? "text-danger" : "sr-only")}>
        {error ?? (done ? "Done." : "")}
      </p>
      <p className="mt-auto text-xs leading-relaxed text-slate">
        Pictures are saved as PNG, front and back side by side. The card prints at its real size, 100 × 152 mm, ready to cut out and fold.
      </p>
    </>
  );
}
