"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarSync, FileText, Link2, Loader2, RefreshCw, Trash2, TriangleAlert } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  connectCalendarFeed,
  refreshCalendar,
  removeCalendar,
  uploadCalendarFile,
  type ImportSummary,
} from "@/lib/actions/calendar";
import { MAX_UPLOAD_CHARS, trimIcs } from "@/lib/calendar/trim";
import { fmtDay, fmtTime } from "@/lib/time";
import type { CalendarImport } from "@/lib/types";
import { cn } from "@/lib/utils";

function describe(s: ImportSummary): string {
  const ignored = s.skipped.allDay + s.skipped.free + s.skipped.cancelled + s.skipped.declined;
  const base =
    s.imported === 0
      ? "No busy events found in the next 8 weeks."
      : `Imported ${s.imported} event${s.imported === 1 ? "" : "s"} from the next 8 weeks.`;
  const extra = ignored > 0 ? ` Ignored ${ignored} (all-day, free, cancelled or declined).` : "";
  return `${base}${extra}${s.truncated ? " Only the first 2,000 were kept." : ""}`;
}

const when = (iso: string) => `${fmtDay(new Date(iso))} · ${fmtTime(new Date(iso))}`;

export function CalendarConnect({
  sources,
  configured,
}: {
  sources: CalendarImport[];
  configured: boolean;
}) {
  const [mode, setMode] = useState<"link" | "file">("link");
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [titles, setTitles] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toRemove, setToRemove] = useState<CalendarImport | null>(null);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  function connect(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await connectCalendarFeed({ url, name: name || undefined, includeTitles: titles });
      if (!res.ok) return setError(res.error);
      toast.success(describe(res.data));
      setUrl("");
      setName("");
    });
  }

  function upload(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!file) return setError("Choose an .ics file first.");
    startTransition(async () => {
      let text: string;
      try {
        text = trimIcs(await file.text());
      } catch {
        return setError("Couldn't read that file.");
      }
      if (text.length > MAX_UPLOAD_CHARS) {
        return setError("That file is too big, even after removing old events. Export a shorter date range, or use a calendar link instead.");
      }
      const res = await uploadCalendarFile({ text, filename: file.name, includeTitles: titles });
      if (!res.ok) return setError(res.error);
      toast.success(describe(res.data));
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
    });
  }

  async function refresh(src: CalendarImport) {
    setBusyId(src.id);
    const res = await refreshCalendar(src.id);
    setBusyId(null);
    if (!res.ok) toast.error(res.error);
    else toast.success(describe(res.data));
  }

  function remove() {
    const target = toRemove;
    if (!target) return;
    startTransition(async () => {
      const res = await removeCalendar(target.id);
      setToRemove(null);
      if (!res.ok) return void toast.error(res.error);
      toast.success(`${target.name} disconnected`);
    });
  }

  return (
    <section aria-labelledby="cal-heading" className="space-y-4">
      <div className="space-y-1">
        <h2 id="cal-heading" className="text-xl">
          Import your calendar
        </h2>
        <p className="text-sm text-muted-foreground">
          Skip painting by hand. Your Google, Outlook or Apple calendar fills in your busy times for the next 8 weeks.
        </p>
      </div>

      {sources.length > 0 && (
        <ul className="space-y-2">
          {sources.map((src) => {
            const failed = src.last_status === "error";
            const refreshing = busyId === src.id;
            return (
              <li key={src.id} className="card-surface flex items-start gap-3 p-4">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-sand text-cypress">
                  {src.kind === "feed" ? <Link2 className="size-4" aria-hidden /> : <FileText className="size-4" aria-hidden />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{src.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {src.last_synced_at
                      ? `${src.kind === "feed" ? "Updated" : "Uploaded"} ${when(src.last_synced_at)} · ${src.event_count} event${src.event_count === 1 ? "" : "s"}`
                      : "Waiting for the first sync"}
                  </p>
                  {src.kind === "feed" && !failed && (
                    <p className="text-xs text-muted-foreground">Updates itself whenever someone opens Hangtime.</p>
                  )}
                  {failed && (
                    <p role="alert" className="mt-1 flex items-start gap-1.5 text-sm text-danger">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                      {src.last_error ?? "Sync failed."}
                      {src.failure_count >= 5 && " Auto-updates are paused until you refresh it."}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 gap-1">
                  {src.kind === "feed" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Refresh ${src.name} now`}
                      disabled={refreshing || pending}
                      onClick={() => void refresh(src)}
                    >
                      {refreshing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Disconnect ${src.name}`}
                    disabled={pending}
                    onClick={() => setToRemove(src)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {sources.length < 5 && (
        <div className="card-surface space-y-4 p-4">
          <div role="tablist" aria-label="How to import" className="flex rounded-full bg-sand p-1">
            {(
              [
                ["link", "Paste a link", CalendarSync],
                ["file", "Upload a file", FileText],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mode === key}
                onClick={() => {
                  setMode(key);
                  setError(null);
                }}
                className={cn(
                  "flex min-h-10 flex-1 items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold transition-colors duration-150",
                  mode === key ? "bg-surface text-ink shadow-[0_1px_2px_rgba(30,42,38,.12)]" : "text-muted-foreground hover:text-ink",
                )}
              >
                <Icon className="size-4" aria-hidden /> {label}
              </button>
            ))}
          </div>

          {!configured && (
            <p className="rounded-xl bg-sun/25 p-3 text-sm">Calendar import isn&apos;t switched on for this site yet.</p>
          )}

          {mode === "link" ? (
            <form onSubmit={connect} className="space-y-4" noValidate>
              <p className="text-sm text-muted-foreground">
                <strong className="text-ink">Recommended.</strong> It updates on its own, so you never touch it again.
                Treat the link like a password: anyone who has it can read the whole calendar. We store it encrypted and
                never show it to friends.
              </p>
              <div className="space-y-2">
                <Label htmlFor="cal-url">Calendar link</Label>
                <Input
                  id="cal-url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://calendar.google.com/calendar/ical/…  or  webcal://…"
                  inputMode="url"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={!configured}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cal-name">Name (optional)</Label>
                <Input
                  id="cal-name"
                  value={name}
                  maxLength={60}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Classes, Work…"
                  disabled={!configured}
                />
              </div>
              <TitlesSwitch value={titles} onChange={setTitles} />
              {error && (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full" disabled={pending || !configured || !url.trim()}>
                {pending ? "Connecting…" : "Connect calendar"}
              </Button>
            </form>
          ) : (
            <form onSubmit={upload} className="space-y-4" noValidate>
              <p className="text-sm text-muted-foreground">
                A one-time snapshot of your calendar. Upload it again whenever you want to refresh.
              </p>
              <div className="space-y-2">
                <Label htmlFor="cal-file">Calendar file (.ics)</Label>
                <Input
                  id="cal-file"
                  ref={fileInput}
                  type="file"
                  accept=".ics,.ical,text/calendar"
                  className="h-auto py-2.5"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <TitlesSwitch value={titles} onChange={setTitles} />
              {error && (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full" disabled={pending || !file}>
                {pending ? "Importing…" : "Import file"}
              </Button>
            </form>
          )}
        </div>
      )}

      <HowTo />

      <p className="text-xs text-muted-foreground">
        We ignore all-day events (birthdays, holidays), events marked free, cancelled events and ones you declined. The
        weekly times you painted by hand are never changed. Friends only ever see &ldquo;busy&rdquo;, never your event
        titles, unless you turn on &ldquo;Show what I&apos;m busy with&rdquo;.
      </p>

      <AlertDialog open={!!toRemove} onOpenChange={(o) => !o && setToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect {toRemove?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The {toRemove?.event_count ?? 0} busy times it added will disappear. Your calendar itself is not changed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove}>
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function TitlesSwitch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl bg-sand p-3">
      <div>
        <Label htmlFor="cal-titles" className="text-sm font-semibold">
          Save event titles
        </Label>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Only you see them, unless you turn on sharing. Turn off to save just the times.
        </p>
      </div>
      <Switch id="cal-titles" checked={value} onCheckedChange={onChange} />
    </div>
  );
}

const STEPS: { title: string; link: string[]; file: string[]; note?: string }[] = [
  {
    title: "Google Calendar",
    link: [
      "Open calendar.google.com on a computer and click the gear, then Settings.",
      "Under \"Settings for my calendars\" on the left, click your calendar.",
      "Scroll to \"Integrate calendar\" and copy \"Secret address in iCal format\" (not the Public URL).",
    ],
    file: ["Settings, then Import & export, then Export. Unzip it and upload the .ics file."],
    note: "If you don't see the secret address, your account's admin has turned it off. Use a personal calendar or the file upload.",
  },
  {
    title: "Outlook",
    link: [
      "Open Outlook on the web, then Settings, Calendar, Shared calendars.",
      "Under \"Publish a calendar\", pick your calendar and \"Can view all details\", then Publish.",
      "Copy the ICS link it shows.",
    ],
    file: ["In the Outlook desktop app: File, Save Calendar, and choose iCalendar format."],
    note: "School and work accounts sometimes block publishing. Personal outlook.com calendars usually work.",
  },
  {
    title: "Apple (iPhone, iPad, Mac)",
    link: [
      "iPhone: Calendar, Calendars, tap the (i) next to your calendar, turn on Public Calendar, then Share Link and copy it.",
      "Mac: right-click the calendar in the sidebar, Share Calendar, tick Public Calendar, then Copy Link.",
    ],
    file: ["Mac only: File, Export, Export… saves an .ics file. On iPhone, use the link."],
    note: "Anyone with the link can read that calendar, so keep it to yourself.",
  },
];

function HowTo() {
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Where do I find my link?</p>
      {STEPS.map((s) => (
        <details key={s.title} className="group rounded-xl border border-line bg-surface">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            {s.title}
            <span className="transition-transform duration-150 group-open:rotate-90" aria-hidden>
              ›
            </span>
          </summary>
          <div className="space-y-3 px-4 pb-4 text-sm">
            <div>
              <p className="font-semibold">Link (updates itself)</p>
              <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted-foreground">
                {s.link.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ol>
            </div>
            <div>
              <p className="font-semibold">File (one time)</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                {s.file.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
            {s.note && <p className="rounded-lg bg-sand p-2.5 text-xs text-muted-foreground">{s.note}</p>}
            <p className="text-xs text-muted-foreground">Menus move around, so these steps may look slightly different.</p>
          </div>
        </details>
      ))}
    </div>
  );
}
