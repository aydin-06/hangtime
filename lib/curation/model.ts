import "server-only";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { UserError, type MemberContext } from "@/lib/auth";
import { DAILY_LIMIT } from "@/lib/chat/limits";
import { curationAvailable, curationEnv } from "@/lib/env.server";
import { CLAUDE_UNAVAILABLE } from "@/lib/curation/messages";

/** The curation model, or null when Hopscotch isn't configured. Server only. */
export function getCurationModel(): LanguageModel | null {
  if (!curationAvailable()) return null;
  const env = curationEnv();
  const hopscotch = createOpenAICompatible({ name: "hopscotch", baseURL: env.baseUrl, apiKey: env.apiKey });
  return hopscotch.chatModel(env.model);
}

/**
 * Every Claude call counts against the member's daily cap, the same one the assistant uses.
 * Returns the model to use, or throws a message the UI can show.
 */
export async function startCuration(ctx: MemberContext): Promise<LanguageModel> {
  const model = getCurationModel();
  if (!model) throw new UserError(CLAUDE_UNAVAILABLE);
  const { data: used, error } = await ctx.supabase.rpc("bump_chat_usage");
  if (error) throw new UserError(CLAUDE_UNAVAILABLE);
  if ((used as number) > DAILY_LIMIT) {
    throw new UserError(`You've used all ${DAILY_LIMIT} Claude messages for today. Try again tomorrow.`);
  }
  return model;
}
