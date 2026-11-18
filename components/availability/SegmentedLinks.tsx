import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * A pill of links that act as tabs (the current one is `aria-current`). They replace the history entry, so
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
    <nav aria-label={label} className={cn("flex rounded-full bg-sand p-1", items.length > 3 && "max-sm:grid max-sm:grid-cols-2 max-sm:gap-1 max-sm:rounded-3xl")}>
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          replace
          scroll={false}
          aria-current={active === it.key ? "page" : undefined}
          className={cn(
            "flex min-h-10 flex-1 items-center justify-center rounded-full px-2 font-semibold transition-colors duration-150",
            small ? "text-sm" : "text-[0.95rem]",
            active === it.key ? "bg-surface text-ink shadow-[0_1px_2px_rgba(30,42,38,.12)]" : "text-muted-foreground hover:text-ink",
          )}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}
