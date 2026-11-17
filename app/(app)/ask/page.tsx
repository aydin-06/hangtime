import type { Metadata } from "next";
import { Chat } from "@/components/chat/Chat";
import { requireMember } from "@/lib/auth";

export const metadata: Metadata = { title: "Ask" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AskPage({ searchParams }: { searchParams: SearchParams }) {
  await requireMember("/ask");
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.slice(0, 500);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3">
      <h1 className="page-title max-lg:sr-only">Ask</h1>
      <Chat initialQuery={q} />
    </div>
  );
}
