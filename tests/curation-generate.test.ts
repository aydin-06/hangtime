import { describe, expect, it } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { arrangeOutputSchema } from "@/lib/curation/arrange";
import { generatePlain, generateStructured } from "@/lib/curation/generate";

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 20, text: 20, reasoning: undefined },
};
const model = (text: string | (() => never)) =>
  new MockLanguageModelV4({
    doGenerate: async () => {
      if (typeof text === "function") text();
      return { content: [{ type: "text" as const, text: text as string }], finishReason: { unified: "stop" as const, raw: undefined }, usage, warnings: [] };
    },
  });

describe("generateStructured", () => {
  it("returns validated structured output", async () => {
    const json = JSON.stringify({ pieces: [{ postId: "p", kind: "photo", mediaId: "m", size: "m", tilt: 1 }] });
    const out = await generateStructured({ model: model(json), instructions: "x", prompt: "y", schema: arrangeOutputSchema });
    expect(out?.pieces).toHaveLength(1);
    expect(out?.pieces[0].kind).toBe("photo");
  });

  it("returns null for text that is not JSON", async () => {
    const out = await generateStructured({ model: model("Sure! Here is your wall"), instructions: "x", prompt: "y", schema: arrangeOutputSchema });
    expect(out).toBeNull();
  });

  it("returns null when the JSON does not match the schema", async () => {
    const out = await generateStructured({ model: model('{"pieces": "none"}'), instructions: "x", prompt: "y", schema: arrangeOutputSchema });
    expect(out).toBeNull();
  });

  it("returns null when the provider throws", async () => {
    const out = await generateStructured({
      model: model(() => {
        throw new Error("503 from provider");
      }),
      instructions: "x",
      prompt: "y",
      schema: arrangeOutputSchema,
    });
    expect(out).toBeNull();
  });
});

describe("generatePlain", () => {
  it("returns trimmed text, or null on failure or empty output", async () => {
    expect(await generatePlain({ model: model("  A rewrite.  "), instructions: "x", prompt: "y" })).toBe("A rewrite.");
    expect(await generatePlain({ model: model("   "), instructions: "x", prompt: "y" })).toBeNull();
    expect(
      await generatePlain({ model: model(() => { throw new Error("boom"); }), instructions: "x", prompt: "y" }),
    ).toBeNull();
  });
});
