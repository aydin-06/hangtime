"use client";

import { useState, useTransition } from "react";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sendMagicLink } from "@/lib/actions/auth";

export function LoginForm({ next, initialError }: { next: string; initialError?: string }) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await sendMagicLink(email, next);
      if (res.ok) setSentTo(email.trim().toLowerCase());
      else setError(res.error);
    });
  }

  if (sentTo) {
    return (
      <div className="mt-6 text-center" role="status">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-cypress/10 text-cypress">
          <MailCheck className="size-6" aria-hidden />
        </span>
        <h2 className="mt-4 text-xl">Check your email</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          We sent a sign-in link to <strong className="text-ink">{sentTo}</strong>. Open it on this
          device to come right back here.
        </p>
        <Button
          type="button"
          variant="ghost"
          className="mt-4"
          onClick={() => {
            setSentTo(null);
            setError(null);
          }}
        >
          Use a different email
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@stanford.edu"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          aria-invalid={!!error}
          aria-describedby={error ? "login-error" : undefined}
        />
      </div>
      {error && (
        <p id="login-error" role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending || !email.trim()}>
        {pending ? "Sending…" : "Send magic link"}
      </Button>
    </form>
  );
}
