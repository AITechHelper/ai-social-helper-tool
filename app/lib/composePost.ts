// Turns a clean photo into a finished, branded post image in the browser.
// Every post, from an AI photo or the user's own, goes through here, so the
// logo, colors, type and spacing are the same each time and words are exact.

import {
  FORMATS, accentOn, coverCrop, fitHeadline, inkOn, layoutForStyle, parseHex, prettySite, toHex,
  type Layout, type PostFormat,
} from "./brandLook";

export type Brand = {
  name?: string;
  primaryColor?: string;
  secondaryColor?: string;
  logoBase64?: string;
  website?: string;
  phone?: string;
};

export type ComposeInput = {
  photo?: string | null;
  style: string;
  headline?: string;
  brand: Brand;
  format?: PostFormat;
};

type Ctx = CanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };

const FAMILY = "PostMontserrat, Arial, Helvetica, sans-serif";
let fontReady: Promise<void> | null = null;

function loadFont(): Promise<void> {
  fontReady ??= new FontFace("PostMontserrat", "url(/fonts/montserrat.woff2)", { weight: "100 900" })
    .load()
    .then((face) => { document.fonts.add(face); })
    .catch(() => { fontReady = null; }); // draws in Arial, tries again next time
  return fontReady;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That image could not be opened."));
    img.src = src;
  });
}

const setFont = (ctx: Ctx, weight: number, size: number) => { ctx.font = `${weight} ${size}px ${FAMILY}`; };

function drawPhoto(ctx: Ctx, img: HTMLImageElement, box: Box) {
  const { sx, sy, sw, sh } = coverCrop(img.width, img.height, box.w, box.h);
  ctx.drawImage(img, sx, sy, sw, sh, box.x, box.y, box.w, box.h);
}

/** Draws the headline inside the box and returns the height it used. */
function drawHeadline(
  ctx: Ctx, text: string, box: Box, color: string,
  opts: { max: number; lines: number; align?: "top" | "bottom" }
): number {
  const leading = 1.12;
  setFont(ctx, 800, 100);
  const { size, lines } = fitHeadline(
    text,
    { w: box.w, h: box.h, max: opts.max, min: 26, lines: opts.lines, leading },
    (t) => ctx.measureText(t).width
  );
  const height = lines.length * size * leading;
  const top = opts.align === "bottom" ? box.y + box.h - height : box.y;
  setFont(ctx, 800, size);
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  lines.forEach((line, i) => ctx.fillText(line, box.x, top + size * (0.92 + i * leading), box.w));
  return height;
}

/** Logo scaled to fit, on a white tile only where it would sit on a photo. */
function drawLogo(ctx: Ctx, logo: HTMLImageElement, box: Box, tile: boolean) {
  if (tile) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.28)";
    ctx.shadowBlur = box.w * 0.12;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, box.w * 0.2);
    ctx.fill();
    ctx.restore();
  }
  const inner = tile ? box.w * 0.8 : box.w;
  const scale = Math.min(inner / logo.width, inner / logo.height);
  const w = logo.width * scale;
  const h = logo.height * scale;
  ctx.drawImage(logo, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
}

/** One line of text, shrunk (never cut) until it fits. */
function drawLine(ctx: Ctx, text: string, x: number, y: number, maxW: number, weight: number, size: number, color: string, align: CanvasTextAlign = "left") {
  setFont(ctx, weight, size);
  const width = ctx.measureText(text).width;
  if (width > maxW) setFont(ctx, weight, Math.max(12, (size * maxW) / width));
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y, maxW);
}

/** The signature row: logo, business name, website and phone. */
function drawSignature(ctx: Ctx, brand: Brand, logo: HTMLImageElement | null, row: Box, bg: string) {
  const ink = inkOn(bg);
  const contact = [prettySite(brand.website), brand.phone?.trim()].filter(Boolean).join("  ·  ");
  const mid = row.y + row.h / 2;
  let x = row.x;
  if (logo) {
    drawLogo(ctx, logo, { x, y: row.y, w: row.h, h: row.h }, inkOn(bg) === "#ffffff");
    x += row.h * 1.25;
  }
  const w = row.x + row.w - x;
  const name = brand.name?.trim();
  if (name && contact) {
    drawLine(ctx, name, x, mid - row.h * 0.2, w, 700, row.h * 0.32, ink);
    drawLine(ctx, contact, x, mid + row.h * 0.24, w, 500, row.h * 0.26, ink);
  } else if (name || contact) {
    drawLine(ctx, name || contact, x, mid, w, 700, row.h * 0.34, ink);
  }
}

function drawCornerLogo(ctx: Ctx, logo: HTMLImageElement | null, w: number, h: number, pad: number) {
  if (!logo) return;
  const size = Math.min(w, h) * 0.13;
  drawLogo(ctx, logo, { x: w - pad - size, y: h - pad - size, w: size, h: size }, true);
}

export async function composePost(input: ComposeInput): Promise<string> {
  const { brand } = input;
  const headline = (input.headline || "").trim();
  let layout: Layout = layoutForStyle(input.style);
  if (layout === "headline" && !headline) layout = "clean";
  const photo = input.photo ? await loadImage(input.photo) : null;
  if (!photo && layout !== "graphic") throw new Error("This post has no photo yet.");
  await loadFont();
  const logo = brand.logoBase64 ? await loadImage(brand.logoBase64).catch(() => null) : null;

  const { w, h } = FORMATS[input.format ?? "portrait"];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const primary = toHex(parseHex(brand.primaryColor, [17, 17, 17]));
  const secondary = toHex(parseHex(brand.secondaryColor, [255, 255, 255]));
  const accent = accentOn(primary, secondary);
  const wide = w > h * 1.3;
  const short = Math.min(w, h);
  const pad = Math.round(short * 0.065);
  const rowH = Math.round(short * 0.1);
  const hasSignature = !!(logo || brand.name?.trim() || prettySite(brand.website) || brand.phone?.trim());

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, w, h);

  if (layout === "raw" || layout === "clean") {
    drawPhoto(ctx, photo!, { x: 0, y: 0, w, h });
    if (layout === "clean") drawCornerLogo(ctx, logo, w, h, pad * 0.7);
  }

  if (layout === "headline") {
    drawPhoto(ctx, photo!, { x: 0, y: 0, w, h });
    const shade = ctx.createLinearGradient(0, h * 0.42, 0, h);
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(0.5, "rgba(0,0,0,0.5)");
    shade.addColorStop(1, "rgba(0,0,0,0.82)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, h * 0.42, w, h * 0.58);
    const logoRoom = logo ? short * 0.13 + pad * 0.6 : 0;
    const box = { x: pad, y: h * 0.55, w: w - pad * 2 - logoRoom, h: h * 0.45 - pad };
    const used = drawHeadline(ctx, headline, box, "#ffffff", { max: short * 0.092, lines: 3, align: "bottom" });
    ctx.fillStyle = accentOn("#1a1a1a", secondary) === "#ffffff" ? accentOn("#1a1a1a", primary) : accentOn("#1a1a1a", secondary);
    ctx.fillRect(pad, h - pad - used - short * 0.035, short * 0.12, Math.max(4, short * 0.008));
    drawCornerLogo(ctx, logo, w, h, pad);
  }

  if (layout === "framed") {
    const edge = Math.round(short * 0.035);
    const foot = hasSignature ? rowH + edge * 2 : edge;
    drawPhoto(ctx, photo!, { x: edge, y: edge, w: w - edge * 2, h: h - edge - foot });
    if (hasSignature) {
      ctx.fillStyle = accent;
      ctx.fillRect(edge, h - foot, w - edge * 2, Math.max(4, short * 0.007));
      drawSignature(ctx, brand, logo, { x: edge * 1.5, y: h - rowH - edge * 0.8, w: w - edge * 3, h: rowH }, primary);
    }
  }

  if (layout === "branded") {
    const split = wide ? Math.round(w * 0.5) : Math.round(h * (w === h ? 0.58 : h > w * 1.5 ? 0.7 : 0.64));
    const panel: Box = wide
      ? { x: 0, y: 0, w: w - split, h }
      : { x: 0, y: split, w, h: h - split };
    drawPhoto(ctx, photo!, wide ? { x: w - split, y: 0, w: split, h } : { x: 0, y: 0, w, h: split });
    ctx.fillStyle = accent;
    const bar = Math.max(6, short * 0.012);
    if (wide) ctx.fillRect(w - split, 0, bar, h);
    else ctx.fillRect(0, split - bar, w, bar);
    const foot = hasSignature ? rowH + pad * 0.6 : 0;
    const inner = { x: panel.x + pad, y: panel.y + pad * 0.85, w: panel.w - pad * 2, h: panel.h - pad * 1.7 - foot };
    if (headline) drawHeadline(ctx, headline, inner, inkOn(primary), { max: short * (wide ? 0.12 : h > w * 1.5 ? 0.105 : 0.082), lines: wide ? 4 : 3 });
    if (hasSignature) drawSignature(ctx, brand, logo, { x: inner.x, y: h - pad * 0.85 - rowH, w: inner.w, h: rowH }, primary);
  }

  if (layout === "graphic") {
    // A quiet pair of brand-color rings gives the flat color some depth.
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = short * 0.05;
    for (const r of [0.34, 0.5]) {
      ctx.beginPath();
      ctx.arc(w, 0, short * r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = accent;
    const foot = hasSignature ? rowH + pad : 0;
    const box = { x: pad * 1.2, y: h * 0.24, w: w - pad * 2.4, h: h * 0.76 - pad * 1.5 - foot };
    ctx.fillRect(box.x, box.y - short * 0.055, short * 0.14, Math.max(6, short * 0.012));
    drawHeadline(ctx, headline || brand.name || "", box, inkOn(primary), { max: short * 0.135, lines: 5 });
    if (hasSignature) drawSignature(ctx, brand, logo, { x: box.x, y: h - pad * 1.2 - rowH, w: box.w, h: rowH }, primary);
  }

  return canvas.toDataURL("image/jpeg", 0.92);
}
