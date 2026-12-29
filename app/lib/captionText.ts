// Tidying what the caption writer returns. Pure functions.

export const CAPTION_MAX: Record<string, number> = { Short: 160, Medium: 240, Long: 360 };
export const captionMax = (length?: string) => CAPTION_MAX[length ?? ""] ?? CAPTION_MAX.Medium;

/** Shortens to the last full sentence that fits, or the last full word if that loses too much. */
export function trimCaption(caption: string, max: number): string {
  const text = caption.trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(...[...cut.matchAll(/[.!?]["”’)]?(?=\s|$)/g)].map((m) => m.index + m[0].length), 0);
  if (end >= max * 0.5) return cut.slice(0, end);
  return cut.replace(/\s+\S*$/, "").replace(/[,;:\-–—\s]+$/, "") + "…";
}

/** Exactly formatted, no repeats, never more than asked for. */
export function cleanHashtags(raw: unknown, count: number): string {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const word of String(raw ?? "").split(/[\s,]+/)) {
    const tag = word.replace(/[^\p{L}\p{N}_]/gu, "");
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    tags.push(`#${tag}`);
  }
  return tags.slice(0, Math.max(0, count)).join(" ");
}
