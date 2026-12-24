"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, BadgeCheck, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * The "your certificate is ready" moment in My Hub. Their own certificate
 * rises onto a lit stage, catches the light and is stamped with a gold seal:
 * the whole reveal plays the first time they see it, and after that it rests
 * there quietly, catching the light when they point at it. Nothing moves for
 * anyone who has asked for less motion.
 */
export function CertificateReady({ serial, label, summary, preview = false }: { serial: string; label: string; summary: string | null; preview?: boolean }) {
  const img = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // An image already decoded before the page woke up never fires onLoad.
    if (img.current?.complete && img.current.naturalWidth) setLoaded(true);
    const key = `inspire:certificate-seen:${serial}`;
    try {
      if (!window.localStorage.getItem(key)) {
        setReveal(true);
        window.localStorage.setItem(key, "1");
      }
    } catch {
      // Private browsing: just show it resting.
    }
  }, [serial]);

  const href = "/portal/certificates";
  return (
    <section aria-labelledby="cert-ready-h" className={cn("cert-ready afterglow relative isolate overflow-hidden rounded-[1.75rem] px-5 py-6 text-paper sm:px-8 sm:py-8", loaded && "is-loaded", reveal && "is-fresh", loaded && reveal && "is-reveal")}>
      <div aria-hidden className="cert-stage-light absolute inset-0 -z-10 opacity-80" />
      <span aria-hidden className="hub-orb -right-16 -top-24 -z-10 size-72 bg-gold/20" />
      <div className={cn("grid items-center gap-6 md:gap-10", !failed && "md:grid-cols-[minmax(0,1fr)_auto]")}>
        <div className="order-2 min-w-0 md:order-1">
          <p className="inline-flex items-center gap-2 rounded-full bg-gold/15 px-3 py-1 font-ui text-xs font-semibold text-gold-300 ring-1 ring-gold/30">
            <span className="relative flex size-2">
              <span aria-hidden className="cr-ping absolute inset-0 rounded-full bg-gold" />
              <span className="relative size-2 rounded-full bg-gold" />
            </span>
            {preview ? "Ready · only you can see this until release" : "Ready now"}
          </p>
          <h2 id="cert-ready-h" className="mt-3 font-display text-[1.9rem] leading-[1.05] sm:text-4xl">
            Your certificate is ready
          </h2>
          <p className="mt-2.5 max-w-md text-[0.95rem] text-paper/75 sm:text-base">
            Your <strong className="font-semibold text-paper">{label}</strong>
            {summary ? <> for {summary}</> : null} is signed, numbered and ready to download, print and share.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link
              href={href}
              className="tap group inline-flex min-h-11 items-center gap-2 rounded-full bg-gradient-to-b from-gold-300 to-gold px-5 font-ui text-sm font-semibold text-midnight shadow-[0_12px_28px_-14px_rgba(212,175,90,0.9)]"
            >
              Open your certificate <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <span className="inline-flex items-center gap-1.5 font-ui text-xs text-paper/60">
              <ShieldCheck aria-hidden className="size-3.5 text-cyan" />
              No. <span className="font-mono tracking-wide text-paper/85">{serial}</span>
            </span>
          </div>
        </div>

        {/* Their own certificate, on the stage. */}
        {!failed && <Link href={href} tabIndex={-1} aria-hidden className="cr-stage group order-1 mx-auto block w-[min(88%,17.5rem)] md:order-2 md:w-72 lg:w-80">
          <span className="cr-sheet relative block aspect-[297/210] rounded-[3px] bg-paper shadow-[0_28px_50px_-22px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.06)]">
            <span className={cn("cr-skeleton absolute inset-0 rounded-[3px]", loaded && "opacity-0")} />
            <img
              ref={img}
              src={`/certificates/${encodeURIComponent(serial)}/svg`}
              alt=""
              decoding="async"
              onLoad={() => setLoaded(true)}
              onError={() => setFailed(true)}
              className="relative block size-full rounded-[3px] object-cover opacity-0 transition-opacity duration-500 [.is-loaded_&]:opacity-100"
            />
            <span className="cr-glint pointer-events-none absolute inset-0 overflow-hidden rounded-[3px]" />
            <span className="cr-seal absolute -bottom-4 -right-4 grid size-14 place-items-center rounded-full sm:size-16">
              <span className="cr-ripple absolute inset-0 rounded-full" />
              <BadgeCheck className="relative size-7 text-midnight/85 sm:size-8" strokeWidth={1.8} />
            </span>
          </span>
          <span className="cr-spark left-[-6%] top-[18%]" />
          <span className="cr-spark right-[8%] top-[-8%] [animation-delay:-1.1s]" />
          <span className="cr-spark bottom-[6%] left-[14%] [animation-delay:-2.2s]" />
        </Link>}
      </div>
    </section>
  );
}
