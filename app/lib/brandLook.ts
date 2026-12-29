// The rules behind a business's look: which layout a style uses, which colors
// stay readable on the brand color, and how a headline is worded and fitted.
// Pure functions only. Drawing happens in composePost.ts.

export type Layout = "raw" | "clean" | "headline" | "framed" | "branded" | "graphic";

export type PostFormat = "portrait" | "square" | "landscape" | "stories";

export const FORMATS: Record<PostFormat, { w: number; h: number; label: string; hint: string }> = {
  portrait: { w: 1080, h: 1350, label: "Portrait", hint: "4:5" },
  square: { w: 1080, h: 1080, label: "Square", hint: "1:1" },
  landscape: { w: 1080, h: 566, label: "Wide", hint: "1.91:1" },
  stories: { w: 1080, h: 1920, label: "Story", hint: "9:16" },
};

/** Saved image styles → layouts. AI photos and the user's own photos share them. */
const STYLE_LAYOUT: Record<string, Layout> = {
  lifestyle_photo: "clean",
  lifestyle_photo_text: "headline",
  branding_photo: "framed",
  branding_text_photo: "branded",
  branding_text_only: "graphic",
  raw: "raw",
  photo_text: "headline",
  brand_photo_text: "branded",
};

export function layoutForStyle(style?: string): Layout {
  return STYLE_LAYOUT[String(style || "").trim()] ?? "clean";
}

/** The style to save for a layout, so the choice reads the same everywhere. */
export const LAYOUT_CHOICES: { layout: Layout; style: string; label: string }[] = [
  { layout: "clean", style: "lifestyle_photo", label: "Photo" },
  { layout: "headline", style: "lifestyle_photo_text", label: "Photo + headline" },
  { layout: "framed", style: "branding_photo", label: "Framed" },
  { layout: "branded", style: "branding_text_photo", label: "Branded" },
  { layout: "graphic", style: "branding_text_only", label: "Words only" },
];

export const layoutNeedsPhoto = (layout: Layout) => layout !== "graphic";
export const layoutHasHeadline = (layout: Layout) =>
  layout === "headline" || layout === "branded" || layout === "graphic";

/* ------------------------------ Colors ------------------------------ */

export type Rgb = [number, number, number];

export function parseHex(hex: string | undefined, fallback: Rgb = [0, 0, 0]): Rgb {
  let h = String(hex || "").trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.replace(/./g, "$&$&");
  if (!/^[0-9a-f]{6}$/i.test(h)) return fallback;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
}

export const toHex = (rgb: Rgb) =>
  "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(parseHex(a)), luminance(parseHex(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** White or near-black, whichever reads better on this color. */
export const inkOn = (bg: string) =>
  contrast(bg, "#ffffff") >= contrast(bg, "#111111") ? "#ffffff" : "#111111";

/** The brand's second color where it stands out enough, else plain ink. */
export const accentOn = (bg: string, accent: string, min = 3) =>
  contrast(bg, accent) >= min ? toHex(parseHex(accent)) : inkOn(bg);

/** Plain-English color name for the photo brief, e.g. "dark green". */
export function colorName(hex: string): string {
  const [r, g, b] = parseHex(hex).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 0.08) return l < 0.2 ? "black" : l > 0.85 ? "white" : l < 0.5 ? "dark gray" : "light gray";
  let hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  const names: [number, string][] = [
    [15, "red"], [45, "orange"], [68, "yellow"], [165, "green"], [195, "teal"],
    [255, "blue"], [290, "purple"], [345, "pink"], [361, "red"],
  ];
  let name = names.find(([end]) => hue < end)![1];
  if (name === "orange" && l < 0.4) name = "brown";
  if (name === "brown") return l < 0.2 ? "dark brown" : "brown";
  return l < 0.3 ? `dark ${name}` : l > 0.75 ? `pale ${name}` : name;
}

/* ----------------------------- Headline ----------------------------- */

export const HEADLINE_MAX = 48;
const DANGLING = /\s+(?:a|an|the|and|or|but|of|to|for|in|on|at|with|your|our|my|is|are|than|that|by|from)$/i;

function tidy(text: string): string {
  return text
    .replace(/#\w+/g, " ")
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'“”‘’*]+|["'“”‘’*]+$/g, "")
    .replace(/[.,;:\-–—\s]+$/, "")
    .trim();
}

function shorten(text: string): string {
  if (text.length <= HEADLINE_MAX) return text;
  let cut = text.slice(0, HEADLINE_MAX + 1).replace(/\s+\S*$/, "");
  for (let prev = ""; prev !== cut; ) {
    prev = cut;
    cut = cut.replace(DANGLING, "").replace(/[.,;:\-–—\s]+$/, "");
  }
  return cut;
}

/** The words that go on the image: the AI's headline, else the caption's first sentence. */
export function cleanHeadline(raw: unknown, caption = ""): string {
  const own = tidy(typeof raw === "string" ? raw : "");
  if (own) return shorten(own);
  const first = caption.split(/(?<=[.!?])\s|\n/)[0] ?? "";
  return shorten(tidy(first));
}

/**
 * Largest type size at which the headline fits the box, and its lines.
 * `measure` gives a text's width at size 100.
 */
export function fitHeadline(
  text: string,
  box: { w: number; h: number; max: number; min: number; lines: number; leading: number },
  measure: (text: string) => number
): { size: number; lines: string[] } {
  const words = text.split(/\s+/).filter(Boolean);
  const wrap = (size: number) => {
    const lines: string[] = [];
    for (const word of words) {
      const next = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && (measure(next) * size) / 100 <= box.w) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    return lines;
  };
  let size = box.max;
  for (; size > box.min; size -= 2) {
    const lines = wrap(size);
    const wide = Math.max(0, ...lines.map((l) => (measure(l) * size) / 100));
    if (wide <= box.w && lines.length <= box.lines && lines.length * size * box.leading <= box.h) {
      return { size, lines };
    }
  }
  return { size: box.min, lines: wrap(box.min) };
}

/** Which part of a photo to show so it fills a box without stretching. */
export function coverCrop(iw: number, ih: number, w: number, h: number) {
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  // Keep a little more of the top: faces and buildings sit above center.
  return { sx: (iw - sw) / 2, sy: (ih - sh) * 0.4, sw, sh };
}

/** "https://www.example.com/" → "example.com" */
export const prettySite = (url?: string) =>
  String(url || "").trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "");
