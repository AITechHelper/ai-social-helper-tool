import { createHmac, randomBytes, timingSafeEqual } from "crypto";

export type OAuthProvider = "instagram" | "facebook";

const MAX_AGE_SECONDS = 10 * 60;

interface StatePayload {
  userId: string;
  provider: OAuthProvider;
  nonce: string;
  expiresAt: number;
}

function sign(body: string): Buffer {
  const secret = process.env.CLERK_SECRET_KEY;
  if (!secret) throw new Error("CLERK_SECRET_KEY is not set");
  return createHmac("sha256", secret).update(`oauth-state:${body}`).digest();
}

/** Signed, short-lived "state" for a connect link, plus the nonce to keep in a cookie. */
export function createOAuthState(userId: string, provider: OAuthProvider) {
  const nonce = randomBytes(16).toString("base64url");
  const payload: StatePayload = {
    userId,
    provider,
    nonce,
    expiresAt: Date.now() + MAX_AGE_SECONDS * 1000,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return { state: `${body}.${sign(body).toString("base64url")}`, nonce };
}

/** The state we issued, or null if it was changed, expired, or made for the other network. */
export function readOAuthState(
  state: string | null | undefined,
  provider: OAuthProvider
): { userId: string; nonce: string } | null {
  const [body, signature, extra] = (state ?? "").split(".");
  if (!body || !signature || extra !== undefined) return null;

  const given = Buffer.from(signature, "base64url");
  const expected = sign(body);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as StatePayload;
  if (payload.provider !== provider || payload.expiresAt < Date.now()) return null;
  return { userId: payload.userId, nonce: payload.nonce };
}

export const oauthCookieName = (provider: OAuthProvider) => `oauth_state_${provider}`;

export const oauthCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/api",
  maxAge: MAX_AGE_SECONDS,
};
