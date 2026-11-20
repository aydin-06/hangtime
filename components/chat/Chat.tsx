"use client";

import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowUp, Check, Loader2, RotateCcw, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DraftPlanCard, type Draft } from "./DraftPlanCard";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  "When are most of us free this week?",
  "Something outdoors this weekend",
  "Late-night food tonight",
  "A study spot for 4 tomorrow",
];

const TOOL_STATUS: Record<string, [running: string, done: string]> = {
  get_members: ["Looking at who's in the group", "Checked the group"],
  find_free_windows: ["Checking everyone's availability", "Checked availability"],
  search_places: ["Searching the map", "Searched the map"],
  get_upcoming_plans: ["Looking at upcoming plans", "Checked upcoming plans"],
  draft_plan: ["Drafting the plan", "Drafted the plan"],
};

type AnyPart = { type: string; state?: string; text?: string; output?: unknown };

export function Chat({ initialQuery }: { initialQuery?: string }) {
  const [transport] = useState(() => new DefaultChatTransport({ api: "/api/chat" }));
  const { messages, sendMessage, status, error, regenerate, stop } = useChat({ transport });
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const sentInitial = useRef(false);

  // A question typed on Home arrives as ?q=...; send it once.
  useEffect(() => {
    if (initialQuery && !sentInitial.current) {
      sentInitial.current = true;
      void sendMessage({ text: initialQuery });
    }
  }, [initialQuery, sendMessage]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status, error]);

  const busy = status === "submitted" || status === "streaming";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    void sendMessage({ text });
  }

  const capMessage = error?.message.startsWith("daily_limit:")
    ? error.message.slice("daily_limit:".length)
    : null;

  return (
    <div className="flex min-h-[calc(100dvh-13rem)] flex-col lg:min-h-[calc(100dvh-10rem)]">
      <div className="flex flex-1 flex-col gap-3 pb-4" aria-live="polite">
        {messages.length === 0 && (
          <div className="space-y-4 pt-2">
            <p className="max-w-sm text-[0.95rem] text-muted-foreground">
              Ask when and where. I check everyone&apos;s real availability and the places on your map,
              then draft a plan you can post.
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void sendMessage({ text: s })}
                  className="min-h-11 rounded-full border border-line bg-surface px-4 text-left text-sm font-medium transition-colors duration-150 hover:bg-sand"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.role === "user" ? (
            <div
              key={m.id}
              className="max-w-[18rem] self-end rounded-[20px_20px_6px_20px] bg-cypress px-4 py-3 text-[0.95rem] leading-snug text-white"
            >
              {(m.parts as AnyPart[]).map((p, i) => (p.type === "text" ? <span key={i}>{p.text}</span> : null))}
            </div>
          ) : (
            <div key={m.id} className="flex flex-col items-start gap-2">
              {(m.parts as AnyPart[]).map((part, i) => {
                if (part.type === "text") {
                  if (!part.text?.trim()) return null;
                  return (
                    <div
                      key={i}
                      className="max-w-[20rem] whitespace-pre-wrap rounded-[20px_20px_20px_6px] border border-line bg-surface px-4 py-3.5 text-[0.95rem] leading-relaxed"
                    >
                      {part.text}
                    </div>
                  );
                }
                if (part.type.startsWith("tool-")) {
                  const name = part.type.slice(5);
                  const done = part.state === "output-available";
                  const failed = part.state === "output-error";
                  const out = part.output as { ok?: boolean; draft?: Draft; error?: string } | undefined;
                  if (name === "draft_plan" && done && out?.ok && out.draft) {
                    return <DraftPlanCard key={i} draft={out.draft} />;
                  }
                  const labels = TOOL_STATUS[name];
                  if (!labels) return null;
                  return (
                    <p
                      key={i}
                      className={cn(
                        "flex items-center gap-2 px-1 text-[0.8125rem]",
                        failed || (done && out?.ok === false) ? "text-danger" : "text-muted-foreground",
                      )}
                    >
                      {done ? (
                        <Check className="size-3.5" aria-hidden />
                      ) : (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      )}
                      {done ? labels[1] : labels[0]}
                      {done && out?.ok === false && out.error ? `: ${out.error}` : ""}
                    </p>
                  );
                }
                return null;
              })}
            </div>
          ),
        )}

        {status === "submitted" && (
          <p className="flex items-center gap-2 px-1 text-[0.8125rem] text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden /> Thinking
          </p>
        )}

        {error && (
          <div role="alert" className="rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-4">
            {capMessage ? (
              <p className="text-sm">{capMessage}</p>
            ) : (
              <>
                <p className="font-semibold">The assistant is unavailable right now</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  The rest of the app still works. You can try again.
                </p>
                <Button type="button" variant="outline" className="mt-3" onClick={() => void regenerate()}>
                  <RotateCcw /> Retry
                </Button>
              </>
            )}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={submit}
        className="sticky bottom-[4.75rem] z-10 -mx-5 flex items-center gap-2 bg-paper px-5 pb-1 pt-2 lg:bottom-0 lg:mx-0 lg:px-0"
      >
        <label htmlFor="ask-input" className="sr-only">
          Message
        </label>
        <input
          id="ask-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask when and where"
          autoComplete="off"
          className="h-12 min-w-0 flex-1 rounded-full border border-line bg-surface px-[18px] text-[0.95rem] outline-none transition-shadow duration-150 focus-visible:ring-3 focus-visible:ring-cypress/30"
        />
        {busy ? (
          <button
            type="button"
            onClick={() => void stop()}
            aria-label="Stop"
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-ink text-white"
          >
            <Square className="size-4 fill-current" aria-hidden />
          </button>
        ) : (
          <button
            type="submit"
            aria-label="Send"
            disabled={!input.trim()}
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-cypress text-white transition-all duration-150 hover:bg-cypress/90 active:scale-95 disabled:opacity-50"
          >
            <ArrowUp className="size-5" aria-hidden />
          </button>
        )}
      </form>
    </div>
  );
}
