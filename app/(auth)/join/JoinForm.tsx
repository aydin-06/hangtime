"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { redeemInvite, signOut } from "@/lib/actions/auth";

export function JoinForm({ next }: { next: string }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      // On success the server action redirects, so a returned value is always an error.
      const res = await redeemInvite(code, name, next);
      if (res && !res.ok) setError(res.error);
    });
  }

  return (
    <>
    <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="code">Invite code</Label>
        <Input
          id="code"
          name="code"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="e.g. 3fa9c21b7d04"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? "join-error" : undefined}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="display-name">Your name</Label>
        <Input
          id="display-name"
          name="display-name"
          autoComplete="given-name"
          maxLength={30}
          placeholder="What your friends call you"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </div>
      {error && (
        <p id="join-error" role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending || !code.trim() || !name.trim()}>
        {pending ? "Joining…" : "Join"}
      </Button>
    </form>
    <form action={signOut} className="mt-2 text-center">
      <button
        type="submit"
        className="min-h-11 text-sm text-muted-foreground underline-offset-4 hover:underline"
      >
        Not you? Sign out
      </button>
    </form>
    </>
  );
}
