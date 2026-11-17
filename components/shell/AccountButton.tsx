"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { MemberAvatar } from "./MemberAvatar";
import { KEY_PREVIOUS, closeTarget } from "@/lib/nav";

/**
 * The header's right side. Normally the member's avatar (a link to their account page); on the account
 * page and everything under it, a round close button that goes back to where they came from, or Home if
 * this tab has no earlier page inside Hangtime. Admins get a dot on the avatar while any suggestion is New.
 */
export function AccountButton({
  account,
  me,
  newSuggestions,
}: {
  account: boolean; // currently on /settings or below
  me: { name: string; color: string; avatarUrl?: string | null };
  newSuggestions: number;
}) {
  const router = useRouter();

  if (account) {
    const close = () => {
      let previous: string | null = null;
      try {
        previous = sessionStorage.getItem(KEY_PREVIOUS);
      } catch {
        /* private mode: treat as no earlier page */
      }
      if (closeTarget(previous) === "back") router.back();
      else router.push("/");
    };
    return (
      <button
        type="button"
        aria-label="Close"
        onClick={close}
        className="flex size-11 items-center justify-center rounded-full bg-sand text-ink transition-colors duration-150 hover:bg-sand/70"
      >
        <X className="size-5" aria-hidden />
      </button>
    );
  }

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
