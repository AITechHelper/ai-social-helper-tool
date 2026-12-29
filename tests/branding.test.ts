import { describe, expect, it } from "vitest";
import {
  HEADLINE_MAX, accentOn, cleanHeadline, colorName, contrast, coverCrop, fitHeadline, inkOn, layoutForStyle, parseHex, prettySite,
} from "../app/lib/brandLook";
import { buildEditBrief, buildImageBrief, photoMood } from "../app/lib/imageBrief";
import { cleanHashtags, trimCaption } from "../app/lib/captionText";
import { imageStyles } from "../app/lib/imageStyleOptions";

describe("colors", () => {
  it("text on any brand color stays readable", () => {
    for (const c of ["#1F3D2B", "#C9A24B", "#ffff00", "#000", "#ffffff", "#777777", "#e11d48"]) {
      expect(contrast(c, inkOn(c))).toBeGreaterThanOrEqual(4.4);
      for (const second of ["#C9A24B", "#1F3D2B", "#ffffff"]) expect(contrast(c, accentOn(c, second))).toBeGreaterThanOrEqual(3);
    }
  });
  it("survives bad color values", () => {
    expect(parseHex("nope", [1, 2, 3])).toEqual([1, 2, 3]);
    expect(parseHex("#abc")).toEqual([170, 187, 204]);
  });
  it("names colors in plain words", () => {
    expect(["#1F3D2B", "#C9A24B", "#0000ff", "#dc2626", "#111111"].map(colorName)).toEqual(["dark green", "orange", "blue", "red", "black"]);
  });
});

describe("headline", () => {
  it("cleans what the writer returns", () => {
    expect(cleanHeadline('"Sharper blades, greener grass." 🌱 #lawn')).toBe("Sharper blades, greener grass");
    expect(cleanHeadline("Is your mower ready?")).toBe("Is your mower ready?");
  });
  it("falls back to the caption and never ends mid-phrase", () => {
    expect(cleanHeadline(undefined, "Wait for dry leaves. Half the weight.")).toBe("Wait for dry leaves");
    const h = cleanHeadline("", "Most homeowners water their lawn far too often for the good of the grass that they own");
    expect(h.length).toBeLessThanOrEqual(HEADLINE_MAX);
    expect(h).not.toMatch(/\b(the|for|of|a)$/);
  });
  const measure = (t: string) => t.length * 60;
  const box = { w: 900, h: 300, max: 100, min: 26, lines: 3, leading: 1.12 };
  it("fits every word inside the box", () => {
    const text = "Clean edges make the whole yard look new";
    const { size, lines } = fitHeadline(text, box, measure);
    expect(lines.join(" ")).toBe(text);
    expect(lines.length).toBeLessThanOrEqual(3);
    for (const l of lines) expect((measure(l) * size) / 100).toBeLessThanOrEqual(900);
    expect(lines.length * size * 1.12).toBeLessThanOrEqual(300);
  });
  it("shrinks for one very long word, and copes with no words", () => {
    const long = fitHeadline("Landscapearchitecture", box, measure);
    expect((measure("Landscapearchitecture") * long.size) / 100).toBeLessThanOrEqual(900);
    expect(fitHeadline("", box, measure).lines).toEqual([]);
  });
});

it("crops without stretching", () => {
  for (const [w, h] of [[1080, 1350], [1080, 566], [1080, 1920]]) {
    const c = coverCrop(1024, 1280, w, h);
    expect(c.sw / c.sh).toBeCloseTo(w / h);
    expect(c.sx).toBeGreaterThanOrEqual(0);
    expect(c.sy + c.sh).toBeLessThanOrEqual(1280.01);
  }
});

it("every saved style has its own layout", () => {
  for (const s of imageStyles) if (s.value !== "lifestyle_photo") expect(layoutForStyle(s.value), s.value).not.toBe("clean");
  expect(layoutForStyle("something old")).toBe("clean");
  expect(prettySite("https://www.example.com/")).toBe("example.com");
});

describe("photo brief", () => {
  const b = { niche: "Lawn care company", tone: "Warm", scene: "A mower crosses a front yard.", layout: "branded" as const, primaryColor: "#1F3D2B", secondaryColor: "#C9A24B" };
  it("keeps one look per business and never asks the AI for words or a logo", () => {
    const one = buildImageBrief(b);
    const two = buildImageBrief({ ...b, scene: "Raking leaves at dusk." });
    expect(one.replace(b.scene, "")).toBe(two.replace("Raking leaves at dusk.", ""));
    expect(one).toContain("no words, letters, numbers, logos");
    expect(one).toContain("dark green");
    expect(buildEditBrief("make it morning")).toContain("Keep everything else");
  });
  it("leaves out black and white, the default colors", () => {
    expect(buildImageBrief({ ...b, primaryColor: "#000000", secondaryColor: "#ffffff" })).not.toContain("Brand color");
  });
  it("matches light to the brand's voice", () => {
    expect(photoMood("Luxury")).not.toBe(photoMood("Playful"));
    expect(photoMood(undefined)).toBeTruthy();
  });
});

describe("caption text", () => {
  it("ends on a full sentence", () => {
    expect(trimCaption("One good tip. Another good tip. And a third that runs over", 40)).toBe("One good tip. Another good tip.");
    expect(trimCaption("Short.", 40)).toBe("Short.");
    expect(trimCaption("a very long sentence with no stops at all in it", 20)).toBe("a very long…");
  });
  it("gives clean hashtags, and none when none were asked for", () => {
    expect(cleanHashtags("#Lawn lawn, #yard-care #grass", 2)).toBe("#Lawn #yardcare");
    expect(cleanHashtags("#a #b", 0)).toBe("");
  });
});
