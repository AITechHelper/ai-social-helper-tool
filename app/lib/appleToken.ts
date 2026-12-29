import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

// Apple puts the app's bundle id in "aud" for tokens from the native sign-in sheet.
const APPLE_AUDIENCE = "com.aitechhelper.aisocialhelper";
const APPLE_ISSUER = "https://appleid.apple.com";

const appleKeys = createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys"));

export interface AppleIdentity {
  sub: string;
  /** Only set when Apple says the address is verified. */
  email?: string;
}

/**
 * Check that Apple signed this token, for this app, and that it hasn't expired.
 * Throws otherwise. Nothing else in the sign-in request can be trusted.
 */
export async function verifyAppleIdentityToken(
  token: string,
  keys: JWTVerifyGetKey = appleKeys
): Promise<AppleIdentity> {
  const { payload } = await jwtVerify(token, keys, {
    issuer: APPLE_ISSUER,
    audience: APPLE_AUDIENCE,
    algorithms: ["RS256"],
    requiredClaims: ["sub", "exp"],
  });

  // Apple sends email_verified as either a boolean or a string.
  const verified = payload.email_verified === true || payload.email_verified === "true";
  return {
    sub: payload.sub!,
    email: verified && typeof payload.email === "string" ? payload.email : undefined,
  };
}
