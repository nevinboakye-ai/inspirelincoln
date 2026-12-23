"use client";
import { AnimatePresence, m } from "motion/react";
import {
  ArrowUpRight,
  CalendarDays,
  FileText,
  Home,
  Images,
  Info,
  Map as MapIcon,
  MapPin,
  Menu,
  Mail,
  MessageSquareHeart,
  Mic,
  Search,
  LayoutDashboard,
  Handshake,
  Presentation,
  Shapes,
  Trophy,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Announcement } from "@/lib/types";
import { FOOTER_LINKS, NAV, WORK_HREF } from "@/lib/site";
import { cn } from "@/lib/cn";
import { Logo } from "./logo";
import { openCommandPalette } from "./search-launcher";
import { hasSessionCookie } from "@/lib/supabase/session-hint";
import { useScrollLock } from "@/lib/scroll-lock";

/** Pages with a link of their own inside a section, so the section's link isn't lit up there too. */
const NESTED = ["/presenters/work"];

function isActive(pathname: string, href: string) {
  // Links to a part of a page (Winners) never show as the current page.
  if (href.includes("#")) return false;
  const path = href.split("#")[0];
  if (NESTED.some((n) => n !== path && n.startsWith(`${path}/`) && (pathname === n || pathname.startsWith(`${n}/`)))) return false;
  return path === "/"
    ? pathname === "/"
    : pathname === path || pathname.startsWith(`${path}/`);
}

export function SiteHeader({
  edition,
  ribbon,
  siteOpen = true,
  workOpen = false,
}: {
  edition: { year: number; date: string };
  ribbon: Announcement | null;
  siteOpen?: boolean;
  /** The Slides & posters section is switched on. */
  workOpen?: boolean;
}) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [ribbonHidden, setRibbonHidden] = useState(false);
  // Read after hydration so server and browser markup match.
  const [member, setMember] = useState(false);

  const inAccountArea = /^\/(admin|portal|review|judge)/.test(pathname);
  const inAuth = /^\/(login|signup|auth)/.test(pathname);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => setMember(hasSessionCookie()), [pathname]);
  // While the website is closed, only the committee sees the public pages, so
  // everyone else gets a pared-back header with no links into them.
  const [staff, setStaff] = useState(false);
  useEffect(() => {
    if (siteOpen || !member) return;
    let live = true;
    fetch("/api/me/access")
      .then((r) => r.json())
      .then(
        (a: { edit?: boolean; owner?: boolean }) =>
          live && setStaff(Boolean(a.edit || a.owner)),
      )
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [siteOpen, member]);
  const closed = !siteOpen && !staff;

  useEffect(() => {
    try {
      if (ribbon && sessionStorage.getItem(`ribbon-${ribbon.id}`))
        setRibbonHidden(true);
    } catch {}
  }, [ribbon]);

  useScrollLock(menuOpen);

  // The map fills the screen under a fixed-height header, so the ribbon stays off it.
  const onMap = pathname.startsWith("/map");
  const showRibbon = ribbon && !ribbonHidden && !inAccountArea && !onMap;
  const solid = scrolled || inAccountArea || inAuth || onMap;

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50">
        {showRibbon && (
          <div className="relative bg-electric-600 text-white">
            <div className="container-page flex min-h-10 items-center justify-center gap-3 py-2 pr-10 text-center text-[0.8125rem]">
              <span className="hidden rounded-[3px] bg-white/15 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-[0.14em] sm:inline">
                {ribbon.level === "urgent" ? "Urgent" : "Notice"}
              </span>
              <span className="font-medium">{ribbon.title}</span>
            </div>
            <button
              type="button"
              className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center text-white/85 hover:text-white"
              aria-label="Dismiss notice"
              onClick={() => {
                setRibbonHidden(true);
                try {
                  sessionStorage.setItem(`ribbon-${ribbon.id}`, "1");
                } catch {}
              }}
            >
              <X className="size-4" />
            </button>
          </div>
        )}
        <div
          className={cn(
            "border-b transition-[background-color,border-color,backdrop-filter] duration-500",
            solid
              ? "border-white/10 bg-midnight/90 backdrop-blur-xl"
              : "border-transparent bg-transparent",
          )}
        >
          <div className="container-page flex h-[var(--header-h)] items-center gap-3 text-paper 2xl:gap-6">
            <Link
              href={closed ? (member ? "/portal" : "/login") : "/"}
              className="shrink-0 rounded-sm"
              aria-label={closed ? "INSPIRE" : "INSPIRE home"}
            >
              <Logo />
            </Link>

            <nav
              aria-label="Main"
              className={cn("ml-auto hidden", !closed && "lg:block")}
            >
              <ul className="flex items-center gap-1">
                {NAV.filter((item) => workOpen || item.href !== WORK_HREF).map((item) => {
                  const active = isActive(pathname, item.href);
                  if (item.href.includes("#winners"))
                    return (
                      <li key={item.href} className="mr-1 xl:mr-2">
                        <Link
                          href={item.href}
                          className="tap inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-gold/10 px-3 text-[0.78rem] font-semibold text-gold-300 ring-1 ring-gold/40 hover:ring-gold xl:text-[0.85rem]"
                        >
                          <Trophy aria-hidden className="size-3.5" /> {item.label}
                        </Link>
                      </li>
                    );
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "relative flex min-h-11 items-center whitespace-nowrap px-[0.25rem] text-[0.78rem] font-medium transition-colors xl:px-2 xl:text-[0.85rem] 2xl:px-3.5 2xl:text-[0.9rem]",
                          active
                            ? "text-paper"
                            : "text-paper/70 hover:text-paper",
                        )}
                      >
                        {item.label}
                        {active && (
                          <m.span
                            layoutId="nav-indicator"
                            className="absolute inset-x-[0.25rem] -bottom-0.5 h-px bg-cyan xl:inset-x-2 2xl:inset-x-3.5"
                          />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="ml-auto flex items-center gap-2 lg:ml-2">
              {!closed && (
                <button
                  type="button"
                  onClick={openCommandPalette}
                  className="flex size-11 items-center justify-center rounded-full border border-white/12 text-paper/75 transition-colors hover:border-white/30 hover:text-paper"
                  aria-label="Search the site"
                >
                  <Search aria-hidden className="size-4" />
                </button>
              )}
              {!member && (
                <Link
                  href="/signup"
                  className="hidden min-h-11 items-center whitespace-nowrap px-2 text-sm font-medium text-paper/75 underline-offset-4 transition-colors hover:text-paper hover:underline xl:flex xl:px-3"
                >
                  Register
                </Link>
              )}
              <Link
                href={member ? "/portal" : "/login"}
                className="hidden min-h-11 items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-paper px-4 font-ui text-sm font-semibold text-midnight transition-colors hover:bg-white sm:flex xl:px-5"
              >
                {member ? (
                  <>
                    <LayoutDashboard aria-hidden className="size-4" /> My Hub
                  </>
                ) : (
                  <>
                    Log in <ArrowUpRight aria-hidden className="size-4" />
                  </>
                )}
              </Link>
              {!closed && (
                <button
                  type="button"
                  onClick={() => setMenuOpen(true)}
                  className="flex size-11 items-center justify-center rounded-full border border-white/15 lg:hidden"
                  aria-label="Open menu"
                  aria-expanded={menuOpen}
                  aria-controls="mobile-nav"
                >
                  <Menu className="size-5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <MobileMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        pathname={pathname}
        member={member}
        workOpen={workOpen}
      />
      {!pathname.startsWith("/admin") && !pathname.startsWith("/judge") && !inAuth && !closed && (
        <BottomBar pathname={pathname} />
      )}
    </>
  );
}

/**
 * Thumb-reach navigation for phones. The conference is over, so the bar leads
 * to the people and the photos rather than the programme and map.
 */
function BottomBar({ pathname }: { pathname: string }) {
  const tabs = [
    { href: "/", label: "Home", icon: Home },
    { href: "/presenters", label: "Winners", icon: Trophy },
    { href: "/speakers", label: "Speakers", icon: Mic },
    { href: "/gallery", label: "Gallery", icon: Images },
    { href: "/portal", label: "My Hub", icon: LayoutDashboard },
  ];
  return (
    <nav
      aria-label="Quick links"
      className="fixed inset-x-3 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-40 rounded-[1.4rem] border border-white/10 bg-midnight/90 shadow-[0_18px_40px_-12px_rgb(12_24_44/0.6)] backdrop-blur-xl lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {tabs.map((t) => {
          const active = isActive(pathname, t.href);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "tap flex min-h-[3.75rem] flex-col items-center justify-center gap-0.5 font-ui text-[0.66rem] font-semibold",
                  active ? "text-paper" : "text-paper/60",
                )}
              >
                <span className="relative grid h-8 w-12 place-items-center">
                  {active && (
                    <m.span
                      layoutId="bottom-tab"
                      aria-hidden
                      className="absolute inset-0 rounded-full bg-gold/20 ring-1 ring-gold/40"
                      transition={{ type: "spring", stiffness: 500, damping: 38 }}
                    />
                  )}
                  <t.icon
                    aria-hidden
                    className={cn("relative size-5", active && "text-gold-300")}
                    strokeWidth={active ? 2.25 : 1.75}
                  />
                </span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function MobileMenu({
  open,
  onClose,
  pathname,
  member,
  workOpen,
}: {
  open: boolean;
  onClose: () => void;
  pathname: string;
  member: boolean;
  workOpen: boolean;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && panelRef.current) {
        const focusable =
          panelRef.current.querySelectorAll<HTMLElement>("a, button");
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const tiles = [
    { label: "Winners", href: "/presenters#winners", icon: Trophy, hot: true },
    { label: "Presenters", href: "/presenters", icon: Presentation },
    ...(workOpen ? [{ label: "Slides & posters", href: WORK_HREF, icon: FileText }] : []),
    { label: "Speakers", href: "/speakers", icon: Mic },
    { label: "Workshops", href: "/workshops", icon: Shapes },
    { label: "Gallery", href: "/gallery", icon: Images },
    { label: "Feedback", href: "/portal/after", icon: MessageSquareHeart },
    { label: "Sponsors", href: "/sponsors", icon: Handshake },
    { label: "About", href: "/about", icon: Info },
    { label: "Contact", href: "/contact", icon: Mail },
  ];
  const archive = [
    { label: "Programme", href: "/programme", icon: CalendarDays },
    { label: "Campus map", href: "/map", icon: MapIcon },
    { label: "Venue & FAQs", href: "/conference", icon: MapPin },
  ];

  return (
    <AnimatePresence>
      {open && (
        <m.div
          id="mobile-nav"
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="Site menu"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[60] bg-midnight flex flex-col overflow-y-auto text-paper lg:hidden"
        >
          <div className="container-page flex h-[var(--header-h)] shrink-0 items-center justify-between">
            <Link href="/" onClick={onClose} aria-label="INSPIRE home">
              <Logo />
            </Link>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="flex size-11 items-center justify-center rounded-full border border-white/20"
              aria-label="Close menu"
            >
              <X className="size-5" />
            </button>
          </div>
          <nav aria-label="Mobile" className="container-page flex-1 py-4">
            <ul className="grid grid-cols-3 gap-2">
              {tiles.map((l, i) => {
                const on = isActive(pathname, l.href);
                return (
                  <m.li
                    key={l.href}
                    initial={{ opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ delay: 0.03 * i, duration: 0.3 }}
                  >
                    <Link
                      href={l.href}
                      onClick={onClose}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "tap flex aspect-[1/0.9] flex-col justify-between rounded-[6px] p-3 font-display text-[1.05rem] leading-tight",
                        l.hot
                          ? "bg-gold text-midnight"
                          : on
                            ? "bg-paper text-midnight"
                            : "border border-white/10 bg-white/[0.06] text-paper",
                      )}
                    >
                      <l.icon aria-hidden className={cn("size-5", !l.hot && !on && "text-gold-300")} />
                      {l.label}
                    </Link>
                  </m.li>
                );
              })}
            </ul>
            <p className="eyebrow mt-6 text-[0.62rem] text-paper/50">From the day</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {archive.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    onClick={onClose}
                    className="tap inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/15 px-3.5 text-sm text-paper/80 hover:text-paper"
                  >
                    <l.icon aria-hidden className="size-3.5" /> {l.label}
                  </Link>
                </li>
              ))}
            </ul>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-paper/60">
              {FOOTER_LINKS.legal.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    onClick={onClose}
                    className="inline-flex min-h-10 items-center underline-offset-4 hover:underline"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="container-page shrink-0 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-2">
            <Link
              href={member ? "/portal" : "/login"}
              onClick={onClose}
              className="flex min-h-11 items-center justify-center gap-2 rounded-[4px] bg-gold hover:bg-gold-300 font-ui font-semibold text-midnight"
            >
              {member ? (
                <>
                  <LayoutDashboard aria-hidden className="size-4" /> My Hub
                </>
              ) : (
                <>
                  <UserRound aria-hidden className="size-4" /> Log in
                </>
              )}
            </Link>
            {!member && (
              <p className="mt-2 text-center text-sm text-paper/70">
                Not on the delegate list?{" "}
                <Link
                  href="/signup"
                  onClick={onClose}
                  className="inline-flex min-h-10 items-center font-semibold text-paper underline decoration-white/40 underline-offset-4"
                >
                  Register
                </Link>
              </p>
            )}
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
