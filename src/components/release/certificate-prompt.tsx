"use client";

import { ArrowUpRight, Award, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { hasSessionCookie } from "@/lib/supabase/session-hint";

const MINE = "/portal/certificates";
const noop = () => () => {};

/**
 * Points everyone who came to their certificates: signed out, to log in
 * (and straight on to them); signed in, straight there.
 */
export function CertificatePrompt({ released }: { released: boolean }) {
  // False on the server, then the browser's answer once hydrated.
  const member = useSyncExternalStore(noop, hasSessionCookie, () => false);
  return (
    <section aria-labelledby="cert-title" className="relative overflow-hidden rounded-xl bg-midnight p-6 text-paper sm:p-10">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-gold/15 blur-3xl" />
      <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl">
          <span className="grid size-12 place-items-center rounded-full border border-gold/40 bg-gold/10 text-gold">
            <Award aria-hidden className="size-6" />
          </span>
          <h2 id="cert-title" className="mt-4 font-display text-3xl leading-tight sm:text-4xl">
            {released ? "Your certificate is waiting" : "Your certificate is on its way"}
          </h2>
          <p className="mt-3 text-paper/75">
            {member
              ? released
                ? "Open My Hub to turn your certificate over in 3D, download it, print it or add it to LinkedIn."
                : "As soon as certificates are released, you'll find yours in My Hub, ready to download, print or add to LinkedIn."
              : released
                ? "Came to INSPIRE 2026? Log in to download your certificate, print it or add it to LinkedIn."
                : "Came to INSPIRE 2026? Log in to My Hub, where your certificate will appear as soon as certificates are released."}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row md:flex-col">
          <Link
            href={member ? MINE : `/login?next=${encodeURIComponent(MINE)}`}
            className="tap inline-flex min-h-12 items-center justify-center gap-2 rounded-[4px] bg-gold px-6 font-ui font-semibold text-midnight hover:bg-gold-300"
          >
            {member ? "Open my certificates" : "Log in for my certificate"} <ArrowUpRight aria-hidden className="size-4" />
          </Link>
          <Link
            href="/verify"
            className="tap inline-flex min-h-12 items-center justify-center gap-2 rounded-[4px] border border-white/20 px-6 font-ui text-sm font-semibold text-paper/85 hover:border-white/40 hover:text-paper"
          >
            <ShieldCheck aria-hidden className="size-4" /> Check a certificate
          </Link>
        </div>
      </div>
    </section>
  );
}
