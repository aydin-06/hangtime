import { Output, generateText } from "ai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { z } from "zod";
import { getProfile, getSession } from "@/lib/auth";
import { DAILY_LIMIT } from "@/lib/chat/limits";
import { visionAvailable, visionEnv } from "@/lib/env.server";
import {
  MESSAGES,
  classifyModelError,
  dateForPrompt,
  parseDataUrl,
  sanitize,
  visionOutputSchema,
  visionPrompt,
  type FailureCode,
  type ReadResult,
} from "@/lib/schedule-from-image";
import { todayKey } from "@/lib/time";

export const runtime = "nodejs";
export const maxDuration = 75; // the model gets 60 s; the rest is auth, the cap check and the reply

const TIMEOUT_MS = 60_000;

const body = z.object({
  image: z.string().min(1),
  today: z.string().optional(),
});

type Reply = ({ ok: true } & ReadResult) | { ok: false; code: FailureCode; message: string };

const reply = (data: Reply, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });
const fail = (code: FailureCode, message: string, status: number) => reply({ ok: false, code, message }, status);

/**
 * POST /api/schedule-from-image. Members only. Reads one screenshot with one model call and returns the busy
 * times it found. The picture exists only in this request: it is never written to storage or the database,
 * and nothing about it is logged (errors are classified and discarded, never printed).
 */
export async function POST(req: Request) {
  const { supabase, userId } = await getSession();
  if (!userId) return fail("unauthorized", "Please sign in again.", 401);
  if (!(await getProfile())) return fail("unauthorized", "Please sign in again.", 401);

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("bad_request", MESSAGES.bad_image, 400);

  const image = parseDataUrl(parsed.data.image);
  if (!image.ok) return image.reason === "too_large" ? fail("too_large", MESSAGES.too_large, 413) : fail("bad_image", MESSAGES.bad_image, 400);

  // No model set up: say so without using up any of the member's daily messages.
  if (!visionAvailable()) return fail("not_configured", MESSAGES.not_configured, 503);

  // Each screenshot is one message toward the existing daily cap, counted before the model is called.
  const { data: used, error: usageError } = await supabase.rpc("bump_chat_usage");
  if (usageError) return fail("failed", MESSAGES.failed, 503);
  if ((used as number) > DAILY_LIMIT) {
    return fail("daily_limit", `You've used all ${DAILY_LIMIT} Claude messages for today. Try again tomorrow.`, 429);
  }

  const env = visionEnv();
  const hopscotch = createOpenAICompatible({ name: "hopscotch", baseURL: env.baseUrl, apiKey: env.apiKey });

  try {
    const { output } = await generateText({
      model: hopscotch.chatModel(env.model),
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: visionPrompt(dateForPrompt(parsed.data.today, todayKey())) },
            { type: "file", mediaType: image.mime, data: image.bytes },
          ],
        },
      ],
      output: Output.object({ schema: visionOutputSchema }),
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
    });

    const checked = visionOutputSchema.safeParse(output);
    if (!checked.success) return fail("failed", MESSAGES.failed, 502);
    const result = sanitize(checked.data);
    if (result.unreadable) return fail("unreadable", MESSAGES.unreadable, 422);
    return reply({ ok: true, ...result });
  } catch (e) {
    // Never log `e`: provider errors can echo the request. Classify it and move on.
    return classifyModelError(e) === "not_supported"
      ? fail("not_configured", MESSAGES.not_configured, 503)
      : fail("failed", MESSAGES.failed, 504);
  }
}
