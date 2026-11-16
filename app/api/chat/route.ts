import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { z } from "zod";
import { getProfile, getSession } from "@/lib/auth";
import { createChatTools } from "@/lib/chat/tools";
import { buildSystemPrompt } from "@/lib/chat/prompt";
import { DAILY_LIMIT } from "@/lib/chat/limits";
import { getGroup } from "@/lib/data";
import { chatEnv, getMissingChatEnv } from "@/lib/env.server";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_MESSAGES = 40;

const body = z.object({
  messages: z.array(z.looseObject({ role: z.string(), parts: z.array(z.unknown()) })).min(1),
});

const text = (message: string, status: number) =>
  new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

// POST /api/chat. Members only. HOPSCOTCH_* is read here and nowhere else.
export async function POST(req: Request) {
  const { supabase, userId } = await getSession();
  if (!userId) return text("Unauthorized", 401);
  const profile = await getProfile();
  if (!profile) return text("Unauthorized", 401);

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return text("Bad request", 400);

  // The assistant is optional: without Hopscotch settings the rest of the app still works.
  if (getMissingChatEnv().length > 0) return text("assistant_unavailable", 503);

  // Daily cap (Pacific time), counted before the model is called.
  const { data: used, error: usageError } = await supabase.rpc("bump_chat_usage");
  if (usageError) return text("assistant_unavailable", 503);
  if ((used as number) > DAILY_LIMIT) {
    return text(
      `daily_limit:You've used all ${DAILY_LIMIT} messages for today. Try again tomorrow.`,
      429,
    );
  }

  const env = chatEnv();
  const hopscotch = createOpenAICompatible({
    name: "hopscotch",
    baseURL: env.baseUrl,
    apiKey: env.apiKey,
  });

  const group = await getGroup();
  const tools = createChatTools();
  const messages = parsed.data.messages.slice(-MAX_MESSAGES) as unknown as UIMessage[];

  try {
    const result = streamText({
      model: hopscotch.chatModel(env.model),
      instructions: buildSystemPrompt({
        groupName: group.name,
        displayName: profile.display_name,
      }),
      messages: await convertToModelMessages(messages, { tools }),
      tools,
      stopWhen: stepCountIs(6),
    });

    return createUIMessageStreamResponse({
      stream: toUIMessageStream({
        stream: result.stream,
        // Never leak provider error details (they can echo request data) to the browser.
        onError: () => "assistant_unavailable",
      }),
    });
  } catch {
    return text("assistant_unavailable", 503);
  }
}
