import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOAuthState, readOAuthState } from "../app/lib/oauthState";

beforeEach(() => { vi.stubEnv("CLERK_SECRET_KEY", "test-secret"); });
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("OAuth state", () => {
  it("round-trips", () => {
    const { state, nonce } = createOAuthState("user_1", "facebook");
    expect(readOAuthState(state, "facebook")).toEqual({ userId: "user_1", nonce });
  });
  it("rejects a bare user id (the old hole), junk and nothing", () => {
    for (const s of ["user_1", "a.b", "a.b.c", "", null]) expect(readOAuthState(s, "facebook")).toBeNull();
  });
  it("rejects a swapped user id", () => {
    const [body, sig] = createOAuthState("user_1", "facebook").state.split(".");
    const p = JSON.parse(Buffer.from(body, "base64url").toString());
    const forged = Buffer.from(JSON.stringify({ ...p, userId: "victim" })).toString("base64url");
    expect(readOAuthState(`${forged}.${sig}`, "facebook")).toBeNull();
  });
  it("rejects the other network and expired links", () => {
    const { state } = createOAuthState("user_1", "facebook");
    expect(readOAuthState(state, "instagram")).toBeNull();
    vi.useFakeTimers(); vi.setSystemTime(Date.now() + 11 * 60_000);
    expect(readOAuthState(state, "facebook")).toBeNull();
  });
});
