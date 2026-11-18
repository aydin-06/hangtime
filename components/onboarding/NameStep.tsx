"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WELCOME_PRIMARY, WelcomeHeading } from "@/components/onboarding/parts";
import { updateDisplayName } from "@/lib/actions/profile";

export function NameStep({ initial }: { initial: string }) {
  const router = useRouter();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const value = name.trim();
    if (!value) return setError("Enter your name.");
    start(async () => {
      const res = await updateDisplayName(value);
      if (!res.ok) return setError(res.error);
      router.push("/welcome/photo");
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col" noValidate>
      {/* A name sticker that fills in as they type. Decorative. */}
      <div aria-hidden className="relative mx-auto mb-7 mt-2 w-[250px] -rotate-[4deg]">
        <span className="absolute -top-3 left-1/2 z-10 h-5 w-20 -translate-x-1/2 rotate-[2deg] bg-sun/80 shadow-sm" />
        <div className="overflow-hidden rounded-2xl bg-white shadow-[0_10px_24px_rgba(30,42,38,.16)]">
          <div className="bg-terracotta-deep px-4 pb-2 pt-4 text-center text-white">
            <p className="text-2xl font-bold leading-none tracking-[0.12em]">HELLO</p>
            <p className="mt-1 text-[0.625rem] font-semibold tracking-[0.18em]">MY NAME IS</p>
          </div>
          <p className="flex h-[88px] items-center justify-center overflow-hidden px-3 font-[family-name:var(--font-caveat)] text-[44px] leading-none text-ink">
            <span className="truncate">{name.trim() || " "}</span>
          </p>
        </div>
      </div>

      <WelcomeHeading title="What do your friends call you?" help="This is how you'll show up on plans, posts and the map." />

      <div className="mt-5 space-y-2">
        <Label htmlFor="welcome-name">Your name</Label>
        <Input
          id="welcome-name"
          name="name"
          autoComplete="given-name"
          maxLength={30}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? "welcome-name-error" : "welcome-name-help"}
          className="h-12 rounded-xl border-2 bg-surface text-base"
        />
        {error ? (
          <p id="welcome-name-error" role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : (
          <p id="welcome-name-help" className="text-[0.8125rem] text-muted-foreground">
            First name or nickname. You can change it later in Settings.
          </p>
        )}
      </div>

      <div className="mt-auto pt-8">
        <button type="submit" className={WELCOME_PRIMARY} disabled={pending || !name.trim()}>
          {pending ? "Saving…" : "Next"}
        </button>
      </div>
    </form>
  );
}
