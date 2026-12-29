// Reads a business's website: the home page and the few pages that say the most.
// The address comes from a user, so it may only ever reach the public internet.

import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";

const PAGES = 6;
const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 8000;

export class SiteError extends Error {}

const notPublic = new net.BlockList();
for (const [ip, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) notPublic.addSubnet(ip, bits, "ipv4");
const publicV6 = new net.BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
for (const [ip, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]] as const) notPublic.addSubnet(ip, bits, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) return !notPublic.check(ip, "ipv4");
  // Only ordinary internet IPv6. This leaves out ::1, fc00::, fe80:: and IPv4 in disguise.
  return kind === 6 && publicV6.check(ip, "ipv6") && !notPublic.check(ip, "ipv6");
}

/** Checks the address at the moment of connecting, so it can't change in between. */
const safeLookup: net.LookupFunction = (host, options, done) => {
  dns.lookup(host, { ...options, all: true }, (err, found) => {
    const list = (found ?? []) as unknown as dns.LookupAddress[];
    if (err) return done(err, "", 4);
    if (!list.length || list.some((a) => !isPublicAddress(a.address))) return done(new SiteError("That address isn't a public website."), "", 4);
    if (options.all) return (done as any)(null, list);
    done(null, list[0].address, list[0].family);
  });
};

export function siteUrl(raw: string): URL {
  const typed = raw.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`);
  } catch {
    throw new SiteError("That doesn't look like a website address.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port || !host.includes(".") && !net.isIP(host)) {
    throw new SiteError("That doesn't look like a website address.");
  }
  // Number addresses skip the lookup, so they're checked here.
  if (net.isIP(host) && !isPublicAddress(host)) throw new SiteError("That address isn't a public website.");
  return url;
}

function get(url: URL): Promise<{ status: number; location?: string; type: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).get(url, {
      lookup: safeLookup,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AISocialHelper/1.0)", Accept: "text/html", "Accept-Encoding": "gzip, br" },
    }, (res) => {
      const done = (body: string) => resolve({
        status: res.statusCode ?? 0, location: res.headers.location, type: String(res.headers["content-type"] ?? ""), body,
      });
      if (res.headers.location) { res.destroy(); return done(""); }
      const encoding = res.headers["content-encoding"];
      const stream = encoding === "gzip" ? res.pipe(zlib.createGunzip()) : encoding === "br" ? res.pipe(zlib.createBrotliDecompress()) : res;
      const chunks: Buffer[] = [];
      let size = 0;
      stream.on("data", (c: Buffer) => {
        size += c.length;
        if (size > MAX_BYTES) { res.destroy(); done(Buffer.concat(chunks).toString("utf8")); } else chunks.push(c);
      });
      stream.on("end", () => done(Buffer.concat(chunks).toString("utf8")));
      stream.on("error", reject);
      res.on("error", reject);
    });
    req.on("error", reject);
  });
}

async function page(start: URL): Promise<{ url: URL; html: string }> {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    const res = await get(url);
    if (res.location && res.status >= 300 && res.status < 400) {
      url = siteUrl(new URL(res.location, url).href);
      continue;
    }
    if (res.status !== 200 || !/html/i.test(res.type)) throw new SiteError("That page couldn't be opened.");
    return { url, html: res.body };
  }
  throw new SiteError("That page couldn't be opened.");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", copy: "©", bull: "•" };
const decode = (s: string) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, code: string) => {
  if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? all;
  const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
});

/** The words on a page, without menus' code, styling or repeats. */
export function pageText(html: string): string {
  const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? "";
  const about = /<meta[^>]+name=["']description["'][^>]*content=(["'])([\s\S]*?)\1/i.exec(html)?.[2] ?? "";
  // Many small sites list their hours, area and services here for Google.
  const listing = [...html.matchAll(/<script[^>]+ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1].replace(/\s+/g, " ").slice(0, 3000)).join("\n");
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|svg|noscript|template|iframe)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<\/?(?:p|div|li|h[1-6]|br|tr|section|article|ul|ol|header|footer|nav|td)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const seen = new Set<string>();
  const lines = decode(`${title}\n${about}\n${body}`).split("\n").map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 1 && !seen.has(l) && !!seen.add(l));
  return [...lines, listing].filter(Boolean).join("\n");
}

const USEFUL: [RegExp, number][] = [
  [/service|what-we-do|offer|product|menu|treatment|class|program/i, 5],
  [/about|story|team|who-we-are/i, 4], [/faq|question/i, 4], [/pric|rate|package|special/i, 3],
  [/area|location|serv(?:e|ing)/i, 3], [/review|testimonial|work|project|gallery/i, 2], [/contact/i, 1],
];

/** The site's own pages most likely to describe the business, best first. */
export function usefulLinks(html: string, base: URL, count = PAGES - 1): URL[] {
  const site = (h: string) => h.replace(/^www\./, "");
  const found = new Map<string, number>();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)[^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
    let url: URL;
    try { url = siteUrl(new URL(decode(m[1]), base).href); } catch { continue; }
    url.hash = ""; url.search = "";
    if (site(url.hostname) !== site(base.hostname) || url.pathname === base.pathname || url.pathname === "/") continue;
    if (/\.(?:pdf|jpe?g|png|webp|zip|docx?)$|\/(?:cart|login|account|privacy|terms|tag|category)\b/i.test(url.pathname)) continue;
    const score = USEFUL.reduce((n, [re, points]) => n + (re.test(`${url.pathname} ${m[2].replace(/<[^>]+>/g, "")}`) ? points : 0), 0);
    if (score) found.set(url.href, Math.max(score, found.get(url.href) ?? 0));
  }
  return [...found].sort((a, b) => b[1] - a[1]).slice(0, count).map(([href]) => new URL(href));
}

export async function readSite(address: string): Promise<string> {
  let home;
  const start = siteUrl(address);
  try {
    home = await page(start);
  } catch (err) {
    if (err instanceof SiteError) throw err;
    throw new SiteError("That website couldn't be reached. Check the address, or tell me about the business instead.");
  }
  const others = await Promise.allSettled(usefulLinks(home.html, home.url).map(page));
  const texts = [home, ...others.flatMap((o) => (o.status === "fulfilled" ? [o.value] : []))]
    .map((p) => `PAGE ${p.url.pathname}\n${pageText(p.html).slice(0, 7000)}`);
  const all = texts.join("\n\n").slice(0, 30000);
  if (all.length < 300) throw new SiteError("There weren't enough words on that website to learn from. Tell me about the business instead.");
  return all;
}
