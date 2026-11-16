"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { sendSuggestion } from "@/lib/actions/suggestions";
import { BODY_MAX, bodyProblem } from "@/lib/suggestions";

/** "What should we add or change?" Anyone can send one; admins read them in Settings. */
export function SuggestionForm() {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const n = text.trim().length;
  const problem = n === 0 ? null : bodyProblem(text);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (bodyProblem(text)) return;
    start(async () => {
      const res = await sendSuggestion(text);
      if (!res.ok) return void toast.error(res.error);
      setText("");
      toast.success("Sent. Thanks for the idea!");
    });
  }

  return (
    <form onSubmit={submit} className="card-surface space-y-3 p-5">
      <Label htmlFor="suggestion" className="text-base font-semibold">
        What should we add or change?
      </Label>
      <Textarea
        id="suggestion"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        maxLength={BODY_MAX + 200}
        aria-invalid={!!problem}
        aria-describedby="suggestion-hint"
        placeholder="A button, a fix, something that bugs you…"
      />
      <div className="flex items-center justify-between gap-3">
        <p id="suggestion-hint" className={problem ? "text-sm text-danger" : "text-sm text-muted-foreground"}>
          {problem ?? `${n.toLocaleString()} / ${BODY_MAX.toLocaleString()}`}
        </p>
        <Button type="submit" disabled={pending || n === 0 || !!problem}>
          <Send /> {pending ? "Sending…" : "Send"}
        </Button>
      </div>
    </form>
  );
}
