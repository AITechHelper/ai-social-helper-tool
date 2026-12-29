// The brief sent to the image model. One short, consistent description per
// business, so a month of posts looks like one photographer shot it.
// The AI only makes the photo: words, logo and colors are added by composePost.

import { colorName, type Layout } from "./brandLook";

const MOODS: [RegExp, string][] = [
  [/luxur|elegant|sophisticat|premium|professional|confident|bold/i,
    "crisp directional daylight, rich natural contrast, composed and self-assured"],
  [/fun|play|energetic|excit|humor|witty/i,
    "bright open daylight, lively color, a sense of movement"],
  [/calm|gentle|sooth|inspir|minimal/i,
    "soft window or overcast light, quiet uncluttered space, muted natural color"],
];

/** The same lighting and mood on every photo for this business. */
export function photoMood(tone?: string): string {
  return MOODS.find(([re]) => re.test(String(tone || "")))?.[1]
    ?? "warm early-morning or late-afternoon sun, true-to-life color, friendly and approachable";
}

const COMPOSITION: Record<Layout, string> = {
  raw: "One clear subject, with breathing room around it.",
  clean: "One clear subject. Keep the bottom right corner simple.",
  headline: "Subject in the upper two thirds. Keep the bottom third simple and low in detail, such as ground, lawn, counter or shadow.",
  framed: "One clear subject near the center, with space on every side.",
  branded: "Subject in the upper half of the frame. Nothing important in the bottom third.",
  graphic: "",
};

function brandColorLine(primary?: string, secondary?: string): string {
  // Black, white and gray say nothing about a brand: those are the defaults.
  const names = [primary, secondary]
    .filter((hex): hex is string => !!hex)
    .map(colorName)
    .filter((n) => !/black|white|gray/.test(n));
  if (!names.length) return "";
  return `Brand color: let ${[...new Set(names)].join(" and ")} show up naturally in one or two real things, such as clothing, plants, a door or a tool. Never as a tint, filter or overlay.`;
}

export type BriefInput = {
  niche: string;
  audience?: string;
  tone?: string;
  scene: string;
  layout: Layout;
  primaryColor?: string;
  secondaryColor?: string;
};

const NO_GRAPHICS =
  "The photo contains no words, letters, numbers, logos, watermarks, borders or graphic shapes. Signs, screens, clothing and packaging are plain and unmarked.";

export function buildImageBrief(b: BriefInput): string {
  return [
    `A photograph for a social media post by this business: ${b.niche}.`,
    `Scene: ${b.scene.trim() || `an honest everyday moment at work for a ${b.niche}`}`,
    b.audience ? `It should feel familiar to: ${b.audience}.` : "",
    `Look, the same on every photo for this business: ${photoMood(b.tone)}. Shot on a full-frame camera with a 35mm lens at eye level, natural depth of field, real textures and small imperfections. Documentary, not staged like a stock photo.`,
    brandColorLine(b.primaryColor, b.secondaryColor),
    `Composition: ${COMPOSITION[b.layout]}`.trim(),
    "Anyone in the photo is busy with what they are doing, not posing for the camera. Tools, hands and equipment are accurate and used correctly.",
    NO_GRAPHICS,
  ].filter(Boolean).join("\n");
}

/** For "change the photo": keep everything except what was asked for. */
export function buildEditBrief(change: string): string {
  return [
    `Edit this photo. Change only this: ${change.trim()}`,
    "Keep everything else as it is: the same people, place, camera angle, framing, light and color.",
    NO_GRAPHICS,
  ].join("\n");
}

