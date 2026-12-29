// Makes a finished post image on the server, so posts get done with nobody's phone open.

import path from "node:path";
import { GlobalFonts, createCanvas, loadImage } from "@napi-rs/canvas";
import { FONT_FAMILY, drawPost, postSize, type ComposeInput, type Picture } from "./drawPost";

const FONT_FILE = path.join(process.cwd(), "public/fonts/montserrat.woff2");

const open = async (dataUrl: string) =>
  (await loadImage(Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64"))) as unknown as Picture;

export async function composeOnServer({ photo, ...input }: ComposeInput): Promise<string> {
  // Without its font every word would come out blank, so stop rather than post that.
  if (!GlobalFonts.has(FONT_FAMILY) && !GlobalFonts.registerFromPath(FONT_FILE, FONT_FAMILY)) {
    throw new Error("The post font is missing on the server.");
  }
  const picture = photo ? await open(photo) : null;
  const logo = input.brand.logoBase64 ? await open(input.brand.logoBase64).catch(() => null) : null;
  const { w, h } = postSize(input.format);
  const canvas = createCanvas(w, h);
  drawPost(canvas.getContext("2d") as unknown as CanvasRenderingContext2D, input, picture, logo);
  return `data:image/jpeg;base64,${canvas.toBuffer("image/jpeg", 92).toString("base64")}`;
}
