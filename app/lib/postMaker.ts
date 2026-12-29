// Writes a post's words and makes its photo. Used when the owner makes a post
// themselves and when the manager makes one for them.

import OpenAI, { toFile } from "openai";
import { IMAGE_MODEL, IMAGE_QUALITY, IMAGE_SIZE, TEXT_MODEL, TEXT_REASONING } from "./aiModels";
import { HEADLINE_MAX } from "./brandLook";
import { buildEditBrief } from "./imageBrief";
import { getCaptionStructure } from "./captionGuidance";

export const isSafetyRejection = (err: any) =>
  (err?.status === 400 || err?.response?.status === 400) &&
  /safety|content.?policy|moderation/i.test(`${err?.code ?? ""} ${err?.message ?? ""}`);

/* ------------------------------ Photo ------------------------------ */

const imageOptions = {
  model: IMAGE_MODEL,
  size: IMAGE_SIZE,
  quality: IMAGE_QUALITY,
  output_format: "jpeg", // Instagram only takes JPEG
  output_compression: 92,
} as const;

function toDataUrl(res: { data?: { b64_json?: string }[] }): string {
  const b64 = res.data?.[0]?.b64_json;
  if (!b64) throw new Error("The image service returned no photo.");
  return `data:image/jpeg;base64,${b64}`;
}

export async function makePhoto(client: OpenAI, prompt: string, softer: string): Promise<string> {
  try {
    return toDataUrl((await client.images.generate({ ...imageOptions, prompt } as any)) as any);
  } catch (err) {
    if (!isSafetyRejection(err)) throw err;
    return toDataUrl((await client.images.generate({ ...imageOptions, prompt: softer } as any)) as any);
  }
}

export async function editPhoto(client: OpenAI, photo: string, change: string): Promise<string> {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(photo);
  if (!match) throw new Error("That photo can't be edited.");
  const file = await toFile(Buffer.from(match[2], "base64"), `photo.${match[1].split("/")[1]}`, { type: match[1] });
  return toDataUrl(
    (await client.images.edit({ ...imageOptions, image: file, prompt: buildEditBrief(change) } as any)) as any
  );
}

export function writerInstructions(o: { max: number; tags: number; ownPhoto: boolean; cta: string; postType: string; facts?: boolean }) {
  const structure = getCaptionStructure(o.postType);
  return `You write social media posts for small businesses. Return only JSON:
{"caption": string, "headline": string, "hashtags": string, "scene": string}

FACTS
- Use the offer, facts and dates the business gives you, word for word where it matters.
${o.facts ? `- "What we know about this business" was checked by the owner. Be specific with it: name the real service, area or detail that fits. If it isn't there, don't claim it.
- Obey its "Never" list.
` : ""}- Never invent discounts, prices, dates, guarantees, years in business, results, awards, reviews, or how full the schedule is. When nothing specific is given, use widely true observations about the trade.

caption
- At most ${o.max} characters, ending on a complete sentence. No emojis. No hashtags.
- Opening line: ${structure.hookStyle}. For example: ${structure.hookExamples.slice(0, 2).join(" / ")}
- Then: ${structure.structureHint}
- Close: ${o.cta ? `work in this call to action naturally: "${o.cta}"` : `one natural call to action, such as: ${structure.ctaOptions.join(", ")}`}
- Sound like the owner talking to a customer: specific, plain, with a point of view. Skip openers like "Hey there", "Check this out", "Are you looking for", "In today's world".
- Do not describe the photo.

headline
- The words printed on the image: 3 to 7 words, at most ${HEADLINE_MAX} characters. No hashtags, emojis, quotation marks or final period.
- A complete thought that makes sense without the caption, and is not a copy of the caption's first line.
- If there is an offer, the headline is the offer.

hashtags
- ${o.tags ? `One line with exactly ${o.tags} space-separated hashtags, a mix of trade, audience and topic.` : "An empty string."}

scene
${o.ownPhoto
    ? "- An empty string: the business is using its own photo."
    : `- One or two sentences describing a single real photograph that fits this exact post: who, doing what, where, at what time of day. Concrete and specific to the trade.
- It is an illustration, so neither the caption nor the headline may present it as this business's own finished job, customer or staff.
- Something a photographer could really shoot. No words, signs, logos, screens, split images or before-and-after panels.`}`;
}

export async function writePost(client: OpenAI, instructions: string, input: string, photo?: string) {
  const ask = (withPhoto: boolean) =>
    client.responses.create({
      model: TEXT_MODEL,
      reasoning: { effort: TEXT_REASONING },
      instructions,
      input: withPhoto
        ? [{ role: "user", content: [
            { type: "input_text", text: `${input}\n\nThe business's own photo for this post is attached. Write about what it really shows.` },
            { type: "input_image", image_url: photo!, detail: "low" },
          ] }]
        : input,
      temperature: 0.7,
      text: { format: { type: "json_object" } },
    } as any) as Promise<any>;
  let resp;
  try {
    resp = await ask(!!photo);
  } catch (err: any) {
    // A photo the writer can't read shouldn't stop the post.
    if (!photo || err?.status !== 400) throw err;
    resp = await ask(false);
  }
  try {
    return JSON.parse(resp.output_text || "{}");
  } catch {
    throw new Error("The caption came back garbled. Please try again.");
  }
}
