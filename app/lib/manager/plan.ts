// When the manager posts and what about. Pure functions.

import type { Service } from "./brain";

export type Platform = "instagram" | "facebook" | "both";
export type Settings = {
  on: boolean;
  days: number[]; // 0 = Sunday
  hour: number; // 0-23, the business's own time
  timeZone: string;
  platform: Platform;
  approval: "ask" | "auto";
};

export const DEFAULT_SETTINGS: Settings = {
  on: false, days: [1, 3, 5], hour: 9, timeZone: "America/New_York", platform: "both", approval: "ask",
};

export const PLAN_DAYS = 7;
const DAY_MS = 86400e3;

const validZone = (tz: unknown) => {
  try { new Intl.DateTimeFormat("en-US", { timeZone: String(tz) }); return !!tz; } catch { return false; }
};

export function cleanSettings(raw: any): Settings {
  const d = DEFAULT_SETTINGS;
  const days = [...new Set((Array.isArray(raw?.days) ? raw.days : d.days).map(Number))]
    .filter((n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 6).sort() as number[];
  const hour = Number(raw?.hour);
  return {
    on: raw?.on === true,
    days: days.length ? days : d.days,
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : d.hour,
    timeZone: validZone(raw?.timeZone) ? raw.timeZone : d.timeZone,
    platform: ["instagram", "facebook", "both"].includes(raw?.platform) ? raw.platform : d.platform,
    approval: raw?.approval === "auto" ? "auto" : "ask",
  };
}

/** The calendar day (YYYY-MM-DD) in the business's time zone. */
export const localDay = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

/** That hour on that day, in that time zone, as a real moment. */
export function zonedTime(day: string, hour: number, timeZone: string): Date {
  const wanted = Date.parse(`${day}T${String(hour).padStart(2, "0")}:00:00Z`);
  const shownAs = (ms: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric",
    }).formatToParts(new Date(ms)).map((x) => [x.type, +x.value]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  };
  let at = wanted;
  for (let i = 0; i < 2; i++) at += wanted - shownAs(at); // twice, for days the clocks change
  return new Date(at);
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** Posting times in the coming week with nothing planned that day. At least two hours away, so there is time to look. */
export function openSlots(s: Settings, taken: Date[], now = new Date(), days = PLAN_DAYS): Date[] {
  const busy = new Set(taken.map((t) => localDay(t, s.timeZone)));
  const today = localDay(now, s.timeZone);
  const slots: Date[] = [];
  for (let i = 0; i <= days; i++) {
    const day = addDays(today, i);
    if (!s.days.includes(new Date(`${day}T12:00:00Z`).getUTCDay()) || busy.has(day)) continue;
    const at = zonedTime(day, s.hour, s.timeZone);
    if (at.getTime() - now.getTime() >= 2 * 3600e3 && at.getTime() - now.getTime() <= days * DAY_MS) slots.push(at);
  }
  return slots;
}

/** Plans a week at a time, so the owner looks once: only when the last planned post is near. */
export const needsPlan = (planned: Date[], now = new Date()) =>
  !planned.some((t) => t.getTime() > now.getTime() + 2 * DAY_MS);

/** The first free day for something that just came up, any day of the week. */
export function nextFreeDay(s: Settings, taken: Date[], now = new Date()): Date {
  return openSlots({ ...s, days: [0, 1, 2, 3, 4, 5, 6] }, taken, now, 60)[0] ?? new Date(now.getTime() + DAY_MS);
}

/** Services in the order they're due a post: never posted first, then longest ago. */
export function servicesDue(services: Service[], recent: string[]): string[] {
  const last = (name: string) => {
    const i = recent.findIndex((r) => r.toLowerCase() === name.toLowerCase());
    return i < 0 ? Infinity : i; // recent is newest first
  };
  return services.map((s) => s.name).sort((a, b) => (last(a) === last(b) ? 0 : last(b) - last(a)));
}

const FILLER = new Set("the and for your you our with that this from what when why how are can not should have does its into about every".split(" "));
const words = (s: string) => new Set((s.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter((w) => !FILLER.has(w)).map((w) => w.replace(/(?:ing|ed|es|s)$/, "")));

/** Whether two topics are really the same post again. */
export function sameTopic(a: string, b: string): boolean {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return a.trim().toLowerCase() === b.trim().toLowerCase();
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / Math.min(x.size, y.size) >= 0.7;
}

export const KINDS = ["Educational Tip", "Myth Buster", "Problem → Solution", "Engagement Question", "Seasonal", "Announcement", "Promotion", "Hot Take", "Everyday Post"];

export type Idea = { topic: string; kind: string; service: string; why: string; photoId: string };

/** The planner's answer, kept to real services, real photos and new topics. */
export function cleanIdeas(raw: any, o: { count: number; services: string[]; photoIds: string[]; recent: string[]; hasOffer: boolean }): Idea[] {
  const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const photos = new Set(o.photoIds);
  const used: string[] = [...o.recent];
  const ideas: Idea[] = [];
  for (const r of Array.isArray(raw?.ideas) ? raw.ideas : []) {
    const topic = text(r?.topic, 300);
    if (!topic || used.some((u) => sameTopic(u, topic))) continue;
    let kind = KINDS.find((k) => k.toLowerCase() === text(r?.kind, 40).toLowerCase()) ?? "Educational Tip";
    // A promotion with nothing to promote is how made-up discounts happen.
    if (kind === "Promotion" && !o.hasOffer) kind = "Everyday Post";
    const photoId = photos.delete(text(r?.photoId, 80)) ? text(r?.photoId, 80) : "";
    used.push(topic);
    ideas.push({
      topic, kind, photoId,
      service: o.services.find((s) => s.toLowerCase() === text(r?.service, 80).toLowerCase()) ?? "",
      why: text(r?.why, 160),
    });
    if (ideas.length === o.count) break;
  }
  return ideas;
}
