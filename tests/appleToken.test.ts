import { beforeAll, describe, expect, it } from "vitest";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey } from "jose";
import { verifyAppleIdentityToken } from "../app/lib/appleToken";

const AUD = "com.aitechhelper.aisocialhelper";
const ISS = "https://appleid.apple.com";
type Key = Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];
let apple: Key, attacker: Key, keys: JWTVerifyGetKey;

beforeAll(async () => {
  const real = await generateKeyPair("RS256");
  apple = real.privateKey;
  attacker = (await generateKeyPair("RS256")).privateKey;
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(real.publicKey)), kid: "k1", alg: "RS256" }] });
});

function token(key: Key, o: { aud?: string; iss?: string; exp?: string; claims?: object } = {}) {
  return new SignJWT({ email: "a@b.com", email_verified: "true", ...o.claims })
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setSubject("apple-1").setIssuer(o.iss ?? ISS).setAudience(o.aud ?? AUD)
    .setIssuedAt().setExpirationTime(o.exp ?? "5m").sign(key);
}

describe("verifyAppleIdentityToken", () => {
  it("accepts a token Apple signed for this app", async () => {
    expect(await verifyAppleIdentityToken(await token(apple), keys)).toEqual({ sub: "apple-1", email: "a@b.com" });
  });
  it("rejects a token signed by someone else", async () => {
    await expect(verifyAppleIdentityToken(await token(attacker), keys)).rejects.toThrow();
  });
  it("rejects an unsigned, hand-made token (the old hole)", async () => {
    const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const claims = { sub: "x", email: "victim@b.com", iss: ISS, aud: AUD, exp: Date.now() };
    await expect(verifyAppleIdentityToken(`${enc({ alg: "none" })}.${enc(claims)}.`, keys)).rejects.toThrow();
  });
  it("rejects tokens for another app, another issuer, or expired", async () => {
    for (const o of [{ aud: "com.other.app" }, { iss: "https://evil.example" }, { exp: "-1m" }])
      await expect(verifyAppleIdentityToken(await token(apple, o), keys)).rejects.toThrow();
  });
  it("ignores an email Apple hasn't verified", async () => {
    const t = await token(apple, { claims: { email_verified: false } });
    expect((await verifyAppleIdentityToken(t, keys)).email).toBeUndefined();
  });
});
