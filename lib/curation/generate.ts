import { Output, generateText, type LanguageModel } from "ai";
import type { z } from "zod";

const TIMEOUT_MS = 45_000;

/**
 * One structured call. Returns null on any failure (no key, timeout, bad JSON, schema mismatch),
 * so callers fall back and nothing else on the page breaks. No streaming, and never any
 * image or video content: callers pass text and metadata only.
 */
export async function generateStructured<S extends z.ZodType>(opts: {
  model: LanguageModel;
  instructions: string;
  prompt: string;
  schema: S;
  timeoutMs?: number;
}): Promise<z.output<S> | null> {
  try {
    const { output } = await generateText({
      model: opts.model,
      instructions: opts.instructions,
      prompt: opts.prompt,
      output: Output.object({ schema: opts.schema }),
      abortSignal: AbortSignal.timeout(opts.timeoutMs ?? TIMEOUT_MS),
    });
    return (output as z.output<S>) ?? null;
  } catch {
    return null;
  }
}

/** One plain-text call, for Rewrite. Returns null on any failure. */
export async function generatePlain(opts: {
  model: LanguageModel;
  instructions: string;
  prompt: string;
  timeoutMs?: number;
}): Promise<string | null> {
  try {
    const { text } = await generateText({
      model: opts.model,
      instructions: opts.instructions,
      prompt: opts.prompt,
      abortSignal: AbortSignal.timeout(opts.timeoutMs ?? TIMEOUT_MS),
    });
    return text.trim() || null;
  } catch {
    return null;
  }
}
