"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, MessageSquare } from "lucide-react";

/** "Ask Hangtime": hands the question to /ask, which sends it on arrival. */
export function AskInput({ appName }: { appName: string }) {
  const router = useRouter();
  const id = useId();
  const [text, setText] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = text.trim();
    router.push(q ? `/ask?q=${encodeURIComponent(q)}` : "/ask");
  }

  return (
    <form
      onSubmit={submit}
      className="flex h-[52px] items-center gap-2.5 rounded-full border border-line bg-sand pl-[18px] pr-1.5"
    >
      <MessageSquare className="size-5 shrink-0 text-cypress" aria-hidden />
      <label htmlFor={id} className="sr-only">
        Ask {appName}
      </label>
      <input
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={`Ask ${appName} what to do tonight`}
        className="h-full min-w-0 flex-1 bg-transparent text-[0.95rem] outline-none placeholder:text-muted-foreground"
      />
      <button
        type="submit"
        aria-label="Ask"
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-cypress text-white transition-transform duration-150 hover:scale-105 active:scale-95"
      >
        <ArrowUp className="size-5" aria-hidden />
      </button>
    </form>
  );
}
