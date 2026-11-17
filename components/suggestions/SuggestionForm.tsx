"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { sendSuggestion } from "@/lib/actions/suggestions";
import { BODY_MAX, bodyProblem } from "@/lib/suggestions";

/**
 * "Got an idea for Hangtime?" A small card at the bottom of Home. The box starts one line tall and grows
 * as the person types; the count shows once they start. Their history lives on their account page.
 */
export function SuggestionForm() {
  const router = useRouter();
  const box = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const n = text.trim().length;
  const problem = n === 0 ? null : bodyProblem(text);

  function grow(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (bodyProblem(text)) return;
    start(async () => {
      const res = await sendSuggestion(text);
      if (!res.ok) return void toast.error(res.error);
      setText("");
      if (box.current) box.current.style.height = "auto";
      toast.success("Thanks, sent.", { action: { label: "See yours", onClick: () => router.push("/settings#suggestions") } });
    });
  }

  return (
    <form onSubmit={submit} className="card-surface space-y-3 p-4">
      <label htmlFor="suggestion" className="block font-display text-lg leading-tight">
        Got an idea for Hangtime?
      </label>
      <Textarea
        id="suggestion"
        ref={box}
        value={text}
        rows={1}
        onChange={(e) => {
          setText(e.target.value);
          grow(e.target);
        }}
        maxLength={BODY_MAX + 200}
        aria-invalid={!!problem}
        aria-describedby="suggestion-hint"
        placeholder="A button, a fix, something that bugs you…"
        className="max-h-60 min-h-11 resize-none overflow-y-auto"
      />
      <div className="flex items-center justify-between gap-3">
        <p id="suggestion-hint" className={problem ? "text-sm text-danger" : "text-sm text-muted-foreground"}>
          {n === 0 ? "" : (problem ?? `${n.toLocaleString()} / ${BODY_MAX.toLocaleString()}`)}
        </p>
        <Button type="submit" disabled={pending || n === 0 || !!problem}>
          {pending ? "Sending…" : "Send"}
        </Button>
      </div>
    </form>
  );
}
