"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { memberAction, UserError } from "@/lib/auth";
import { decryptSecret, encryptSecret } from "@/lib/calendar/crypto";
import { FeedError } from "@/lib/calendar/feed";
import { IcsError, type ParseResult } from "@/lib/calendar/ics";
import { calendarConfigured, loadFeed, parseForWindow, toRpcEvents } from "@/lib/calendar/sync";
import { MAX_UPLOAD_CHARS } from "@/lib/calendar/trim";
import { PROVIDER_CALENDAR_NAME, normalizeFeedUrl } from "@/lib/calendar/url";

export type ImportSummary = {
  name: string;
  imported: number;
  skipped: ParseResult["skipped"];
  truncated: boolean;
};

function requireConfigured() {
  if (!calendarConfigured()) {
    throw new UserError("Calendar import isn't set up on this server yet.");
  }
}

/** The signed-in member's address, used only to spot events they declined. It is never stored. */
async function selfEmails(supabase: SupabaseClient): Promise<string[]> {
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email;
  return typeof email === "string" ? [email] : [];
}

function summarise(name: string, r: ParseResult): ImportSummary {
  return { name, imported: r.events.length, skipped: r.skipped, truncated: r.truncated };
}

function duplicateName(error: { code?: string }, name: string) {
  return error.code === "23505"
    ? new UserError(`You already have a calendar called "${name}". Give this one a different name.`)
    : error;
}

async function applyEvents(supabase: SupabaseClient, importId: string, r: ParseResult) {
  const { error } = await supabase.rpc("replace_import_events", {
    p_import: importId,
    p_events: toRpcEvents(r.events),
  });
  if (error) throw error;
}

const feedSchema = z.object({
  url: z.string().trim().min(1, "Paste your calendar link.").max(2048),
  name: z.string().trim().max(60).optional(),
  includeTitles: z.boolean(),
});

/** Connects an auto-updating calendar link (Google, Outlook or Apple). */
export async function connectCalendarFeed(input: z.input<typeof feedSchema>) {
  return memberAction(async ({ supabase, userId }) => {
    requireConfigured();
    const { url, name, includeTitles } = feedSchema.parse(input);
    const norm = normalizeFeedUrl(url);
    if (!norm.ok) throw new UserError(norm.error);

    // Prove the link works before saving anything.
    const result = await loadFeed(norm.url, { includeTitles, selfEmails: await selfEmails(supabase) });
    const label = name?.trim() || PROVIDER_CALENDAR_NAME[norm.provider];

    const { data: row, error } = await supabase
      .from("calendar_imports")
      .insert({
        user_id: userId,
        kind: "feed",
        name: label,
        feed_url_enc: encryptSecret(norm.url),
        include_titles: includeTitles,
      })
      .select("id")
      .single();
    if (error) throw duplicateName(error, label);

    try {
      await applyEvents(supabase, row.id as string, result);
    } catch (e) {
      await supabase.from("calendar_imports").delete().eq("id", row.id);
      throw e;
    }
    revalidatePath("/", "layout");
    return summarise(label, result);
  });
}

const fileSchema = z.object({
  text: z.string().min(1, "That file is empty.").max(MAX_UPLOAD_CHARS + 200_000),
  filename: z.string().max(200),
  includeTitles: z.boolean(),
});

/** Imports an uploaded .ics file. Uploading the same file name again replaces its events. */
export async function uploadCalendarFile(input: z.input<typeof fileSchema>) {
  return memberAction(async ({ supabase, userId }) => {
    const { text, filename, includeTitles } = fileSchema.parse(input);
    const result = parseForWindow(text, { includeTitles, selfEmails: await selfEmails(supabase) });
    const label =
      filename.replace(/\.(ics|ical|icalendar|ifb)$/i, "").trim().slice(0, 60) || "Uploaded calendar";

    const { data: existing } = await supabase
      .from("calendar_imports")
      .select("id")
      .eq("kind", "file")
      .eq("name", label)
      .maybeSingle();

    let id = existing?.id as string | undefined;
    if (id) {
      await supabase.from("calendar_imports").update({ include_titles: includeTitles }).eq("id", id);
    } else {
      const { data: row, error } = await supabase
        .from("calendar_imports")
        .insert({ user_id: userId, kind: "file", name: label, include_titles: includeTitles })
        .select("id")
        .single();
      if (error) throw duplicateName(error, label);
      id = row.id as string;
    }

    await applyEvents(supabase, id, result);
    revalidatePath("/", "layout");
    return summarise(label, result);
  });
}

/** Re-reads a connected link right now. */
export async function refreshCalendar(importId: string) {
  return memberAction(async ({ supabase }) => {
    requireConfigured();
    const id = z.uuid().parse(importId);
    const { data: row } = await supabase
      .from("calendar_imports")
      .select("id, name, kind, feed_url_enc, include_titles")
      .eq("id", id)
      .maybeSingle();
    if (!row) throw new UserError("That calendar wasn't found.");
    if (row.kind !== "feed" || !row.feed_url_enc) {
      throw new UserError("Uploaded files can't refresh on their own. Upload the file again.");
    }

    try {
      const result = await loadFeed(decryptSecret(row.feed_url_enc as string), {
        includeTitles: row.include_titles as boolean,
        selfEmails: await selfEmails(supabase),
      });
      await applyEvents(supabase, id, result);
      revalidatePath("/", "layout");
      return summarise(row.name as string, result);
    } catch (e) {
      const message = e instanceof FeedError || e instanceof IcsError ? e.message : "Sync failed. We'll try again later.";
      await supabase.rpc("mark_import_failed", { p_import: id, p_error: message });
      revalidatePath("/", "layout");
      throw e;
    }
  });
}

/** Disconnects a calendar and removes the busy times it created. */
export async function removeCalendar(importId: string) {
  return memberAction(async ({ supabase }) => {
    const { error } = await supabase.from("calendar_imports").delete().eq("id", z.uuid().parse(importId));
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}
