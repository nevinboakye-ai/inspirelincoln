"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import {
  Box,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  IdCard,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  RotateCcw,
  Repeat2,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { trackContent } from "@/lib/metrics/track";
import type { Certificate3DHandle, Shown, ViewerState } from "./certificate-3d";
import { certificateArtUrl, type ArtSource } from "./load-art";
import { ZoomPan } from "./zoom-pan";
import { LinkedInMark } from "@/components/ui/social";
import {
  CardActions,
  CardStage,
  type Capture,
  type StudioCard,
} from "./delegate-card-keepsake";

export type { StudioCard };

/** As in certificate-3d (not imported, so three.js loads only with the viewer). */
const MAX_ZOOM = 5;

const Certificate3D = dynamic(
  () => import("./certificate-3d").then((m) => m.Certificate3D),
  { ssr: false },
);

export interface StudioCertificate {
  serial: string;
  /** "Certificate of Presentation (oral)" */
  label: string;
  /** Small capitals above the title: "Oral presenter". */
  kicker: string;
  /** What it's for, in one line: a talk title, a prize. */
  summary: string;
  /** The PDF's file name. */
  fileName: string;
  /** LinkedIn "add certification" link. Owners only. */
  linkedIn?: string | null;
  /** Public page that confirms the certificate. */
  verifyUrl: string;
}

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** A flat picture of the certificate, for small screens without 3D and for the thumbnails. */
function Flat({
  serial,
  label,
  className,
  fit = false,
  source = "owner",
}: {
  serial: string;
  label: string;
  className?: string;
  fit?: boolean;
  source?: ArtSource;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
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
  if (failed)
    return (
      <div
        className={cn(
          "grid aspect-[297/210] place-items-center rounded-md bg-white/60 text-sm text-slate-700",
          className,
        )}
      >
        {source === "verify"
          ? "Couldn't load the certificate. The details above still confirm it."
          : "Couldn't load the preview. The PDF still works."}
      </div>
    );
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={label}
      // Sized by the picture itself, so nothing shows round its edge.
      className={cn(
        fit
          ? "block h-auto max-h-full w-auto max-w-full rounded-[3px]"
          : "block aspect-[297/210] w-full rounded-[3px] object-cover",
        className,
      )}
      draggable={false}
      onContextMenu={
        source === "verify" ? (e) => e.preventDefault() : undefined
      }
    />
  ) : (
    <div
      aria-hidden
      className={cn(
        "aspect-[297/210] w-full animate-pulse rounded-[3px] bg-white/40",
        className,
      )}
    />
  );
}

/**
 * Someone's certificates: the selected one in a lit stage you can turn in
 * 3D (always first, wherever the browser can draw it; flat is a tap away), with what they can
 * do with it beside it, and the others underneath to switch between.
 */
export function CertificateStudio({
  items,
  admin = false,
  source = "owner",
  card = null,
  initialView = "certificate",
}: {
  items: StudioCertificate[];
  admin?: boolean;
  /** Their own Delegate Card, shown on the same stage with a toggle. Owners only. */
  card?: StudioCard | null;
  /** Which to show first: the certificate, or (from the hub's card link) the card. */
  initialView?: "certificate" | "card";
  /**
   * "verify": the public check page. View only (no download, share or
   * number panel), the "Verified copy" drawing, and 3D first.
   */
  source?: ArtSource;
}) {
  const viewOnly = source === "verify";
  const hasCard = Boolean(card) && !viewOnly;
  const hasCert = items.length > 0;
  // What's on the stage: the certificate, the card, or both together. At
  // least one is always on.
  const [showing, setShowing] = useState<Shown>(() => ({
    certificate: hasCert && !(hasCard && initialView === "card"),
    card: hasCard && (initialView === "card" || !hasCert),
  }));
  const toggle = (which: keyof Shown) =>
    setShowing((s) => {
      const next = { ...s, [which]: !s[which] };
      return next.certificate || next.card ? next : s;
    });
  const cardOnly = hasCard && showing.card && !showing.certificate;
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<"3d" | "flat" | null>(null);
  const [state, setState] = useState<ViewerState>("loading");
  const [zoom, setZoom] = useState(1);
  // Full screen: the browser's own where it has one for elements (not
  // iPhone), and otherwise the stage fills the window.
  const [big, setBig] = useState(false);
  const stage = useRef<HTMLElement>(null);
  const openBig = () => {
    setBig(true);
    const el = stage.current;
    if (el?.requestFullscreen && document.fullscreenEnabled)
      el.requestFullscreen().catch(() => {});
  };
  const closeBig = () => {
    setBig(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    if (!big) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setBig(false);
    // Leaving the browser's full screen (Esc, or its own button) closes ours too.
    const fs = () => !document.fullscreenElement && setBig(false);
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", fs);
    return () => {
      document.documentElement.style.overflow = overflow;
      window.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", fs);
    };
  }, [big]);
  // If 3D can't be drawn after all (no WebGL, or the graphics card gave up), show it flat.
  const shown = state === "failed" && mode === "3d" ? "flat" : mode;
  const [copied, setCopied] = useState(false);
  const handle = useRef<Certificate3DHandle | null>(null);
  const cert = items[Math.min(index, items.length - 1)];

  // Start fetching the drawings straight away, while the 3D viewer's code
  // is still downloading, so it has them the moment it's ready.
  const serial = cert?.serial;
  useEffect(() => {
    if (!serial) return;
    for (const layer of ["colour", "foil", "back"] as const)
      certificateArtUrl(serial, layer, source).catch(() => {});
  }, [serial, source]);

  // Counted for Release metrics: someone opening their own certificate, or
  // a check on /verify. The database ignores the committee looking at
  // someone else's.
  const certShown = showing.certificate;
  useEffect(() => {
    if (!serial || admin || !certShown) return;
    trackContent({ item: "certificate", action: viewOnly ? "verify" : "view", serial });
  }, [serial, admin, certShown, viewOnly]);

  useEffect(() => {
    // Always opens in 3D, wherever the browser can draw it; flat is a tap
    // away but never remembered. Checked after the first render, as the
    // server can't know.
    const m = webglAvailable() ? "3d" : "flat";
    queueMicrotask(() => setMode(m));
  }, []);

  const choose = (m: "3d" | "flat") => {
    setMode(m);
    setZoom(1);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cert.serial);
      if (!admin) trackContent({ item: "certificate", action: "copy", serial: cert.serial });
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  if (!cert && !hasCard) return null;
  // The 3D view as a picture, when it's showing; otherwise the card makes a flat one.
  const capture: Capture = (s) =>
    shown === "3d" && state === "ready" && handle.current
      ? handle.current.snapshot(s)
      : null;
  // Zoom and turn: once the 3D view is up, or flat with the certificate.
  const controlsOn = shown === "3d" ? state === "ready" : !cardOnly;
  const pdf = cert
    ? `/certificates/${encodeURIComponent(cert.serial)}/pdf`
    : "";

  return (
    <div className="space-y-4">
      <div
        className={cn(
          "grid gap-4",
          !viewOnly && "lg:grid-cols-[minmax(0,1fr)_19rem]",
        )}
      >
        {/* The stage */}
        <section
          ref={stage}
          aria-label={viewOnly ? "The certificate" : "Your certificate"}
          className={cn(
            "isolate overflow-hidden bg-midnight text-paper",
            big
              ? "fixed inset-0 z-[80] flex flex-col pb-[env(safe-area-inset-bottom)]"
              : "relative flex flex-col rounded-2xl shadow-[var(--shadow-soft)] lg:self-start",
          )}
        >
          <div
            aria-hidden
            className="cert-stage-light absolute inset-0 -z-10"
          />
          {hasCard && hasCert && (
            <div className="flex justify-center px-3 pt-3 sm:pt-4">
              <div
                role="group"
                aria-label="What's on the stage"
                className="inline-flex gap-1 rounded-full bg-white/10 p-1 ring-1 ring-white/15 backdrop-blur"
              >
                {(
                  [
                    ["certificate", "Certificate", FileText],
                    ["card", "Delegate Card", IdCard],
                  ] as const
                ).map(([k, text, Icon]) => {
                  const on = showing[k];
                  const only =
                    on && !showing[k === "card" ? "certificate" : "card"];
                  return (
                    <button
                      key={k}
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-disabled={only || undefined}
                      title={
                        only
                          ? "Turn the other one on first"
                          : on
                            ? `Hide the ${text.toLowerCase()}`
                            : `Show the ${text.toLowerCase()}`
                      }
                      onClick={() => toggle(k)}
                      className={cn(
                        "inline-flex min-h-10 items-center gap-2 rounded-full pl-2 pr-3.5 font-ui text-sm font-semibold transition-colors sm:pr-4",
                        on
                          ? "bg-paper text-ink shadow-sm"
                          : "text-paper/75 hover:bg-white/10 hover:text-paper",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "grid size-5 place-items-center rounded-full transition-colors",
                          on ? "bg-navy text-paper" : "ring-1 ring-paper/40",
                        )}
                      >
                        {on ? (
                          <Check className="size-3" />
                        ) : (
                          <Icon className="size-3 opacity-70" />
                        )}
                      </span>
                      {text}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {shown === "flat" && cardOnly && card ? (
            <CardStage card={card} />
          ) : (
            <>
              <div
                className={cn(
                  "relative w-full",
                  big
                    ? "min-h-0 flex-1"
                    : cn(
                        // One size whatever is switched on, so switching
                        // never resizes the stage mid-glide.
                        hasCard
                          ? "aspect-square sm:aspect-[16/10]"
                          : "aspect-[4/3] sm:aspect-[16/10]",
                        !viewOnly && "lg:aspect-auto lg:h-[35rem]",
                      ),
                )}
              >
                {shown === "3d" && (
                  <>
                    <Certificate3D
                      key={cert?.serial ?? "card"}
                      source={source}
                      serial={cert?.serial ?? null}
                      card={hasCard}
                      cardYear={card?.year}
                      show={showing}
                      label={
                        cardOnly || !cert
                          ? "Your INSPIRE Delegate Card"
                          : showing.card
                            ? `${cert.label}, number ${cert.serial}, with your Delegate Card`
                            : `${cert.label}, number ${cert.serial}`
                      }
                      onState={setState}
                      onControls={(c) => (handle.current = c)}
                      onZoom={setZoom}
                    />
                    {state === "loading" && (
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 grid place-items-center"
                      >
                        <div
                          className={cn(
                            "animate-pulse",
                            cardOnly ? "h-[62%]" : "w-[72%]",
                          )}
                        >
                          <div
                            className={cn(
                              "bg-white/10",
                              cardOnly
                                ? "aspect-[5/7.6] h-full rounded-[10px]"
                                : "aspect-[297/210] rounded-[3px]",
                            )}
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}
                {shown === "flat" && cert && (
                  <ZoomPan
                    key={cert.serial}
                    max={MAX_ZOOM}
                    source={source}
                    serial={cert.serial}
                    label={`${cert.label}, number ${cert.serial}`}
                    onControls={(c) =>
                      (handle.current = c && {
                        ...c,
                        flip: () => {},
                        snapshot: () =>
                          Promise.reject(new Error("3D isn't showing")),
                      })
                    }
                    onZoom={setZoom}
                    className="absolute inset-0"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-white/10 px-3 py-2.5 sm:px-4">
                <div
                  role="group"
                  aria-label="How to show it"
                  className="inline-flex rounded-full bg-white/10 p-0.5 ring-1 ring-white/10"
                >
                  {(
                    [
                      ["3d", "3D", Box],
                      ["flat", "Flat", ImageIcon],
                    ] as const
                  ).map(([m, text, Icon]) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={shown === m}
                      disabled={m === "3d" && state === "failed"}
                      onClick={() => choose(m)}
                      className={cn(
                        "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 font-ui text-xs font-semibold transition-colors disabled:opacity-40",
                        shown === m
                          ? "bg-paper text-ink"
                          : "text-paper/80 hover:text-paper",
                      )}
                    >
                      <Icon aria-hidden className="size-3.5" /> {text}
                    </button>
                  ))}
                </div>
                {controlsOn && (
                  <>
                    {shown === "3d" && (
                      <>
                        <button
                          type="button"
                          onClick={() => handle.current?.flip()}
                          className="inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-full px-2.5 font-ui text-xs font-semibold text-paper/85 ring-1 ring-white/15 hover:bg-white/10 sm:px-3"
                        >
                          <Repeat2 aria-hidden className="size-3.5" />{" "}
                          <span className="sr-only sm:not-sr-only">
                            Turn over
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handle.current?.reset()}
                          className="inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-full px-2.5 font-ui text-xs font-semibold text-paper/85 ring-1 ring-white/15 hover:bg-white/10 sm:px-3"
                        >
                          <RotateCcw aria-hidden className="size-3.5" />{" "}
                          <span className="sr-only sm:not-sr-only">
                            Face me
                          </span>
                        </button>
                      </>
                    )}
                    <div
                      role="group"
                      aria-label="Zoom"
                      className="inline-flex items-center rounded-full ring-1 ring-white/15"
                    >
                      <button
                        type="button"
                        onClick={() => handle.current?.zoomOut()}
                        disabled={zoom <= 1}
                        aria-label="Zoom out"
                        className="inline-flex size-9 items-center justify-center rounded-l-full text-paper/85 hover:bg-white/10 disabled:opacity-35"
                      >
                        <ZoomOut aria-hidden className="size-4" />
                      </button>
                      <span
                        aria-live="polite"
                        className="min-w-[2.75rem] text-center font-ui text-xs font-semibold tabular-nums text-paper/80"
                      >
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => handle.current?.zoomIn()}
                        disabled={zoom >= MAX_ZOOM - 0.01}
                        aria-label="Zoom in"
                        className="inline-flex size-9 items-center justify-center rounded-r-full text-paper/85 hover:bg-white/10 disabled:opacity-35"
                      >
                        <ZoomIn aria-hidden className="size-4" />
                      </button>
                    </div>
                    <p className="ml-auto hidden text-xs text-paper/60 xl:block">
                      {zoom > 1
                        ? "Drag to look around · double-click to zoom out"
                        : shown === "flat"
                          ? "Scroll, pinch or double-click to zoom"
                          : "Drag to turn it · scroll, pinch or double-click to zoom"}
                    </p>
                  </>
                )}
                <button
                  type="button"
                  onClick={big ? closeBig : openBig}
                  aria-label={big ? "Exit full screen" : "Full screen"}
                  title={big ? "Exit full screen (Esc)" : "Full screen"}
                  className={cn(
                    "inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-full px-2.5 font-ui text-xs font-semibold text-paper/85 ring-1 ring-white/15 hover:bg-white/10 sm:px-3",
                    controlsOn ? "ml-auto xl:ml-0" : "ml-auto",
                  )}
                >
                  {big ? (
                    <Minimize2 aria-hidden className="size-3.5" />
                  ) : (
                    <Maximize2 aria-hidden className="size-3.5" />
                  )}
                  <span className="sr-only sm:not-sr-only">
                    {big ? "Exit full screen" : "Full screen"}
                  </span>
                </button>
              </div>
            </>
          )}
        </section>

        {/* What you can do with it */}
        {!viewOnly && (
          <aside
            aria-label={cardOnly ? "Save your card" : "Download and share"}
            className="flex flex-col gap-3 rounded-2xl border border-navy/10 bg-white p-4 sm:p-5"
          >
            {cert && showing.certificate && (
              <>
                <div>
                  <p className="font-ui text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-gold-700">
                    {cert.kicker}
                  </p>
                  <h2 className="mt-1 font-display text-xl leading-tight text-ink">
                    {cert.label}
                  </h2>
                  {cert.summary && cert.summary !== cert.kicker && (
                    <p className="mt-1 text-sm text-slate-700">
                      {cert.summary}
                    </p>
                  )}
                </div>

                <div className="rounded-xl bg-paper px-3 py-2.5">
                  <p className="font-ui text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-slate">
                    Certificate number
                  </p>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <code className="font-ui text-[0.95rem] font-semibold tracking-wide text-navy">
                      {cert.serial}
                    </code>
                    <button
                      type="button"
                      onClick={copy}
                      className="inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-electric-600 hover:bg-white"
                      aria-live="polite"
                    >
                      {copied ? (
                        <Check aria-hidden className="size-3.5" />
                      ) : (
                        <Copy aria-hidden className="size-3.5" />
                      )}{" "}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>

                <a
                  href={`${pdf}?download=1`}
                  download={cert.fileName}
                  className="tap inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-navy px-5 font-ui text-sm font-semibold text-paper hover:bg-navy-700"
                >
                  <Download aria-hidden className="size-4" /> Download PDF
                </a>
                <a
                  href={pdf}
                  target="_blank"
                  rel="noopener"
                  className="tap inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-navy/15 px-5 font-ui text-sm font-semibold text-ink hover:border-navy/35"
                >
                  <FileText aria-hidden className="size-4" /> Open to print
                </a>
                {cert.linkedIn && (
                  <a
                    href={cert.linkedIn}
                    onClick={() => !admin && trackContent({ item: "certificate", action: "linkedin", serial: cert.serial })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tap inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-navy/15 px-5 font-ui text-sm font-semibold text-ink hover:border-navy/35"
                  >
                    <LinkedInMark className="size-4 text-[#0a66c2]" /> Add to
                    LinkedIn
                  </a>
                )}
                <a
                  href={cert.verifyUrl}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 text-sm font-semibold text-electric-600 hover:underline"
                >
                  <ShieldCheck aria-hidden className="size-4" />{" "}
                  {admin ? "Public check page" : "How others can check it"}{" "}
                  <ExternalLink aria-hidden className="size-3.5" />
                </a>
                <p className="text-xs leading-relaxed text-slate">
                  Printed in colour on A4 landscape. Anyone can confirm
                  it&apos;s genuine by entering the number at
                  inspirelincoln.uk/verify.
                </p>
              </>
            )}
            {card && hasCard && showing.card && (
              <div
                className={cn(
                  "flex flex-col gap-3",
                  cert &&
                    showing.certificate &&
                    "mt-1 border-t border-navy/10 pt-4",
                )}
              >
                <CardActions
                  card={card}
                  serial={cert?.serial ?? null}
                  capture={capture}
                />
              </div>
            )}
          </aside>
        )}
      </div>

      {items.length > 1 && showing.certificate && (
        <nav
          aria-label="Your certificates"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
        >
          {items.map((c, i) => (
            <button
              key={c.serial}
              type="button"
              aria-current={i === index ? "true" : undefined}
              onClick={() => {
                setIndex(i);
                setState("loading");
              }}
              className={cn(
                "tap group rounded-xl border bg-white p-2 text-left transition-colors",
                i === index
                  ? "border-navy ring-2 ring-navy/15"
                  : "border-navy/10 hover:border-navy/30",
              )}
            >
              <Flat
                serial={c.serial}
                label=""
                className="pointer-events-none"
              />
              <span className="mt-2 block px-1 font-ui text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-gold-700">
                {c.kicker}
              </span>
              <span className="block px-1 pb-1 text-sm font-semibold leading-snug text-ink">
                {c.label}
              </span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
