// "Shorten" may only keep the author's own sentences, in their original order.

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

/** Splits on sentence-ending punctuation followed by a space, and on line breaks. */
export function splitSentences(text: string): string[] {
  return (text ?? "")
    .split(/\n+/)
    .flatMap((line) => collapse(line).split(/(?<=[.!?…])\s+/))
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * True when every sentence of `candidate` is a sentence of `original`, exactly, in the same
 * order, and the candidate is shorter. Anything else (a changed word, a reordered or invented
 * sentence, an unchanged copy) is rejected.
 */
export function isSentenceSubset(candidate: string, original: string): boolean {
  const kept = splitSentences(candidate);
  const source = splitSentences(original);
  if (kept.length === 0 || kept.length >= source.length && collapse(candidate) === collapse(original)) return false;
  if (collapse(candidate).length >= collapse(original).length) return false;

  let from = 0;
  for (const sentence of kept) {
    const at = source.indexOf(sentence, from);
    if (at === -1) return false;
    from = at + 1;
  }
  return true;
}
