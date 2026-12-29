import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createRefineTicket, readRefineTicket } from "../app/lib/refineTicket";
import { shouldRenewToken } from "../app/lib/instagram";

beforeEach(() => { vi.stubEnv("CLERK_SECRET_KEY", "test-secret"); });
afterEach(() => { vi.unstubAllEnvs(); });

it("a photo change needs this user's own unexpired ticket", () => {
  const t = createRefineTicket("user_1", "post_1", 1000);
  expect(readRefineTicket(t, "user_1", 2000)).toBe("post_1");
  expect(readRefineTicket(t, "user_2", 2000)).toBeNull();
  expect(readRefineTicket(t, "user_1", 1000 + 25 * 3600e3)).toBeNull();
  const forged = Buffer.from(JSON.stringify(["user_2", "post_1", 9e15])).toString("base64url") + "." + t.split(".")[1];
  for (const bad of [forged, "", "a.b", undefined, `${t}.x`]) expect(readRefineTicket(bad, "user_2", 2000)).toBeNull();
});

it("renews Instagram before it runs out, not after", () => {
  const day = 86400e3;
  const at = (d: number) => new Date(d * day);
  expect(shouldRenewToken(at(60), 0)).toBe(false);
  expect(shouldRenewToken(at(30), 0)).toBe(true);
  expect(shouldRenewToken(at(1), 2 * day)).toBe(false);
  expect(shouldRenewToken(null, 0)).toBe(false);
});
