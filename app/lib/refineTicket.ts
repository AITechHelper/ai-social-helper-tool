// A photo change comes free with each new post. This signed pass proves one
// was made, so the free change can't be used as unlimited free images.
import { createHmac, timingSafeEqual } from "crypto";

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function sign(body: string): Buffer {
  const secret = process.env.CLERK_SECRET_KEY;
  if (!secret) throw new Error("CLERK_SECRET_KEY is not set");
  return createHmac("sha256", secret).update(`refine:${body}`).digest();
}

export function createRefineTicket(userId: string, postId: string, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify([userId, postId, now + MAX_AGE_MS])).toString("base64url");
  return `${body}.${sign(body).toString("base64url")}`;
}

/** The post id the ticket is for, or null if it isn't this user's or has run out. */
export function readRefineTicket(ticket: unknown, userId: string, now = Date.now()): string | null {
  const [body, sig, extra] = String(ticket ?? "").split(".");
  if (!body || !sig || extra !== undefined) return null;
  const given = Buffer.from(sig, "base64url");
  const want = sign(body);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  const [owner, postId, expires] = JSON.parse(Buffer.from(body, "base64url").toString());
  return owner === userId && now < expires ? postId : null;
}
