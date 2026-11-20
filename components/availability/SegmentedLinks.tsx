import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * A segmented control of links that act as tabs (a deep-sea outline; the current one is filled deep sea with sunshine text) (the current one is `aria-current`). They replace the history entry, so
 * switching tabs on a page never piles up browser history (the page's close X goes back to where you came from).
 */
export function SegmentedLinks({
  label,
  active,
  items,
  small = false,
}: {
  label: string;
  active: string;
  items: { key: string; label: string; href: string }[];
  small?: boolean;
}) {
  return (
    // Four or more items would squeeze on a phone, so they sit in two rows there.
    <nav aria-label={label} className={cn("flex overflow-hidden rounded-xl border-2 border-ink", items.length > 3 && "max-sm:grid max-sm:grid-cols-2")}>
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          replace
          scroll={false}
          aria-current={active === it.key ? "page" : undefined}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center px-2 font-display font-semibold no-underline transition-colors duration-150",
            small ? "text-sm" : "text-[0.95rem]",
            active === it.key ? "bg-ink text-sun hover:text-sun" : "bg-surface text-ink hover:bg-sand hover:text-ink",
          )}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}
