import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { getGroup } from "@/lib/data";

export const metadata: Metadata = { title: "Home" };

// Placeholder until step 6 builds the real Home (coming-up strip, scheduler button, wall).
export default async function HomePage() {
  await requireMember("/");
  const group = await getGroup();
  return (
    <div className="space-y-4">
      <h1 className="page-title">{group.name}</h1>
      <Link href="/scheduler" className="inline-flex min-h-11 items-center rounded-full bg-cypress px-5 font-semibold text-white no-underline">
        Open the scheduler
      </Link>
    </div>
  );
}
