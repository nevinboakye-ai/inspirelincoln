import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Award, Monitor, Smartphone, Tablet } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { BarChart, type Bar } from "@/components/admin/bar-chart";
import { Change, Ranked, Tile, n, pct } from "@/components/admin/metrics-ui";
import { Notice } from "@/components/ui/notice";
import { CERT_KIND_LABEL, isCertKind } from "@/lib/certificates/kinds";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Release metrics" };
export const dynamic = "force-dynamic";

type Device = "mobile" | "tablet" | "desktop";
type Metrics = {
  days: number;
  booklet: {
    released: boolean;
    views: number;
    readers: number;
    downloads: number;
    downloaders: number;
    prev_readers: number;
    prev_downloads: number;
    pages_per_reader: number;
    signed_in_readers: number;
    all_time: { views: number; downloads: number };
    series: { day: string; readers: number; downloads: number }[];
    reach: { page: number; readers: number }[];
    devices: { device: Device; readers: number }[];
    referrers: { source: string; readers: number }[];
  };
  certificates: {
    released: boolean;
    people: number;
    with_account: number;
    opened: number;
    downloaded: number;
    linkedin: number;
    views: number;
    downloads: number;
    prints: number;
    prev_downloads: number;
    verifications: number;
    prev_verifications: number;
    verified_certificates: number;
    first_open_hours: number | null;
    series: { day: string; opened: number; downloads: number; verifications: number }[];
    kinds: { kind: string; people: number; opened: number; downloaded: number }[];
    verify_sources: { source: string; checks: number }[];
    not_opened: { name: string; email: string | null; kind: string; serial: string }[] | null;
  };
};

const RANGES = [
  { days: 1, label: "Today" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 400, label: "All time" },
];

const DEVICE = { mobile: { label: "Phone", icon: Smartphone }, tablet: { label: "Tablet", icon: Tablet }, desktop: { label: "Computer", icon: Monitor } };
const dayLabel = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "Europe/London", ...opts });
const kindLabel = (k: string) => (isCertKind(k) ? CERT_KIND_LABEL[k].one : k);

function hours(h: number) {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} days`;
}

function series<T extends { day: string }>(rows: T[], days: number, value: (r: T) => number, detail?: (r: T) => string): Bar[] {
  return rows.map((r) => ({
    key: r.day,
    label: dayLabel(r.day, { weekday: "long", day: "numeric", month: "long" }),
    short: dayLabel(r.day, days > 7 ? { day: "numeric", month: "short" } : { weekday: "short" }),
    value: value(r),
    detail: detail?.(r),
  }));
}

/** A thin progress bar with a label and "x of y". */
function Progress({ label, value, of, hint }: { label: string; value: number; of: number; hint?: string }) {
  const p = pct(value, of);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-ink">{label}</span>
        <span className="tabular-nums text-ink">
          <strong>{p}%</strong> <span className="text-xs text-slate">{n(value)} of {n(of)}</span>
        </span>
      </div>
      <div aria-hidden className="mt-1 h-2 rounded-full bg-paper-200">
        <div className="h-2 rounded-full bg-navy" style={{ width: `${Math.max(p ? 2 : 0, p)}%` }} />
      </div>
      {hint && <p className="mt-1 text-xs text-slate">{hint}</p>}
    </div>
  );
}

export default async function ReleaseMetricsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const sp = await searchParams;
  const { db } = await requireAccess(["manage_platform", "manage_certificates"], "/admin/release-metrics");
  const days = RANGES.find((r) => String(r.days) === sp.days)?.days ?? 30;
  const { data, error } = await db.rpc("release_metrics", { p_days: days });
  const m = data as Metrics | null;

  const header = (
    <AdminHeader
      title="Release metrics"
      description="How the post-conference booklet and the certificates are being used: who opens them, downloads them, how far people read and how often certificates are checked."
    />
  );
  if (error || !m) {
    return (
      <div className="space-y-6">
        {header}
        <Notice tone="warning" title="Release metrics aren't set up yet">
          Run <code>supabase/migrations/20270109000000_release_metrics.sql</code> in Supabase, then refresh. Counting starts from then.
        </Notice>
      </div>
    );
  }

  const range = RANGES.find((r) => r.days === days)!;
  const b = m.booklet;
  const c = m.certificates;
  const lastPage = b.reach.at(-1);
  const firstPage = b.reach[0]?.readers || b.readers;
  const deviceTotal = b.devices.reduce((a, d) => a + d.readers, 0);
  const period = days === 400 ? "since counting started" : range.label.toLowerCase();

  return (
    <div className="space-y-8">
      {header}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Time period">
        {RANGES.map((r) => (
          <Link
            key={r.days}
            href={`/admin/release-metrics?days=${r.days}`}
            aria-current={r.days === days ? "page" : undefined}
            className={cn("flex min-h-11 shrink-0 items-center rounded-[3px] px-4 text-sm font-semibold", r.days === days ? "bg-navy text-paper" : "border border-navy/15 bg-white text-ink hover:border-navy/40")}
          >
            {r.label}
          </Link>
        ))}
      </div>

      {/* ---------------- Certificates ---------------- */}
      <section aria-labelledby="rm-cert" className="space-y-4">
        <h2 id="rm-cert" className="flex items-center gap-2 font-display text-xl font-semibold text-ink">
          <Award aria-hidden className="size-5 text-gold-700" /> Certificates
        </h2>
        {!c.released && <Notice tone="info" title="Certificates aren't released yet">Nothing is counted until they are, and the committee looking at them never counts.</Notice>}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Opened theirs" value={`${pct(c.opened, c.with_account)}%`} hint={`${n(c.opened)} of ${n(c.with_account)} people with an account, all time`} />
          <Tile label="Downloaded or printed" value={`${pct(c.downloaded, c.with_account)}%`} hint={`${n(c.downloaded)} people, all time`} />
          <Tile label={`Downloads, ${period}`} value={n(c.downloads + c.prints)} hint={`${n(c.downloads)} saved, ${n(c.prints)} opened to print`}>
            {days < 400 && <Change now={c.downloads + c.prints} before={c.prev_downloads} days={days} />}
          </Tile>
          <Tile label={`Checked on /verify, ${period}`} value={n(c.verifications)} hint={`${n(c.verified_certificates)} different certificates checked by others, all time`}>
            {days < 400 && <Change now={c.verifications} before={c.prev_verifications} days={days} />}
          </Tile>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Panel title={days === 1 ? "Today" : "Per day"}>
            {c.series.some((s) => s.opened || s.downloads || s.verifications) ? (
              <div className="space-y-6">
                <BarChart bars={series(c.series, days, (s) => s.opened, (s) => `${n(s.downloads)} downloads, ${n(s.verifications)} checks on /verify`)} unit="people opened theirs" caption={`People who opened their certificate, per day, ${period}`} height={110} />
                <BarChart bars={series(c.series, days, (s) => s.downloads)} unit="downloads" caption={`Certificate downloads and prints, per day, ${period}`} height={80} />
              </div>
            ) : (
              <p className="text-sm text-slate-700">Nothing counted in this period yet.</p>
            )}
          </Panel>
          <Panel title="Pick-up by certificate">
            <div className="space-y-4">
              {c.kinds.map((k) => (
                <Progress key={k.kind} label={kindLabel(k.kind)} value={k.opened} of={k.people} hint={`${n(k.downloaded)} downloaded`} />
              ))}
              {!c.kinds.length && <p className="text-sm text-slate-700">No certificates issued yet.</p>}
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-navy/10 pt-4 text-sm">
              <div>
                <dt className="text-slate-700">Added to LinkedIn</dt>
                <dd className="font-display text-2xl text-ink tabular-nums">{n(c.linkedin)}</dd>
              </div>
              <div>
                <dt className="text-slate-700">Typical time to open</dt>
                <dd className="font-display text-2xl text-ink tabular-nums">{c.first_open_hours == null ? "–" : hours(c.first_open_hours)}</dd>
              </div>
            </dl>
            {c.people > c.with_account && (
              <p className="mt-3 text-xs text-slate">
                {n(c.people - c.with_account)} more {c.people - c.with_account === 1 ? "certificate goes" : "certificates go"} to people without an account, which the committee sends on, so they aren&apos;t counted here.
              </p>
            )}
          </Panel>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Where /verify checks come from">
            <Ranked unit="checks" empty="No checks by others yet." rows={c.verify_sources.map((s) => ({ key: s.source, label: s.source, value: s.checks }))} />
            <p className="mt-4 text-xs text-slate">Checks by the certificate&apos;s own owner aren&apos;t counted. A check from linkedin.com usually means someone viewed it on a profile.</p>
          </Panel>
          {c.not_opened && (
            <Panel title={`Haven't opened theirs yet (${n(c.not_opened.length)})`}>
              {c.not_opened.length ? (
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-electric-600">Show the list</summary>
                  <ul className="mt-3 max-h-96 divide-y divide-navy/[0.07] overflow-y-auto text-sm">
                    {c.not_opened.map((p) => (
                      <li key={p.serial} className="flex items-baseline justify-between gap-3 py-2">
                        <Link href={`/admin/certificates/${p.serial}`} className="min-w-0 truncate text-ink hover:underline">
                          {p.name}
                        </Link>
                        <span className="shrink-0 text-xs text-slate">{kindLabel(p.kind)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : (
                <p className="text-sm text-slate-700">Everyone with an account has opened theirs.</p>
              )}
              <p className="mt-4 text-xs text-slate">
                Send a reminder from <Link href="/admin/email#certificates" className="font-semibold text-electric-600 hover:underline">Group email</Link>. People whose browser asks not to be tracked show here even if they have opened theirs.
              </p>
            </Panel>
          )}
        </div>
      </section>

      {/* ---------------- Booklet ---------------- */}
      <section aria-labelledby="rm-book" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="rm-book" className="flex items-center gap-2 font-display text-xl font-semibold text-ink">
            <BookOpen aria-hidden className="size-5 text-electric-600" /> Post-conference booklet
          </h2>
          <p className="text-sm text-slate-700">
            All time: <strong className="text-ink">{n(b.all_time.views)}</strong> opens, <strong className="text-ink">{n(b.all_time.downloads)}</strong> downloads
          </p>
        </div>
        {!b.released && <Notice tone="info" title="The booklet isn't released yet">Nothing is counted until the Booklet switch is on, so committee previews don&apos;t count.</Notice>}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Readers" value={n(b.readers)} hint={`${n(b.views)} opens`}>
            {days < 400 && <Change now={b.readers} before={b.prev_readers} days={days} />}
          </Tile>
          <Tile label="PDF downloads" value={n(b.downloads)} hint={`by ${n(b.downloaders)} ${b.downloaders === 1 ? "visitor" : "visitors"}`}>
            {days < 400 && <Change now={b.downloads} before={b.prev_downloads} days={days} />}
          </Tile>
          <Tile label="Pages per reader" value={String(b.pages_per_reader)} hint="Average different pages each reader looked at" />
          <Tile label="Read to the end" value={`${pct(lastPage?.readers ?? 0, firstPage)}%`} hint={`${n(lastPage?.readers ?? 0)} reached the back cover`} />
        </div>

        <Panel title={days === 1 ? "Today" : "Readers per day"}>
          {b.series.some((s) => s.readers || s.downloads) ? (
            <BarChart bars={series(b.series, days, (s) => s.readers, (s) => `${n(s.downloads)} PDF downloads`)} unit="readers" caption={`Booklet readers per day, ${period}`} height={120} />
          ) : (
            <p className="text-sm text-slate-700">Nothing counted in this period yet.</p>
          )}
        </Panel>

        <Panel title="How far people read">
          {b.reach.some((r) => r.readers) ? (
            <BarChart
              bars={b.reach.map((r) => ({ key: String(r.page), label: `Page ${r.page}`, short: String(r.page), value: r.readers, detail: `${pct(r.readers, firstPage)}% of readers` }))}
              unit="readers reached this page"
              caption={`Readers who reached each page of the booklet, ${period}`}
              height={110}
              tickEvery={6}
            />
          ) : (
            <p className="text-sm text-slate-700">No pages read in this period yet.</p>
          )}
          <p className="mt-3 text-xs text-slate">Each bar is how many readers had that page in view. A tall bar further in usually means people jumped there from the contents.</p>
        </Panel>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Where readers come from">
            <Ranked unit="readers" empty="No readers yet." rows={b.referrers.map((r) => ({ key: r.source, label: r.source, value: r.readers }))} />
            <p className="mt-4 text-xs text-slate">&quot;Direct or unknown&quot; covers links inside this website, emails, bookmarks and apps that don&apos;t say where the visitor came from.</p>
          </Panel>
          <Panel title="Devices">
            {deviceTotal ? (
              <ul className="space-y-2.5">
                {b.devices.map((d) => {
                  const D = DEVICE[d.device];
                  return (
                    <li key={d.device} className="flex items-center gap-3 text-sm">
                      <D.icon aria-hidden className="size-4 text-slate" />
                      <span className="flex-1 text-ink">{D.label}</span>
                      <span className="tabular-nums text-ink"><strong>{pct(d.readers, deviceTotal)}%</strong> <span className="text-xs text-slate">({n(d.readers)})</span></span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-slate-700">No readers yet.</p>
            )}
            <p className="mt-4 text-xs text-slate">{pct(b.signed_in_readers, b.readers)}% of readers were signed in to an INSPIRE account.</p>
          </Panel>
        </div>
      </section>

      <p className="text-xs leading-relaxed text-slate">
        Counted without cookies, the same way as Website metrics: booklet readers are an anonymous code that changes every day, so someone who reads on three days counts three times, and IP addresses are never stored.
        Certificate use is linked to the person&apos;s own account so you can see who has picked theirs up. Doing the same thing again within ten minutes counts once. Browsers asking not to be tracked, search engines and bots aren&apos;t counted. Kept for 13 months. All times are UK time.
      </p>
    </div>
  );
}
