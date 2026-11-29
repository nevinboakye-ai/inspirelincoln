"use client";
import { m } from "motion/react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type TabItem = {
  /** Also the address hash, so old links such as /conference#faqs still open the right tab. */
  id: string;
  label: string;
  icon?: ReactNode;
  content: ReactNode;
};

/**
 * Sections of a page as tabs, so a long page becomes one short screen at a
 * time. The tab list scrolls sideways on phones and sticks under the header.
 */
export function Tabs({ items, label, className, sticky = true }: { items: TabItem[]; label: string; className?: string; sticky?: boolean }) {
  const [active, setActive] = useState(items[0]?.id);
  const uid = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fromHash = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      if (items.some((t) => t.id === h)) {
        setActive(h);
        requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
      }
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [items]);

  // Keep the chosen tab in view in the sideways-scrolling list.
  useEffect(() => {
    const btn = listRef.current?.querySelector<HTMLElement>(`[data-tab="${active}"]`);
    btn?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  const choose = (id: string) => {
    setActive(id);
    try {
      history.replaceState(null, "", `#${id}`);
    } catch {}
    const t = top.current;
    if (t && t.getBoundingClientRect().top < 0) t.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const n = items.length;
    const to = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    choose(items[to].id);
    listRef.current?.querySelector<HTMLElement>(`[data-tab="${items[to].id}"]`)?.focus();
  };

  return (
    <div className={className}>
      <div ref={top} className="scroll-mt-[calc(var(--header-h)+8px)]" />
      <div className={cn("z-30 -mx-5 px-5 py-2 sm:mx-0 sm:px-0", sticky && "sticky top-[var(--header-h)] bg-paper/90 backdrop-blur-md")}>
        <div ref={listRef} role="tablist" aria-label={label} className="snap-row flex gap-1.5 overflow-x-auto">
          {items.map((t, i) => {
            const on = t.id === active;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                data-tab={t.id}
                id={`${uid}-${t.id}-tab`}
                aria-selected={on}
                aria-controls={`${uid}-${t.id}`}
                tabIndex={on ? 0 : -1}
                onClick={() => choose(t.id)}
                onKeyDown={(e) => onKey(e, i)}
                className={cn(
                  "tap relative flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 font-ui text-sm font-semibold transition-colors",
                  on ? "text-paper" : "bg-white text-slate-700 ring-1 ring-navy/10 hover:text-ink",
                )}
              >
                {on && <m.span layoutId={`${uid}-pill`} className="absolute inset-0 rounded-full bg-midnight" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                {t.icon && <span className={cn("relative [&>svg]:size-4", on && "text-gold-300")}>{t.icon}</span>}
                <span className="relative whitespace-nowrap">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      {items.map((t) => (
        <div key={t.id} role="tabpanel" id={`${uid}-${t.id}`} aria-labelledby={`${uid}-${t.id}-tab`} hidden={t.id !== active} className="pt-4 sm:pt-6">
          {t.content}
        </div>
      ))}
    </div>
  );
}
