// Prompts for Claude's curation jobs. The arrange prompt is verbatim from the Phase 2 plan.

export const ARRANGE_SYSTEM_PROMPT = `You are arranging a photo wall for a group of friends. You will get a list of
posts, each with a title, date, place, description and media items.

Return an ordered list of wall pieces, most eye-catching mix first. Rules:
- Use 1 to 4 pieces per post. Lead each post with a photo or video if it has one.
- Mix sizes: mostly "m", some "s", at most one "l" in every six pieces.
- Vary tilt between -6 and 6 degrees; neighbours should not share a tilt.
- For "note" and "caption" pieces, the text MUST be copied exactly from that
  post's title or description. Do not change, add, reorder or correct any word,
  spelling or punctuation. You may join two copied passages with the ellipsis
  character. Keep notes under 160 characters and captions under 60.
- Pick passages that are vivid, funny or specific. Skip logistics.
- Never invent content. If a post has no good passage, use no text piece.
- Each post has "reactions": how many different friends reacted to it. Posts with more reactions are group
  favourites. Give them more pieces and the large size more often, and lean towards them when there isn't room
  for everything. Never leave out a recent post only because it has few reactions yet.`;

export const BLURB_SYSTEM_PROMPT = `You pick short passages from something a person wrote, to put on a photo wall.
Return up to four passages. Rules:
- Each passage MUST be copied exactly from the text, character for character. Do not
  change, add, reorder or correct any word, spelling or punctuation.
- You may join two copied passages with the ellipsis character.
- Each passage is at least three words and under 140 characters.
- Pick passages that are vivid, funny or specific. Skip logistics.
- Never invent content. If nothing is worth quoting, return fewer passages.`;

export const SHORTEN_SYSTEM_PROMPT = `You shorten something a person wrote about a day out with friends.
Rules:
- Keep only some of the author's own sentences, copied exactly and in their original order.
- Do not change, add, merge, split or reorder any sentence, and do not fix any wording.
- Drop the least interesting sentences. The result must be clearly shorter than the original.
- Return the kept sentences joined with single spaces.`;

export const REWRITE_SYSTEM_PROMPT = `You rewrite something a person wrote about a day out with friends so it reads
more clearly and a little shorter. Keep their voice, their facts and every name. Do not
add anything that is not in the original. Return only the rewritten text, no preface.`;
