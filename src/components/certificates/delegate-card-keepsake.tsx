"use client";

import { useState } from "react";
import { Check, Download, Layers, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { Lanyard, type LanyardProps } from "@/components/portal/lanyard";
import { certificateImage } from "./load-art";
import { CARD_UNITS, loadCardFace } from "./card-face";
import type { Shown } from "./certificate-3d";

/** The Delegate Card as the certificate page shows it: what the lanyard on My Hub needs. */
export type StudioCard = Omit<LanyardProps, "keepsake" | "surface" | "countdown" | "previewNote">;

/** Takes the 3D view as a picture, or null when 3D isn't showing (then a flat picture is made instead). */
export type Capture = (show: Shown) => Promise<HTMLCanvasElement> | null;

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

function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

/** The 3D picture on the lit stage. */
function onStage(shot: HTMLCanvasElement) {
  const [c, ctx] = canvasOf(shot.width, shot.height);
  stage(ctx, c.width, c.height);
  ctx.drawImage(shot, 0, 0);
  return c;
}

/** Paints a picture with a soft shadow beneath it, as if lying on the stage. */
function place(ctx: CanvasRenderingContext2D, img: CanvasImageSource, x: number, y: number, w: number, h: number, radius = 0) {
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

const RATIO = CARD_UNITS.h / CARD_UNITS.w;

/** Without 3D: the front of the card, flat, on the stage. */
async function flatCard() {
  const { canvas: front } = await loadCardFace("front", 1500);
  const w = 1200;
  const h = Math.round(w * RATIO);
  const pad = 200;
  const [c, ctx] = canvasOf(w + pad * 2, h + pad * 2);
  stage(ctx, c.width, c.height);
  place(ctx, front, pad, pad, w, h, Math.round(w * 0.062));
  return c;
}

/** Without 3D: the certificate with the card beside it, flat. */
async function flatTogether(serial: string) {
  const [cert, { canvas: front }] = await Promise.all([certificateImage(serial, "colour"), loadCardFace("front", 1500)]);
  const h = 1960;
  const certW = Math.round((h * 297) / 210);
  const cardW = Math.round(h / RATIO);
  const pad = 170;
  const gap = 140;
  const [c, ctx] = canvasOf(pad * 2 + certW + gap + cardW, pad * 2 + h);
  stage(ctx, c.width, c.height);
  place(ctx, cert, pad, pad, certW, h, 6);
  place(ctx, front, pad + certW + gap, pad, cardW, h, Math.round(cardW * 0.062));
  return c;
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

/** The Delegate Card hanging on the dark stage, for browsers without 3D. */
export function CardStage({ card }: { card: StudioCard }) {
  return (
    <div className="flex justify-center px-4 pb-6 pt-2 sm:pt-4">
      <Lanyard {...card} keepsake surface="dark" />
    </div>
  );
}

type Job = "card" | "together";

/**
 * What someone can do with their card: keep it as a picture, just as it
 * looks in 3D at the angle they've turned it to, on its own or with the
 * certificate.
 */
export function CardActions({ card, serial, capture }: { card: StudioCard; serial: string | null; capture: Capture }) {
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
    } catch {
      setError("That didn't work. Please try again in a moment.");
    } finally {
      setBusy(null);
    }
  };
  const name = slug(card.name);
  const saveCard = async () => {
    const shot = capture({ certificate: false, card: true });
    await deliver(shot ? onStage(await shot) : await flatCard(), `INSPIRE-${card.year}-Delegate-Card-${name}.png`);
  };
  const saveTogether = async (s: string) => {
    const shot = capture({ certificate: true, card: true });
    await deliver(shot ? onStage(await shot) : await flatTogether(s), `INSPIRE-${card.year}-Certificate-and-Card-${name}.png`);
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
      <button type="button" onClick={run("card", saveCard)} disabled={Boolean(busy)} aria-busy={busy === "card"} className={cn(btn, "bg-navy text-paper hover:bg-navy-700")}>
        {icon("card", Download)} {busy === "card" ? "Preparing…" : "Save card as image"}
      </button>
      {serial && (
        <button
          type="button"
          onClick={run("together", () => saveTogether(serial))}
          disabled={Boolean(busy)}
          aria-busy={busy === "together"}
          className={cn(btn, "border border-navy/15 text-ink hover:border-navy/35")}
        >
          {icon("together", Layers)} {busy === "together" ? "Preparing…" : "Save with my certificate"}
        </button>
      )}
      <p role="status" aria-live="polite" className={cn("text-sm", error ? "text-danger" : "sr-only")}>
        {error ?? (done ? "Saved." : "")}
      </p>
      <p className="text-xs leading-relaxed text-slate">
        Saved in 3D, tilted so the foil and the holographic seal catch the light. Turn it over first to save the back.
      </p>
    </>
  );
}
