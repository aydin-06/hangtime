import type { Metadata } from "next";
import { MySuggestions } from "@/components/suggestions/MySuggestions";
import { SuggestionForm } from "@/components/suggestions/SuggestionForm";
import { requireMember } from "@/lib/auth";
import { getMySuggestions } from "@/lib/data";

export const metadata: Metadata = { title: "Suggestions" };

export default async function SuggestionsPage() {
  const { userId } = await requireMember("/suggestions");
  const mine = await getMySuggestions(userId);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="page-title">Suggestions</h1>
        <p className="mt-1 text-muted-foreground">Got an idea for the app? Tell the admins. They&apos;ll see it and reply.</p>
      </div>
      <SuggestionForm />
      <section className="space-y-3" aria-labelledby="mine-heading">
        <h2 id="mine-heading" className="text-xl">
          Your suggestions
        </h2>
        <MySuggestions items={mine} />
      </section>
    </div>
  );
}
