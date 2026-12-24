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
    <section aria-labelledby="cert-ready-h" className={cn("cert-ready afterglow relative isolate overflow-hidden rounded-[1.5rem] px-4 py-4 text-paper sm:rounded-[1.75rem] sm:px-7 sm:py-5", loaded && "is-loaded", reveal && "is-fresh", loaded && reveal && "is-reveal")}>
      <div aria-hidden className="cert-stage-light absolute inset-0 -z-10 opacity-80" />
      <span aria-hidden className="hub-orb -right-16 -top-24 -z-10 size-56 bg-gold/20 sm:size-72" />
      <div className={cn("grid items-center gap-4 sm:gap-8", !failed && "grid-cols-[minmax(0,1fr)_auto]")}>
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 rounded-full bg-gold/15 px-2.5 py-0.5 font-ui text-[0.7rem] font-semibold text-gold-300 ring-1 ring-gold/30 sm:px-3 sm:py-1 sm:text-xs">
            <span className="relative flex size-2">
              <span aria-hidden className="cr-ping absolute inset-0 rounded-full bg-gold" />
              <span className="relative size-2 rounded-full bg-gold" />
            </span>
            {preview ? "Ready · only you can see this until release" : "Ready now"}
          </p>
          <h2 id="cert-ready-h" className="mt-2 font-display text-[1.45rem] leading-[1.08] sm:text-3xl">
            Your certificate is ready
          </h2>
          <p className="mt-1 text-sm text-paper/75 sm:mt-1.5 sm:text-[0.95rem]">
            <span className="sm:hidden">{label}</span>
            <span className="hidden sm:inline">
              Your <strong className="font-semibold text-paper">{label}</strong>
              {summary ? <> for {summary}</> : null} is signed, numbered and ready to download, print and share.
            </span>
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mt-4">
            <Link
              href={href}
              className="tap group inline-flex min-h-11 items-center gap-2 rounded-full bg-gradient-to-b from-gold-300 to-gold px-4 font-ui text-sm font-semibold text-midnight shadow-[0_12px_28px_-14px_rgba(212,175,90,0.9)] sm:px-5"
            >
              Open<span className="hidden sm:inline"> your certificate</span> <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <span className="hidden items-center gap-1.5 font-ui text-xs text-paper/60 sm:inline-flex">
              <ShieldCheck aria-hidden className="size-3.5 text-cyan" />
              No. <span className="font-mono tracking-wide text-paper/85">{serial}</span>
            </span>
          </div>
        </div>

        {/* Their own certificate, on the stage. */}
        {!failed && (
          <Link href={href} tabIndex={-1} aria-hidden className="cr-stage group block w-[7.75rem] sm:w-52 lg:w-60">
            <span className="cr-sheet relative block aspect-[297/210] rounded-[2px] bg-paper shadow-[0_20px_40px_-18px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.06)]">
              <span className={cn("cr-skeleton absolute inset-0 rounded-[2px]", loaded && "opacity-0")} />
              <img
                ref={img}
                src={`/certificates/${encodeURIComponent(serial)}/svg`}
                alt=""
                decoding="async"
                onLoad={() => setLoaded(true)}
                onError={() => setFailed(true)}
                className="relative block size-full rounded-[2px] object-cover opacity-0 transition-opacity duration-500 [.is-loaded_&]:opacity-100"
              />
              <span className="cr-glint pointer-events-none absolute inset-0 overflow-hidden rounded-[2px]" />
              <span className="cr-seal absolute -bottom-2.5 -right-2.5 grid size-9 place-items-center rounded-full sm:-bottom-3.5 sm:-right-3.5 sm:size-12">
                <span className="cr-ripple absolute inset-0 rounded-full" />
                <BadgeCheck className="relative size-5 text-midnight/85 sm:size-6" strokeWidth={1.8} />
              </span>
            </span>
            <span className="cr-spark left-[-8%] top-[14%]" />
            <span className="cr-spark right-[6%] top-[-12%] [animation-delay:-1.1s]" />
            <span className="cr-spark bottom-[2%] left-[12%] [animation-delay:-2.2s]" />
          </Link>
        )}
      </div>
    </section>
  );
}
