// The abbreviate-only rule. Claude may cut a person's words down; it may never change them.
// Spec: Hangtime Phase 2 Build Plan, section 8.

export const ELLIPSIS = "…";
export const MIN_SEGMENT_WORDS = 3;

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();
const wordCount = (s: string) => (s ? s.split(" ").length : 0);

/**
 * True only when `candidate` is made of verbatim pieces of `source`:
 *  1. After collapsing whitespace, it splits on the ellipsis character into segments
 *     (a leading or trailing ellipsis is fine; an empty segment in the middle is not).
 *  2. Every segment appears in the source exactly, case-sensitive, and the segments
 *     appear in the same order as in the source.
 *  3. Every segment is at least three words long.
 * A segment may stop short of the source's own trailing punctuation, since it only has
 * to appear inside the source.
 */
export function isExcerpt(candidate: string, source: string): boolean {
  const text = collapse(candidate ?? "");
  const src = collapse(source ?? "");
  if (!text || !src) return false;

  const parts = text.split(ELLIPSIS).map((p) => p.trim());
  // Allow one ellipsis at either end; any other empty segment is a stray or doubled ellipsis.
  if (parts.length > 1 && parts[0] === "") parts.shift();
  if (parts.length > 1 && parts[parts.length - 1] === "") parts.pop();
  if (parts.length === 0 || parts.some((p) => p === "")) return false;

  let from = 0;
  for (const seg of parts) {
    if (wordCount(seg) < MIN_SEGMENT_WORDS) return false;
    const at = src.indexOf(seg, from);
    if (at === -1) return false;
    from = at + seg.length;
  }
  return true;
}

/**
 * Text on a wall piece is still faithful to its post when it is the whole title or description
 * (so a short title used as a caption is fine) or a valid excerpt of either.
 * Used for the editor's "Out of date" badge after a post is edited.
 */
export function matchesPost(text: string, title: string, description: string): boolean {
  const t = collapse(text);
  if (!t) return false;
  if (t === collapse(title) || t === collapse(description)) return true;
  return isExcerpt(t, title) || isExcerpt(t, description);
}

/**
 * Fallback blurb when Claude is unavailable: the first sentence of the description, cut at a
 * word boundary under `max` characters (with a trailing ellipsis when cut). It is always a
 * verbatim piece of the description. Returns "" when there isn't a usable passage.
 */
export function firstSentence(description: string, max = 140): string {
  const text = collapse(description ?? "");
  if (!text) return "";
  const end = text.search(/[.!?](\s|$)/);
  let sentence = end === -1 ? text : text.slice(0, end + 1);
  if (sentence.length >= max) {
    const cut = sentence.slice(0, max - 1);
    const at = cut.lastIndexOf(" ");
    sentence = `${(at > 0 ? cut.slice(0, at) : cut).replace(/[\s,;:]+$/, "")}${ELLIPSIS}`;
  }
  return isExcerpt(sentence, text) ? sentence : "";
}
