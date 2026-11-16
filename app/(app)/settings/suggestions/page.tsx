import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { SuggestionInbox } from "@/components/suggestions/SuggestionInbox";
import { requireMember } from "@/lib/auth";
import { getAllSuggestions, getMembers } from "@/lib/data";

export const metadata: Metadata = { title: "Suggestions inbox" };

export default async function SuggestionsInboxPage() {
  const { profile } = await requireMember("/settings/suggestions");
  if (!profile.is_admin) notFound();

  const [list, members] = await Promise.all([getAllSuggestions(), getMembers()]);
  const names = new Map(members.map((m) => [m.id, m.display_name]));
  const items = list.map((s) => ({ ...s, author: names.get(s.created_by) ?? "Someone" }));

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <Link href="/settings" className="inline-flex items-center gap-1 text-sm text-cypress underline-offset-4 hover:underline">
          <ChevronLeft className="size-4" aria-hidden /> Settings
        </Link>
        <h1 className="page-title mt-1">Suggestions inbox</h1>
      </div>
      <SuggestionInbox items={items} />
    </div>
  );
}
