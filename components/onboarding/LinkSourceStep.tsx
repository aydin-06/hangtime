"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Monitor } from "lucide-react";
import { StepArt } from "@/components/onboarding/StepArt";
import { WELCOME_PRIMARY, WELCOME_TEXT_BUTTON, WelcomeHeading } from "@/components/onboarding/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { connectCalendarFeed, uploadCalendarFile } from "@/lib/actions/calendar";
import { HOW_TO, type HowTo } from "@/lib/calendar/how-to";
import { MAX_UPLOAD_CHARS, trimIcs } from "@/lib/calendar/trim";

const NAMES: Record<HowTo["id"], string> = { google: "Google", apple: "Apple", outlook: "Outlook" };
const PLACEHOLDER: Record<HowTo["id"], string> = {
  google: "https://calendar.google.com/…",
  apple: "webcal://…",
  outlook: "https://outlook.live.com/…",
};

/** Paste the private link (or an .ics file) for Google, Apple or Outlook. */
export function LinkSourceStep({ source, includeTitles }: { source: HowTo["id"]; includeTitles: boolean }) {
  const router = useRouter();
  const how = HOW_TO[source];
  const [url, setUrl] = useState("");
  // The Paste button only shows where the browser lets a page read the clipboard (false on the server, so no mismatch).
  const canPaste = useSyncExternalStore(
    () => () => {},
    () => !!navigator.clipboard?.readText,
    () => false,
  );
  const [showFile, setShowFile] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  async function paste() {
    try {
      setUrl((await navigator.clipboard.readText()).trim());
    } catch {
      setError("Couldn't read your clipboard. Paste it into the box instead.");
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (showFile) {
      if (!file) return setError("Choose an .ics file first.");
      start(async () => {
        let text: string;
        try {
          text = trimIcs(await file.text());
        } catch {
          return setError("Couldn't read that file.");
        }
        if (text.length > MAX_UPLOAD_CHARS) return setError("That file is too big, even after removing old events. Use your calendar link instead.");
        const res = await uploadCalendarFile({ text, filename: file.name, includeTitles });
        if (!res.ok) return setError(res.error);
        router.push("/welcome/calendar/done?via=file");
      });
      return;
    }
    start(async () => {
      const res = await connectCalendarFeed({ url, includeTitles });
      if (!res.ok) return setError(res.error);
      router.push(`/welcome/calendar/done?via=${source}`);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col" noValidate>
      <WelcomeHeading title={`Copy your ${NAMES[source]} link`} help="Three steps, about a minute." />

      {source === "google" && (
        <p className="mt-4 flex gap-2.5 rounded-2xl bg-[#FBE6B8] p-3.5 text-[0.8125rem] leading-snug text-ink">
          <Monitor aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            Google only shows this link <strong>on a computer</strong>. On your phone? Tap <em>Finish later</em> and we&apos;ll remind you on Home.
          </span>
        </p>
      )}

      <ol className="mt-4 space-y-4">
        {how.link.map((text, i) => (
          <li key={text} className="flex gap-3">
            <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-cypress text-sm font-bold text-white">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.9375rem] leading-snug">{text}</p>
              <StepArt id={source} step={i} />
            </div>
          </li>
        ))}
      </ol>
      {how.note && <p className="mt-3 rounded-lg bg-sand p-2.5 text-xs text-muted-foreground">{how.note}</p>}

      <div className="mt-5 space-y-2">
        {showFile ? (
          <>
            <Label htmlFor="welcome-file">Calendar file (.ics)</Label>
            <Input
              id="welcome-file"
              ref={fileInput}
              type="file"
              accept=".ics,.ical,text/calendar"
              className="h-auto rounded-xl bg-surface py-2.5"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </>
        ) : (
          <>
            <Label htmlFor="welcome-url">Paste it here</Label>
            <div className="relative">
              <Input
                id="welcome-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={PLACEHOLDER[source]}
                inputMode="url"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={!!error}
                aria-describedby={error ? "welcome-link-error" : undefined}
                className="h-12 rounded-xl bg-surface pr-20"
              />
              {canPaste && (
                <button
                  type="button"
                  onClick={paste}
                  className="absolute right-1.5 top-1/2 flex h-9 -translate-y-1/2 items-center rounded-full bg-sand px-3.5 text-sm font-semibold text-cypress hover:bg-line"
                >
                  Paste
                </button>
              )}
            </div>
            <p className="text-[0.8125rem] leading-snug text-muted-foreground">
              Keep it private, like a password. We store it encrypted and never show it to friends.
            </p>
          </>
        )}
        {error && (
          <p id="welcome-link-error" role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            setShowFile((v) => !v);
            setError(null);
          }}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-cypress underline-offset-4 hover:underline"
        >
          {showFile ? "Paste a link instead" : "Have an .ics file instead?"}
        </button>
      </div>

      <div className="mt-auto space-y-1 pt-6">
        <button type="submit" className={WELCOME_PRIMARY} disabled={pending || (showFile ? !file : !url.trim())}>
          {pending ? "Adding…" : "Add calendar"}
        </button>
        <Link href="/welcome/tour/1" className={WELCOME_TEXT_BUTTON}>
          Finish later
        </Link>
      </div>
    </form>
  );
}
