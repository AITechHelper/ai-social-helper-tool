import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import OpenAI, { toFile } from "openai";
import { getTokenStatus, useToken as chargeToken } from "../../lib/tokens";
import {
  getTemplate, buildPillarPromptEnrichment, getRandomPillarScene, nicheKeyFromLabel,
  type ContentPillar, type NicheTemplate,
} from "../../lib/nicheTemplates";
import { IMAGE_MODEL, IMAGE_QUALITY, IMAGE_SIZE, TEXT_MODEL, TEXT_REASONING } from "../../lib/aiModels";
import { cleanHeadline, layoutForStyle, layoutNeedsPhoto, HEADLINE_MAX } from "../../lib/brandLook";
import { buildEditBrief, buildImageBrief } from "../../lib/imageBrief";
import { getCaptionStructure, postTypeToGuidance } from "../../lib/captionGuidance";
import { captionMax, cleanHashtags, trimCaption } from "../../lib/captionText";
import { createRefineTicket, readRefineTicket } from "../../lib/refineTicket";
import { getMediaAsset } from "../../lib/mediaAssets";
import { getProfiles } from "../../lib/brandProfiles";

export const runtime = "nodejs";

type Body = {
  requestId?: string;
  niche?: string;
  audience?: string;
  tone?: string;
  goal?: string; // post type label
  specificRequest?: string;
  captionLength?: "Short" | "Medium" | "Long";
  hashtagCount?: number;
  imageStyle?: string;
  primaryColor?: string;
  secondaryColor?: string;
  dayContext?: { day: string; title: string; detail: string } | null;
  callToAction?: string;
  profileId?: string;
  pillarType?: string; // the weekly plan's theme for that day
  userThought?: string;
  imageDescription?: string;
  /** Use this photo from the user's library instead of making one. */
  photoAssetId?: string;

  /** Change the photo of a post just made: needs its ticket and photo. */
  refinementText?: string;
  refineTicket?: string;
  photo?: string;

  /** The caption worked but the photo didn't: make only the photo. */
  retryScene?: string;
};

export type GeneratedPost = {
  caption: string;
  hashtags: string;
  headline: string;
  scene: string;
  /** The clean photo, no words or logo. Empty for words-only posts or when it failed. */
  imageBase64: string;
  imageError?: string;
  refineTicket?: string;
  createdAt: number;
};

// Same request sent twice (a double tap, a reload) gets the same post back.
const recent = new Map<string, GeneratedPost>();
const usedTickets = new Set<string>();

const text = (v: unknown, max = 600) => String(v ?? "").trim().slice(0, max);
const fail = (message: string, status = 500) => NextResponse.json({ error: message }, { status });

const isSafetyRejection = (err: any) =>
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

async function makePhoto(client: OpenAI, prompt: string, softer: string): Promise<string> {
  try {
    return toDataUrl((await client.images.generate({ ...imageOptions, prompt } as any)) as any);
  } catch (err) {
    if (!isSafetyRejection(err)) throw err;
    return toDataUrl((await client.images.generate({ ...imageOptions, prompt: softer } as any)) as any);
  }
}

async function editPhoto(client: OpenAI, photo: string, change: string): Promise<string> {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(photo);
  if (!match) throw new Error("That photo can't be edited.");
  const file = await toFile(Buffer.from(match[2], "base64"), `photo.${match[1].split("/")[1]}`, { type: match[1] });
  return toDataUrl(
    (await client.images.edit({ ...imageOptions, image: file, prompt: buildEditBrief(change) } as any)) as any
  );
}

/* ------------------------------ Words ------------------------------ */

async function findPillar(userId: string, niche: string, body: Body): Promise<ContentPillar | null> {
  if (!body.pillarType) return null;
  const builtIn = getTemplate(nicheKeyFromLabel(niche))?.pillars[body.pillarType];
  if (builtIn) return builtIn;
  // Every other business has its own weekly plan, saved on the brand profile.
  const profile = (await getProfiles(userId)).find((p) => p.id === body.profileId);
  const template = profile?.generatedTemplate as NicheTemplate | null | undefined;
  return template?.pillars?.[body.pillarType] ?? null;
}

function writerInstructions(o: { max: number; tags: number; ownPhoto: boolean; cta: string; postType: string }) {
  const structure = getCaptionStructure(o.postType);
  return `You write social media posts for small businesses. Return only JSON:
{"caption": string, "headline": string, "hashtags": string, "scene": string}

FACTS
- Use the offer, facts and dates the business gives you, word for word where it matters.
- Never invent discounts, prices, dates, guarantees, years in business, results, awards, reviews, or how full the schedule is. When nothing specific is given, use widely true observations about the trade.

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
- Something a photographer could really shoot. No words, signs, logos, screens, split images or before-and-after panels.`}`;
}

async function writePost(client: OpenAI, instructions: string, input: string, photo?: string) {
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

/* ------------------------------ Route ------------------------------ */

export async function POST(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) return fail("Please sign in again.", 401);
    const body = (await req.json()) as Body;

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return fail("The AI service isn't set up yet (OPENAI_API_KEY is missing).");
    const client = new OpenAI({ apiKey });

    // Change the photo of a post they just made. Included with the post, once.
    const change = text(body.refinementText);
    if (change) {
      const postId = readRefineTicket(body.refineTicket, userId);
      if (!postId || usedTickets.has(postId)) return fail("The photo change for this post has been used.", 403);
      usedTickets.add(postId);
      try {
        return NextResponse.json({ result: { imageBase64: await editPhoto(client, String(body.photo ?? ""), change) } });
      } catch (err: any) {
        usedTickets.delete(postId);
        console.error("Photo change failed:", err?.message);
        return fail(isSafetyRejection(err) ? "The AI won't make that change. Try describing it another way." : "The photo change didn't work. Please try again.", 502);
      }
    }

    let tokenData = await getTokenStatus(userId);
    if (tokenData.remaining <= 0) return fail("No tokens remaining", 403);

    const niche = text(body.niche, 120) || "local business";
    const audience = text(body.audience, 200) || "customers";
    const tone = text(body.tone, 40) || "Confident";
    const layout = layoutForStyle(body.imageStyle);
    const brief = (scene: string) => buildImageBrief({
      niche, audience, tone, scene, layout,
      primaryColor: body.primaryColor, secondaryColor: body.secondaryColor,
    });

    // The caption is already written; only the photo is missing.
    const retryScene = text(body.retryScene);
    if (retryScene) {
      const imageBase64 = await makePhoto(client, brief(retryScene), brief(""));
      tokenData = await chargeToken(userId);
      const refineTicket = createRefineTicket(userId, crypto.randomUUID());
      return NextResponse.json({ result: { imageBase64, refineTicket }, tokenData });
    }

    const cacheKey = body.requestId ? `${userId}:${body.requestId}` : "";
    const again = cacheKey && recent.get(cacheKey);
    if (again) return NextResponse.json({ result: again, tokenData });

    let ownPhoto = "";
    if (body.photoAssetId) {
      ownPhoto = (await getMediaAsset(userId, body.photoAssetId))?.imageBase64 ?? "";
      if (!ownPhoto) return fail("That photo isn't in your library anymore. Please pick another.", 404);
    }

    const postType = text(body.goal, 120) || "Everyday Post";
    const guide = postTypeToGuidance(postType);
    const pillar = await findPillar(userId, niche, body).catch(() => null);
    const request = text(body.specificRequest);
    const thought = text(body.userThought);
    const direction = text(body.imageDescription);
    const tags = Math.max(0, Math.min(30, Math.round(Number(body.hashtagCount ?? 12)) || 0));
    const max = captionMax(body.captionLength);

    const input = [
      `Business: ${niche}`,
      `Customers: ${audience}`,
      `Voice: ${tone}`,
      `Kind of post: ${postType}. ${guide.caption}`,
      body.dayContext ? `Planned for that day: ${text(body.dayContext.title, 120)}. ${text(body.dayContext.detail, 300)}` : "",
      request ? `What this post is about: ${request}` : "No topic was given, so choose a useful one for this kind of post.",
      thought ? `The owner's own thought, to weave in without quoting: ${thought}` : "",
      pillar ? `This business's plan for the day:\n${buildPillarPromptEnrichment(pillar)}` : "",
      ownPhoto ? "" : `Photo idea: ${direction || guide.image}`,
      direction && !ownPhoto ? "The owner described the photo above. Keep every detail of it in the scene." : "",
      !direction && !ownPhoto && pillar ? `Another photo idea, if it suits the topic better: ${getRandomPillarScene(pillar)}` : "",
    ].filter(Boolean).join("\n");

    const parsed = await writePost(
      client,
      writerInstructions({ max, tags, ownPhoto: !!ownPhoto, cta: text(body.callToAction, 120), postType }),
      input,
      ownPhoto || undefined
    );

    const caption = trimCaption(String(parsed.caption ?? ""), max);
    if (!caption) return fail("The caption came back empty. Please try again.", 502);
    const scene = text(parsed.scene) || direction || guide.image;

    const result: GeneratedPost = {
      caption,
      hashtags: cleanHashtags(parsed.hashtags, tags),
      headline: cleanHeadline(parsed.headline, caption),
      scene,
      imageBase64: ownPhoto,
      createdAt: Date.now(),
    };

    if (!ownPhoto && layoutNeedsPhoto(layout)) {
      try {
        result.imageBase64 = await makePhoto(client, brief(scene), brief(guide.image));
      } catch (err: any) {
        // Keep the words: they can try the photo again without starting over.
        console.error("Photo failed:", err?.status, err?.message);
        result.imageError = "Your caption is ready, but the photo didn't come through. No token was used.";
        return NextResponse.json({ result, tokenData });
      }
    }

    if (result.imageBase64) result.refineTicket = createRefineTicket(userId, crypto.randomUUID());
    tokenData = await chargeToken(userId);

    if (cacheKey) {
      recent.set(cacheKey, result);
      if (recent.size > 20) recent.delete(recent.keys().next().value!);
    }
    return NextResponse.json({ result, tokenData });
  } catch (err: any) {
    console.error("/api/generate failed:", err);
    return fail("Something went wrong making this post. Please try again.");
  }
}
