import Image from "next/image";
import Link from "next/link";
import { ArrowRight, LayoutDashboard, LogIn, Trophy } from "lucide-react";
import { formatEventDate } from "@/lib/time";
import type { Edition, StudentPresenter } from "@/lib/types";
import { initials } from "@/lib/card";
import { GateKeeper } from "./gate-keeper";

export const GATE_KEY = "inspire-gate-v3";

/*
 * The welcome screen, in the post-conference look: a thank-you, the prize
 * winners' faces, and three ways in (the winners, the website, or My Hub).
 *
 * Runs as the page is parsed, before any of the site's JavaScript, so the gate
 * appears with the first paint and its buttons work straight away.
 * Shown at the start of every visit to the homepage (once per browser tab, so
 * going back to the homepage during a visit doesn't show it again). People who
 * are signed in are offered their account hub instead of "Sign in".
 * Add ?gate to the address to see it again.
 */
const script = `(function(){
if(typeof HTMLDialogElement!=='function')return;
var force=/[?&]gate\\b/.test(location.search),seen=null;
try{seen=sessionStorage.getItem('${GATE_KEY}')}catch(e){}
if(!force&&seen)return;
var root=document.documentElement,done=false;
var signedIn=/(?:^|;\\s*)sb-[^=]+-auth-token(?:\\.\\d+)?=/.test(document.cookie);
if(signedIn)root.classList.add('gate-member');
function gate(){return document.getElementById('intro-gate')}
function remember(){done=true;try{sessionStorage.setItem('${GATE_KEY}','1')}catch(e){}}
function leave(){var d=gate();remember();if(!d||d.classList.contains('is-leaving'))return;d.classList.add('is-leaving');
var quick=matchMedia('(prefers-reduced-motion: reduce)').matches;setTimeout(function(){d.close()},quick?0:620)}
function show(){var d=gate();if(done||!d||d.open)return;root.classList.add('gate-open');d.showModal();
if(signedIn){var h=d.querySelector('[data-gate=hub]');if(h)h.focus()}}
// Listeners sit on the document, so they still work if the page is re-rendered.
document.addEventListener('cancel',function(e){if(e.target===gate()){e.preventDefault();leave()}},true);
document.addEventListener('close',function(e){if(e.target!==gate())return;root.classList.remove('gate-open');var m=document.getElementById('main');if(m)m.focus({preventScroll:true})},true);
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-gate]');if(!t)return;
if(t.getAttribute('data-gate')==='enter'){e.preventDefault();leave()}else{remember();root.classList.remove('gate-open')}});
window.__inspireGate=show;show();
})();`;

// [left %, size px, seconds to rise, head start]: fixed so server and browser match.
const MOTES: [number, number, number, number][] = [
  [6, 3, 19, 2], [14, 2, 24, 11], [22, 4, 21, 6], [31, 2, 27, 15], [39, 3, 18, 9], [47, 2, 25, 1],
  [55, 3, 22, 13], [63, 2, 20, 4], [71, 4, 26, 17], [79, 2, 19, 8], [87, 3, 23, 12], [94, 2, 21, 3],
];

/** White versions of the partner logos, for the dark intro screen. */
const PARTNERS = [
  { name: "University of Lincoln", src: "/partners/lincoln.png", w: 182, className: "h-6 w-auto sm:h-7", text: true },
  { name: "University of Nottingham", src: "/partners/nottingham.png", w: 529, className: "h-4 w-auto sm:h-[1.1rem]", text: false },
  { name: "University of East Anglia", src: "/partners/uea.png", w: 268, className: "h-[1.1rem] w-auto sm:h-5", text: false },
  { name: "University of Leicester", src: "/partners/leicester.png", w: 600, className: "h-4 w-auto sm:h-[1.1rem]", text: false },
];

/** The welcome screen: a thank-you after the conference, then the winners, the website or My Hub. */
export function IntroGate({ edition, winners = [] }: { edition: Edition; winners?: StudentPresenter[] }) {
  const quarters = ["inset(0 50% 50% 0)", "inset(0 0 50% 50%)", "inset(50% 50% 0 0)", "inset(50% 0 0 50%)"];
  const faces = winners.slice(0, 4);
  const date = formatEventDate(edition.date, { weekday: undefined, month: "short" });

  return (
    <>
      <dialog id="intro-gate" aria-labelledby="gate-title" aria-describedby="gate-desc" className="gate" suppressHydrationWarning>
        <div className="gate-panel afterglow noise relative isolate flex min-h-full flex-col">
          {/* Atmosphere: the campus drawn faintly, warm light, and motes rising like confetti */}
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
            <div className="animate-drift absolute -inset-[15%] bg-[radial-gradient(ellipse_45%_40%_at_50%_36%,rgba(239,123,85,0.22),transparent_70%)]" />
            <div className="gate-map absolute inset-0 bg-[url('/map/campus-outline.svg')] bg-cover bg-center [mask-image:radial-gradient(ellipse_70%_65%_at_50%_45%,black_20%,transparent_75%)]" />
            <div className="quarter-lattice absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_at_50%_40%,black,transparent_70%)]" />
            {MOTES.map(([left, size, dur, delay], n) => (
              <span
                key={n}
                className={`gate-mote absolute bottom-[-2%] rounded-full ${n % 3 === 0 ? "bg-ember-300" : n % 3 === 1 ? "bg-gold-300" : "bg-cyan"}`}
                style={{ left: `${left}%`, width: size + 1, height: size + 1, animationDuration: `${dur}s`, animationDelay: `-${delay}s` }}
              />
            ))}
          </div>

          <div className="container-page flex flex-1 flex-col items-center justify-center py-6 text-center sm:py-10">
            {/* The conference mark, assembled one quarter at a time inside turning rings */}
            <div className="gate-crest relative mx-auto grid aspect-square w-[min(16vw,60px)] place-items-center sm:w-[80px]">
              <div aria-hidden className="gate-ring absolute -inset-[18%] rounded-full border border-gold-300/25" />
              <div aria-hidden className="gate-ring-slow absolute -inset-[40%] rounded-full border border-dashed border-ember-300/20" />
              <div aria-hidden className="gate-glow absolute inset-[-6%] rounded-full bg-ember/20 blur-2xl" />
              <div className="gate-crest-img relative aspect-[127/154] w-[78%]">
                {quarters.map((clip, n) => (
                  <div key={clip} aria-hidden className="enter-pop absolute inset-0" style={{ clipPath: clip, animationDelay: `${120 + n * 120}ms` }}>
                    <Image src="/brand/conference-mark-white.png" alt="" fill priority sizes="170px" className="object-contain" />
                  </div>
                ))}
              </div>
            </div>

            <p className="gate-eyebrow enter-up mt-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 font-ui text-[0.6rem] font-semibold uppercase tracking-[0.2em] text-paper/80 backdrop-blur [animation-delay:600ms] sm:mt-8 sm:text-[0.68rem]">
              <span aria-hidden className="size-1.5 rounded-full bg-ember" />
              That&apos;s a wrap · {date}
            </p>
            <h2 id="gate-title" className="mt-3 whitespace-nowrap font-display text-[min(13vw,3.6rem)] font-bold leading-[0.92] tracking-[-0.04em] sm:text-[5.5rem] lg:text-[6.5rem]">
              <span className="block overflow-hidden pb-[0.06em]">
                <span className="enter-rise block [animation-delay:680ms]">
                  INSPIRE <span className="text-afterglow">{edition.year}</span>
                </span>
              </span>
            </h2>
            <p className="enter-up mt-1 font-accent text-[clamp(1.15rem,5.6vw,2.1rem)] italic leading-tight text-gold-300 [animation-delay:780ms] sm:mt-2">
              Thank you for an inspiring day.
            </p>
            <p id="gate-desc" className="enter-up mt-2 max-w-sm text-[0.75rem] text-paper/70 [animation-delay:900ms] sm:text-[0.85rem]">
              The National Medical Research Conference at {edition.venueName}. The winners have been announced.
            </p>

            {/* Heartbeat, drawn across the gate in gold */}
            <svg aria-hidden viewBox="0 0 600 60" preserveAspectRatio="none" fill="none" className="gate-beat-svg mt-1 h-6 w-full max-w-xs sm:mt-3 sm:h-8 sm:max-w-sm">
              <path
                pathLength={1}
                className="gate-beat"
                d="M0 30 h150 l8 -6 l8 6 h16 l6 8 l9 -32 l10 40 l7 -16 h22 q12 -12 24 0 h340"
                stroke="rgb(230 201 127 / 0.5)"
                strokeWidth="1.5"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              <path
                pathLength={1}
                className="gate-tracer"
                d="M0 30 h150 l8 -6 l8 6 h16 l6 8 l9 -32 l10 40 l7 -16 h22 q12 -12 24 0 h340"
                stroke="#f6a98a"
                strokeWidth="2.25"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            <div className="enter-up mt-3 grid w-full max-w-sm gap-2 [animation-delay:1050ms] sm:mt-5 sm:max-w-md sm:gap-2.5">
              {/* Straight to the winners: leaves the gate and opens the Presenters page. */}
              <Link
                href="/presenters#winners"
                data-gate="winners"
                className="shine group flex min-h-[3.5rem] items-center gap-3 rounded-full bg-gradient-to-r from-gold-300 to-ember py-2 pl-2 pr-5 text-left text-midnight transition-[transform,box-shadow] duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-0.5 hover:shadow-[0_24px_60px_-24px_rgba(239,123,85,0.8)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-300 sm:min-h-16"
              >
                {faces.length > 0 ? (
                  <span aria-hidden className="flex shrink-0 -space-x-2.5">
                    {faces.map((p) => (
                      <span key={p.id} className="block size-9 overflow-hidden rounded-full bg-midnight ring-2 ring-gold-300 sm:size-10">
                        {p.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.photoUrl} alt="" className="size-full object-cover" loading="eager" decoding="async" />
                        ) : (
                          <span className="grid size-full place-items-center text-[0.65rem] font-bold text-paper">{initials(p.fullName)}</span>
                        )}
                      </span>
                    ))}
                  </span>
                ) : (
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-midnight/90 text-gold-300">
                    <Trophy className="size-4" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[1.05rem] font-bold leading-tight tracking-[-0.02em] sm:text-lg">Meet the winners</span>
                  <span className="block text-[0.7rem] font-medium text-midnight/75 sm:text-[0.75rem]">
                    {faces.length ? `${winners.length} prize-winning talks and posters` : "The prize-winning talks and posters"}
                  </span>
                </span>
                <ArrowRight aria-hidden className="size-4 shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
              </Link>

              <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                <button
                  type="button"
                  data-gate="enter"
                  autoFocus
                  className="group flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/[0.06] px-4 font-ui text-sm font-semibold text-paper backdrop-blur-sm transition-[transform,border-color,background-color] duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-0.5 hover:border-white/60 hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-300 sm:min-h-14"
                >
                  Visit the website
                </button>
                <Link
                  href="/login"
                  data-gate="signin"
                  className="gate-guest group flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/[0.06] px-4 font-ui text-sm font-semibold text-paper backdrop-blur-sm transition-[transform,border-color,background-color] duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-0.5 hover:border-white/60 hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-300 sm:min-h-14"
                >
                  <LogIn aria-hidden className="size-4 text-gold-300" /> Log in
                </Link>
                {/* Shown instead of "Log in" when this browser is already signed in. */}
                <Link
                  href="/portal"
                  data-gate="hub"
                  className="gate-member-only group flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/[0.06] px-4 font-ui text-sm font-semibold text-paper backdrop-blur-sm transition-[transform,border-color,background-color] duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-0.5 hover:border-white/60 hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-300 sm:min-h-14"
                >
                  <LayoutDashboard aria-hidden className="size-4 text-gold-300" /> My Hub
                </Link>
              </div>
            </div>
            <p className="enter-fade mt-3 text-[0.72rem] text-paper/70 [animation-delay:1250ms] sm:mt-4 sm:text-[0.78rem]">
              <span className="gate-guest">Photos and feedback are in My Hub. </span>
              <span className="gate-member-only">Photos from the day and your feedback form are waiting in My Hub. </span>
            </p>
          </div>

          <section aria-labelledby="gate-partners" className="gate-partners enter-fade container-page pb-4 text-center [animation-delay:1350ms]">
            <h3 id="gate-partners" className="font-ui text-[0.58rem] font-semibold uppercase tracking-[0.24em] text-paper/55">Partner universities</h3>
            <ul className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 sm:gap-x-8">
              {PARTNERS.map((u) => (
                <li key={u.name} className="flex items-center gap-2.5 opacity-80 transition-opacity duration-300 hover:opacity-100">
                  <img src={u.src} alt={u.text ? "" : u.name} width={u.w} height={160} className={u.className} loading="eager" decoding="async" />
                  {u.text && <span className="text-left font-display text-[0.62rem] font-semibold leading-tight text-paper">University<br />of Lincoln</span>}
                </li>
              ))}
            </ul>
          </section>

          <p className="enter-fade pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-center text-xs text-paper/60 [@media(hover:none)]:hidden [animation-delay:1400ms]">
            Press Esc to go straight to the website
          </p>
        </div>
      </dialog>
      <script dangerouslySetInnerHTML={{ __html: script }} />
      <GateKeeper />
    </>
  );
}
