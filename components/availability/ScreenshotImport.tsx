"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, ImageUp, Loader2, X } from "lucide-react";
import { SchedulePreview } from "@/components/availability/SchedulePreview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { importSchedule } from "@/lib/actions/schedule-import";
import type { Block } from "@/lib/blocks";
import { meHref } from "@/lib/schedule-links";
import { scaleForUpload } from "@/lib/screenshot-upload";
import type { ReadResult } from "@/lib/schedule-from-image";
import {
  END_OPTIONS,
  PICTURE_MESSAGES,
  START_OPTIONS,
  approveText,
  byDayThenStart,
  canChooseWeek,
  defaultWeek,
  foundText,
  isReadablePicture,
  prepareDrafts,
  previewLayers,
  splitForSave,
  withEnd,
  withStart,
  type Draft,
} from "@/lib/schedule-import";
import { DAY_NAMES_LONG, addDaysKey, fmtWeekRange, minutesLabel, todayKey } from "@/lib/time";
import { cn } from "@/lib/utils";

const ACCEPT = "image/png,image/jpeg,image/webp,image/heic,image/heif";
const SELECT =
  "h-11 w-full rounded-xl border border-line bg-surface px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type ReadReply = ({ ok: true } & ReadResult) | { ok: false; message: string };

/**
 * Mine → Screenshot. Choose a picture (button, paste or drop), Claude reads it, then you review every
 * block, fix or remove any, mark some "just this week", and approve. Nothing is saved before "Approve all".
 */
export function ScreenshotImport({
  currentWeekly,
  thisWeek,
  afterApproveHref,
}: {
  currentWeekly: Block[];
  thisWeek: string;
  /** Where "Approve all" goes. Without it, to Manual adjust (week of one-off changes, else the weekly grid). */
  afterApproveHref?: string;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);

  const [review, setReview] = useState<{ drafts: Draft[]; warnings: string[]; weekOf: string | null } | null>(null);
  const [week, setWeek] = useState(thisWeek);
  const [replace, setReplace] = useState(false);
  const [saving, setSaving] = useState(false);

  // ---- choosing the picture ----

  const choose = useCallback((f: File | null | undefined) => {
    if (!f) return;
    if (!isReadablePicture(f)) {
      setMessage(PICTURE_MESSAGES.type);
      return;
    }
    setMessage(null);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }, []);

  // Free the preview's memory when it changes or the tab closes.
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  // Paste a screenshot straight from the clipboard.
  useEffect(() => {
    if (review) return;
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.kind === "file" && i.type.startsWith("image/"));
      const f = item?.getAsFile();
      if (f) {
        e.preventDefault();
        choose(f);
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [review, choose]);

  function clearPicture() {
    setFile(null);
    setPreview(null);
    setMessage(null);
  }

  // ---- reading it ----

  async function read() {
    if (!file) return;
    setMessage(null);
    setReading(true);
    try {
      const image = await scaleForUpload(file);
      const res = await fetch("/api/schedule-from-image", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ image, today: todayKey() }),
      });
      const body = (await res.json().catch(() => null)) as ReadReply | null;
      if (!body || !body.ok) {
        // The picture stays chosen so it can be retried, and nothing in the schedule has changed.
        setMessage(body && !body.ok ? body.message : "Couldn't read that right now. Try again in a minute.");
        return;
      }
      const prepared = prepareDrafts(body.blocks, () => `d${++nextId.current}`);
      if (prepared.drafts.length === 0) {
        setMessage("Couldn't find any events in that picture. Try a clearer screenshot of a week view or a class list.");
        return;
      }
      setReview({ drafts: prepared.drafts, warnings: [...body.warnings, ...prepared.warnings], weekOf: body.weekOf });
      setWeek(defaultWeek(body.weekOf, thisWeek));
      setReplace(false);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Couldn't read that right now. Try again in a minute.");
    } finally {
      setReading(false);
    }
  }

  // ---- reviewing it ----

  const drafts = useMemo(() => [...(review?.drafts ?? [])].sort(byDayThenStart), [review]);
  const weeklyCount = drafts.filter((d) => !d.oneOff).length;
  const anyOneOff = drafts.some((d) => d.oneOff);
  const layers = useMemo(() => previewLayers(currentWeekly, drafts), [currentWeekly, drafts]);
  // "Replace" only means something when there are weekly blocks to replace with; never let it empty the week.
  const replaceOn = replace && weeklyCount > 0;

  function edit(id: string, fn: (d: Draft) => Draft) {
    setReview((r) => r && { ...r, drafts: r.drafts.map((d) => (d.id === id ? fn(d) : d)) });
  }
  function remove(id: string) {
    setReview((r) => r && { ...r, drafts: r.drafts.filter((d) => d.id !== id) });
  }
  function startOver() {
    setReview(null);
    clearPicture();
  }

  async function approve() {
    if (!review || drafts.length === 0) return;
    setSaving(true);
    const { weekly, dated } = splitForSave(drafts, week);
    const res = await importSchedule({
      weekly: weekly.map((b) => ({ day: b.day, start: b.start, end: b.end, label: b.label })),
      dated,
      replaceWeekly: replaceOn,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Added to your schedule");
    const allOneOff = weeklyCount === 0;
    // Back to Manual adjust on this same page; replace, so the page's close X still goes back to where you came from.
    router.replace(afterApproveHref ?? (allOneOff ? meHref({ tab: "manual", week: week === thisWeek ? undefined : week }) : meHref({ tab: "manual", mode: "weekly" })));
    router.refresh();
  }

  // ---- the review screen ----
  if (review) {
    return (
      <div className="space-y-5">
        <div className="space-y-1" aria-live="polite">
          <p className="text-lg font-semibold">{foundText(drafts.length)}</p>
          {review.warnings.map((w) => (
            <p key={w} className="text-sm text-muted-foreground">
              {w}
            </p>
          ))}
        </div>

        <SchedulePreview {...layers} />

        <ul className="space-y-3" aria-label="Busy times found">
          {drafts.map((d) => (
            <li key={d.id} className="space-y-2.5 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label htmlFor={`${d.id}-day`} className="text-xs text-muted-foreground">
                    Day
                  </Label>
                  <select id={`${d.id}-day`} className={SELECT} value={d.day} onChange={(e) => edit(d.id, (x) => ({ ...x, day: Number(e.target.value) }))}>
                    {DAY_NAMES_LONG.map((n, i) => (
                      <option key={n} value={i}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${d.id}-start`} className="text-xs text-muted-foreground">
                    Starts
                  </Label>
                  <select id={`${d.id}-start`} className={SELECT} value={d.start} onChange={(e) => edit(d.id, (x) => withStart(x, Number(e.target.value)))}>
                    {START_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {minutesLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${d.id}-end`} className="text-xs text-muted-foreground">
                    Ends
                  </Label>
                  <select id={`${d.id}-end`} className={SELECT} value={d.end} onChange={(e) => edit(d.id, (x) => withEnd(x, Number(e.target.value)))}>
                    {END_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {minutesLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <Label htmlFor={`${d.id}-label`} className="text-xs text-muted-foreground">
                    Label
                  </Label>
                  <Input
                    id={`${d.id}-label`}
                    value={d.label ?? ""}
                    maxLength={40}
                    placeholder="Optional"
                    onChange={(e) => edit(d.id, (x) => ({ ...x, label: e.target.value.trim() ? e.target.value : null }))}
                  />
                </div>
                <Button type="button" variant="ghost" size="icon" aria-label="Remove this block" onClick={() => remove(d.id)} className="text-danger">
                  <X />
                </Button>
              </div>

              <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-sand px-3">
                <Label htmlFor={`${d.id}-once`} className="flex flex-wrap items-baseline gap-x-2">
                  <span>Just this week</span>
                  {d.looksOneOff && <span className="text-xs font-normal text-muted-foreground">Looks like a one-off</span>}
                </Label>
                <Switch id={`${d.id}-once`} checked={d.oneOff} onCheckedChange={(v) => edit(d.id, (x) => ({ ...x, oneOff: v }))} />
              </div>
            </li>
          ))}
        </ul>

        {anyOneOff && (
          <div className="space-y-2 rounded-2xl bg-sand p-3">
            <p id="which-week" className="text-sm font-semibold">
              Which week?
            </p>
            <div role="group" aria-labelledby="which-week" className="flex items-center gap-2">
              <Button type="button" variant="outline" size="icon" aria-label="Previous week" disabled={!canChooseWeek(addDaysKey(week, -7), thisWeek)} onClick={() => setWeek(addDaysKey(week, -7))}>
                <ChevronLeft />
              </Button>
              <span className="min-w-36 text-center text-sm font-semibold">
                {fmtWeekRange(week)}
                {week === thisWeek && <span className="block text-xs font-normal text-muted-foreground">This week</span>}
              </span>
              <Button type="button" variant="outline" size="icon" aria-label="Next week" onClick={() => setWeek(addDaysKey(week, 7))}>
                <ChevronRight />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Past weeks can&apos;t be chosen.</p>
          </div>
        )}

        <div className="space-y-2">
          <label className={cn("flex min-h-11 items-center gap-3 text-sm font-medium", weeklyCount === 0 && "opacity-60")}>
            <input type="checkbox" className="size-5 accent-[var(--cypress)]" checked={replaceOn} disabled={weeklyCount === 0} onChange={(e) => setReplace(e.target.checked)} />
            Replace my weekly schedule instead of adding to it
          </label>
          {replaceOn && <p className="rounded-xl bg-sand p-3 text-sm">Your current weekly busy times will be removed and replaced with these. Dated busy times are never removed.</p>}
        </div>

        <div className="flex flex-wrap gap-3">
          <Button type="button" size="lg" onClick={approve} disabled={drafts.length === 0 || saving}>
            {saving ? <Loader2 className="animate-spin" /> : null} {approveText(drafts.length)}
          </Button>
          <Button type="button" size="lg" variant="outline" onClick={startOver} disabled={saving}>
            Start over
          </Button>
        </div>
      </div>
    );
  }

  // ---- choosing and reading ----
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">It works best with a week view from Google or Apple Calendar, or a class list with days and times.</p>

      {!file ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            choose(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-5 py-10 text-center transition-colors duration-150",
            dragging ? "border-cypress bg-sand" : "border-line bg-surface",
          )}
        >
          <ImageUp className="size-8 text-cypress" aria-hidden />
          <Button type="button" size="lg" onClick={() => input.current?.click()}>
            Choose a screenshot
          </Button>
          <p className="text-sm text-muted-foreground max-lg:hidden">or paste or drop one here</p>
        </div>
      ) : (
        <div className="space-y-3 rounded-[14px] border-2 border-ink bg-surface shadow-[0_3px_0_var(--line)] p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview && <img src={preview} alt="The screenshot you chose" className="mx-auto max-h-80 w-auto max-w-full rounded-lg border border-line object-contain" />}
          <p className="truncate text-center text-sm text-muted-foreground">{file.name}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button type="button" size="lg" onClick={read} disabled={reading}>
              {reading ? <Loader2 className="animate-spin" /> : null} {reading ? "Reading…" : "Read schedule"}
            </Button>
            <Button type="button" size="lg" variant="outline" onClick={() => input.current?.click()} disabled={reading}>
              Choose another
            </Button>
          </div>
        </div>
      )}

      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        aria-label="Choose a screenshot"
        tabIndex={-1}
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <div aria-live="polite">{message && <p className="rounded-xl bg-sand p-3 text-sm text-danger">{message}</p>}</div>

      <p className="text-sm text-muted-foreground">The picture is read once and not saved. Event names become private labels.</p>
    </div>
  );
}
