"use client";

import { useState, useTransition } from "react";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sendMagicLink, verifyEmailCode } from "@/lib/actions/auth";

export function LoginForm({ next, initialError }: { next: string; initialError?: string }) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [code, setCode] = useState("");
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

  function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!sentTo) return;
    setError(null);
    startTransition(async () => {
      // On success the action redirects, so a returned value always means failure.
      const res = await verifyEmailCode(sentTo, code, next);
      if (res && !res.ok) setError(res.error);
    });
  }

  function resend() {
    if (!sentTo) return;
    setError(null);
    setCode("");
    startTransition(async () => {
      const res = await sendMagicLink(sentTo, next);
      if (!res.ok) setError(res.error);
    });
  }

  if (sentTo) {
    return (
      <div className="mt-6 text-center" role="status">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-cypress/10 text-link">
          <MailCheck className="size-6" aria-hidden />
        </span>
        <h2 className="mt-4 text-xl">Check your email</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          We sent a sign-in code to <strong className="text-ink">{sentTo}</strong>. Enter it below.
        </p>
        <form onSubmit={verify} className="mt-5 space-y-4 text-left" noValidate>
          <div className="space-y-2">
            <Label htmlFor="code">Sign-in code</Label>
            <Input
              id="code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={10}
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              autoFocus
              required
              className="text-center text-lg tracking-[0.4em]"
              aria-invalid={!!error}
              aria-describedby={error ? "code-error code-help" : "code-help"}
            />
            <p id="code-help" className="text-xs text-muted-foreground">
              Using Hangtime from your home screen? Type the code from the email right here, without leaving the app.
            </p>
          </div>
          {error && (
            <p id="code-error" role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={pending || code.length < 6}>
            {pending ? "Checking…" : "Sign in"}
          </Button>
        </form>
        <div className="mt-3 flex justify-center gap-2">
          <Button type="button" variant="ghost" disabled={pending} onClick={resend}>
            Resend code
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setSentTo(null);
              setCode("");
              setError(null);
            }}
          >
            Use a different email
          </Button>
        </div>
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
        {pending ? "Sending…" : "Email me a code"}
      </Button>
    </form>
  );
}
