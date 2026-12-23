import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ChevronRight, ExternalLink } from "lucide-react";
import { CommitteePhoto } from "@/components/about/committee";
import { getCommittee } from "@/lib/data/content";
import { committeeHref, committeeOrder, committeeSlug, contributionList, firstName, teamLabel } from "@/lib/committee";
import type { CommitteeMember } from "@/lib/types";
import { cn } from "@/lib/cn";

export const revalidate = 300;

const GROUP_LABEL = { executive: "Executive committee", supporting: "Supporting committee" } as const;

async function find(slug: string) {
  const all = committeeOrder(await getCommittee());
  const i = all.findIndex((m) => committeeSlug(m) === slug);
  return { all, i, member: i < 0 ? null : all[i] };
}

export async function generateStaticParams() {
  return (await getCommittee()).map((m) => ({ slug: committeeSlug(m) }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { member } = await find((await params).slug);
  if (!member) return { title: "Committee member not found" };
  return {
    title: `${member.name}, ${member.role}`,
    description: member.bio?.slice(0, 160) ?? `${member.role} on the INSPIRE ${GROUP_LABEL[member.group].toLowerCase()}.`,
    alternates: { canonical: committeeHref(member) },
    openGraph: member.photoUrl ? { images: [member.photoUrl] } : undefined,
  };
}

export default async function CommitteeMemberPage({ params }: { params: Promise<{ slug: string }> }) {
  const { all, i, member: p } = await find((await params).slug);
  if (!p) notFound();
  const exec = p.group === "executive";
  const contributions = contributionList(p.contributions);
  // The rest of their team: the executive, or their own supporting team.
  const sameTeam = (m: CommitteeMember) => m.group === p.group && (exec || (m.team ?? "supporting_committee") === (p.team ?? "supporting_committee"));
  const team = all.filter((m) => sameTeam(m) && m.id !== p.id);
  const teamName = exec ? "the executive committee" : `the ${teamLabel(p.team)}`;
  const prev = all.length > 1 ? all[(i - 1 + all.length) % all.length] : null;
  const next = all.length > 1 ? all[(i + 1) % all.length] : null;
  const first = firstName(p.name);

  return (
    <article>
      <header className="surface-midnight relative overflow-hidden pb-10 pt-28 sm:pb-16 sm:pt-40">
        <div aria-hidden className="grid-lines absolute inset-0 opacity-60" />
        <div aria-hidden className="absolute -right-40 -top-40 size-[34rem] rounded-full bg-electric-600/20 blur-3xl" />
        <div className="container-page relative grid gap-7 sm:gap-10 lg:grid-cols-12 lg:items-end">
          <div className="flex items-end gap-4 lg:col-span-4 lg:block">
            <CommitteePhoto member={p} priority sizes="(min-width: 1024px) 33vw, 40vw" className="aspect-[4/5] w-36 shrink-0 rounded-2xl ring-1 ring-white/10 sm:w-56 lg:w-full" />
          </div>
          <div className="lg:col-span-8">
            <Link href={exec ? "/about#committee" : "/about#supporting"} className="inline-flex min-h-11 items-center gap-2 text-sm text-paper/65 hover:text-paper">
              <ArrowLeft aria-hidden className="size-4" /> The committee
            </Link>
            <p className="mt-4 flex flex-wrap items-center gap-2">
              <span className={cn("rounded-full px-3 py-1 font-ui text-xs font-semibold", exec ? "bg-gold text-midnight" : "bg-white/15 text-paper")}>{GROUP_LABEL[p.group]}</span>
              {!exec && p.team && p.team !== "supporting_committee" && <span className="rounded-full border border-white/20 px-3 py-1 font-ui text-xs font-semibold text-paper/85">{teamLabel(p.team)}</span>}
              <span className="font-ui text-xs font-semibold uppercase tracking-[0.18em] text-paper/55">INSPIRE 2026</span>
            </p>
            <h1 className="mt-4 text-display-lg font-normal">{p.name}</h1>
            <p className="mt-3 font-display text-xl italic text-gold-300 sm:text-2xl">{p.role}</p>
            {(p.institution || p.yearOfStudy) && <p className="mt-2 text-base text-paper/70 sm:text-lg">{[p.institution, p.yearOfStudy].filter(Boolean).join(" · ")}</p>}
            {p.links.length > 0 && (
              <ul className="mt-6 flex flex-wrap gap-2.5">
                {p.links.map((l) => (
                  <li key={l.url}>
                    <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/20 px-4 text-sm font-medium hover:border-white/45">
                      {l.label} <ExternalLink aria-hidden className="size-3.5" />
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </header>

      <div className="bg-paper py-10 sm:py-20">
        <div className="container-page grid gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-7">
            <section aria-labelledby="bio">
              <h2 id="bio" className="eyebrow text-electric-600">
                About {first}
              </h2>
              <div className="prose-inspire mt-4 [&>p+p]:mt-4">
                {p.bio ? p.bio.split(/\n{2,}/).map((t, k) => <p key={k}>{t}</p>) : <p className="text-slate">Biography to follow.</p>}
              </div>
            </section>

            {contributions.length > 0 && (
              <section aria-labelledby="contributions" className="mt-10 sm:mt-14">
                <h2 id="contributions" className="eyebrow text-electric-600">
                  Contributions to INSPIRE 2026
                </h2>
                <ol className="mt-4 divide-y divide-navy/[0.08] overflow-hidden rounded-2xl border border-navy/10 bg-white">
                  {contributions.map((c, k) => (
                    <li key={k} className="flex gap-4 p-4 sm:gap-5 sm:p-5">
                      <span aria-hidden className="w-7 shrink-0 font-display text-2xl font-light leading-none tabular-nums text-gold-700">
                        {String(k + 1).padStart(2, "0")}
                      </span>
                      <span className="text-[0.98rem] leading-relaxed text-ink">{c}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>

          <aside className="lg:col-span-4 lg:col-start-9">
            {team.length > 0 && (
              <>
                <h2 className="eyebrow text-electric-600">Also on {teamName}</h2>
                <ul className="mt-4 space-y-2">
                  {team.map((m) => (
                    <li key={m.id}>
                      <MiniCard m={m} />
                    </li>
                  ))}
                </ul>
              </>
            )}
            {all.some((m) => m.group !== p.group) && (
              <Link href={exec ? "/about#supporting" : "/about#committee"} className="mt-4 flex min-h-11 items-center justify-between rounded-xl bg-midnight px-4 py-3 text-sm font-semibold text-paper hover:bg-navy">
                Meet the {exec ? "supporting committee" : "executive committee"} <ChevronRight aria-hidden className="size-4" />
              </Link>
            )}
          </aside>
        </div>

        {prev && next && (
          <div className="container-page mt-12 sm:mt-20">
          <nav aria-label="More of the committee" className="grid grid-cols-2 gap-3 border-t border-navy/10 pt-6">
            <Link href={committeeHref(prev)} className="group flex min-w-0 items-center gap-3 rounded-xl p-2 hover:bg-white">
              <ArrowLeft aria-hidden className="size-4 shrink-0 text-slate transition-transform group-hover:-translate-x-0.5" />
              <span className="min-w-0">
                <span className="block text-xs text-slate">Previous</span>
                <span className="block truncate font-display text-base text-ink sm:text-lg">{prev.name}</span>
              </span>
            </Link>
            <Link href={committeeHref(next)} className="group flex min-w-0 items-center justify-end gap-3 rounded-xl p-2 text-right hover:bg-white">
              <span className="min-w-0">
                <span className="block text-xs text-slate">Next</span>
                <span className="block truncate font-display text-base text-ink sm:text-lg">{next.name}</span>
              </span>
              <ArrowRight aria-hidden className="size-4 shrink-0 text-slate transition-transform group-hover:translate-x-0.5" />
            </Link>
          </nav>
          </div>
        )}
      </div>
    </article>
  );
}

function MiniCard({ m }: { m: CommitteeMember }) {
  return (
    <Link href={committeeHref(m)} className="group flex items-center gap-3 rounded-xl border border-navy/10 bg-white p-2 pr-3 hover:border-navy/25">
      <CommitteePhoto member={m} sizes="48px" className="size-12 shrink-0 rounded-lg [&>span]:text-lg" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-base leading-tight text-ink group-hover:text-electric-600">{m.name}</span>
        <span className="block truncate text-xs text-slate-700">{m.role}</span>
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-slate" />
    </Link>
  );
}
