import type { Presentation } from "@/lib/types";

/** Decks, posters and universities, under the page title. */
export function WorkStats({ items }: { items: Presentation[] }) {
  const stats = [
    { n: items.filter((p) => p.kind === "oral").length, one: "slide deck", many: "slide decks" },
    { n: items.filter((p) => p.kind === "poster").length, one: "poster", many: "posters" },
    { n: new Set(items.map((p) => p.institution?.trim().toLowerCase()).filter(Boolean)).size, one: "university", many: "universities" },
  ].filter((s) => s.n > 0);
  return (
    <ul className="mt-4 flex flex-wrap gap-2 sm:mt-8 sm:gap-3">
      {stats.map((s) => (
        <li key={s.many} className="flex items-baseline gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 backdrop-blur-sm sm:gap-2 sm:px-4 sm:py-2">
          <span className="font-display text-xl tabular-nums text-gold-300 sm:text-2xl">{s.n}</span>
          <span className="text-xs text-paper/75 sm:text-sm">{s.n === 1 ? s.one : s.many}</span>
        </li>
      ))}
    </ul>
  );
}
