import Link from "next/link";
import { MemberAvatar } from "./MemberAvatar";

/**
 * The header's right side: the member's avatar, a link to their account page. (On the account pages and
 * My schedule the header shows a CloseButton instead.) Admins get a dot on the avatar while any suggestion
 * is New.
 */
export function AccountButton({
  me,
  newSuggestions,
}: {
  me: { name: string; color: string; avatarUrl?: string | null };
  newSuggestions: number;
}) {
  return (
    <Link
      href="/settings"
      aria-label="Your account"
      className="relative flex size-11 items-center justify-center rounded-full border-2 border-white shadow-[0_1px_2px_rgba(30,42,38,.12)] transition-transform duration-150 hover:scale-105"
      style={{ background: me.color }}
    >
      <MemberAvatar name={me.name} color={me.color} size={40} src={me.avatarUrl} />
      {newSuggestions > 0 && (
        <span
          role="img"
          aria-label={`${newSuggestions} new ${newSuggestions === 1 ? "suggestion" : "suggestions"}`}
          className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-terracotta-deep ring-2 ring-white"
        />
      )}
    </Link>
  );
}
