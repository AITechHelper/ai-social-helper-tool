// What the manager knows about a business. Learned from its website, corrected
// by the owner, and the only source of facts for the posts it writes.

export type Service = { name: string; detail: string };
export type News = { text: string; until: string }; // until: YYYY-MM-DD

export type Brain = {
  summary: string;
  services: Service[];
  areas: string[];
  strengths: string[]; // true facts the posts may state
  questions: string[]; // what customers ask
  seasons: string[]; // what matters when
  never: string[]; // topics and phrases to stay away from
  news: News[]; // offers, finished jobs, openings
  examples: string[]; // captions the owner rewrote, to copy the voice
};

export const EMPTY_BRAIN: Brain = {
  summary: "", services: [], areas: [], strengths: [], questions: [], seasons: [], never: [], news: [], examples: [],
};

const line = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function lines(v: unknown, count: number, max = 200): string[] {
  const seen = new Set<string>();
  return (Array.isArray(v) ? v : [])
    .map((x) => line(x, max))
    .filter((x) => x && !seen.has(x.toLowerCase()) && !!seen.add(x.toLowerCase()))
    .slice(0, count);
}

/** Whatever came in (AI, browser, database) as a well-formed brain. */
export function cleanBrain(raw: any): Brain {
  const names = new Set<string>();
  return {
    summary: line(raw?.summary, 500),
    services: (Array.isArray(raw?.services) ? raw.services : [])
      .map((s: any) => ({ name: line(s?.name ?? s, 80), detail: line(typeof s === "object" ? s?.detail : "", 240) }))
      .filter((s: Service) => s.name && !names.has(s.name.toLowerCase()) && !!names.add(s.name.toLowerCase()))
      .slice(0, 25),
    areas: lines(raw?.areas, 15, 80),
    strengths: lines(raw?.strengths, 15),
    questions: lines(raw?.questions, 15),
    seasons: lines(raw?.seasons, 12),
    never: lines(raw?.never, 30),
    news: (Array.isArray(raw?.news) ? raw.news : [])
      .map((n: any) => ({ text: line(n?.text, 400), until: /^\d{4}-\d\d-\d\d$/.test(n?.until) ? n.until : "" }))
      .filter((n: News) => n.text && n.until)
      .slice(-10),
    examples: (Array.isArray(raw?.examples) ? raw.examples : []).map((x: unknown) => line(x, 400)).filter(Boolean).slice(-5),
  };
}

export const hasBrain = (b: Brain) => !!(b.summary || b.services.length);

/** News still true on that day. */
export const newsOn = (b: Brain, day: string) => b.news.filter((n) => n.until >= day);

/** The brain as the writer reads it. Only news still true on that day is included. */
export function brainFacts(b: Brain, day = new Date().toISOString().slice(0, 10)): string {
  const list = (label: string, items: string[]) => (items.length ? `${label}:\n${items.map((i) => `- ${i}`).join("\n")}` : "");
  return [
    b.summary && `About: ${b.summary}`,
    list("Services", b.services.map((s) => (s.detail ? `${s.name}: ${s.detail}` : s.name))),
    b.areas.length ? `Areas served: ${b.areas.join(", ")}` : "",
    list("True facts", b.strengths),
    list("Customers ask", b.questions),
    list("Seasons", b.seasons),
    list("New right now", newsOn(b, day).map((n) => `${n.text} (true until ${n.until})`)),
    list("Never", b.never),
    list("Captions in the owner's own words, to match for voice only", b.examples),
  ].filter(Boolean).join("\n");
}

/** Everything a claim may be backed by. "Never" and past captions prove nothing. */
export const brainProof = (b: Brain, day?: string) => brainFacts({ ...b, never: [], examples: [], questions: [] }, day);
