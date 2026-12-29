// Catches claims a business never made. AI writers like to add a discount, a
// guarantee or "20 years of experience"; each must appear in what the owner told us.

const NUMBERS: RegExp[] = [
  /\$\s?\d[\d,]*(?:\.\d+)?/g,
  /\d+(?:\.\d+)?\s?(?:%|percent\b)/gi,
  /\d+\+?\s*(?:years?|decades?)\b/gi,
  /\d[\d,]*\+?\s*(?:(?:happy|satisfied|local)\s+)?(?:customers|clients|homes|families|homeowners|jobs|projects|reviews|stars?)\b/gi,
  /\b(?:half|\d+)[\s-]+(?:price|off)\b/gi,
];

const WORDS: RegExp[] = [
  /\bfree\s+(?:\w+\s+)?(?:estimates?|quotes?|consultations?|inspections?|delivery|shipping|trials?|samples?|assessments?|visits?)\b/gi,
  /\bguarante\w+/gi, /\bwarrant(?:y|ies)\b/gi,
  /\blicensed\b/gi, /\binsured\b/gi, /\bbonded\b/gi, /\bcertified\b/gi, /\baward[\s-]?winning\b/gi, /\baccredited\b/gi,
  /\bfamily[\s-]owned\b/gi, /\bveteran[\s-]owned\b/gi, /\bwoman[\s-]owned\b/gi,
  /(?:#1\b|\bnumber one\b|\btop[\s-]rated\b|\bbest in (?:town|the area|the city|the county)\b)/gi,
  /\b(?:24\/7|same[\s-]day|next[\s-]day)\b/gi,
  /\b(?:limited time|(?:few|limited)\s+(?:spots|openings|slots)|spots? (?:left|filling|remaining)|booking (?:up )?fast|filling up|last chance|ends? (?:soon|today|tonight|tomorrow))\b/gi,
  /\b(?:discount|on sale|special offer|coupon|\d+ for \d+|buy one)\b/gi,
];

const norm = (s: string) => s.toLowerCase().replace(/percent/g, "%").replace(/[\s,-]+/g, " ").replace(/ %/g, "%").replace(/\$ /g, "$").trim();
const digits = (s: string) => s.match(/\d+(?:\.\d+)?/)?.[0];
const stem = (s: string) => norm(s).replace(/(guarant)\w+/, "$1").replace(/(warrant)\w+/, "$1").replace(/s$/, "");

/** The phrases in the post that nothing in the proof backs up. */
export function unsupportedClaims(post: string, proof: string): string[] {
  const source = norm(proof);
  const found = new Map<string, string>();
  for (const pattern of NUMBERS) {
    const known = [...proof.matchAll(pattern)].map((m) => digits(m[0]) ?? norm(m[0]));
    for (const m of post.matchAll(pattern)) {
      const value = digits(m[0]) ?? norm(m[0]);
      if (!known.includes(value)) found.set(norm(m[0]), m[0].trim());
    }
  }
  for (const pattern of WORDS) {
    for (const m of post.matchAll(pattern)) if (!source.includes(stem(m[0]))) found.set(norm(m[0]), m[0].trim());
  }
  // "20% off" is reported once, not as "20%" and "20% off".
  const all = [...found.values()];
  return all.filter((a) => !all.some((b) => b !== a && norm(b).includes(norm(a))));
}
