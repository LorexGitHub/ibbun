import { parsed } from "./parsed.ts";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { StudyItemId } from "@ibbun/shared";
import type { ItemPage, Summary } from "../contract.ts";
import { ItemView, cramHref, learnNowHref } from "../web/ItemView.tsx";

const id = (n: number) => parsed(StudyItemId, `00000058-0000-7000-8000-${n.toString().padStart(12, "0")}`);

const summary = (over: Partial<Summary> = {}): Summary => ({ id: id(1), type: "grammar_point", level: "N5", label: "〜ません", reading: null, meaning: "do not", ...over });

const inRouter = (node: React.ReactNode) => renderToString(<MemoryRouter>{node}</MemoryRouter>);

const point = (over: Partial<ItemPage> = {}): ItemPage => ({
  id: id(2),
  level: "N5",
  locked: false,
  introduced: false,
  mastery: "new",
  detail: {
    title: "〜ます",
    forms: [{ text: "ます", register: "polite" }, { text: "る", register: "casual" }],
    formation: ["V-stem", "ます"],
    register: "polite",
    meaning: "polite verb ending",
    japaneseExplanation: "ていねいな言い方。",
    notes: "Use with strangers.",
  },
  examples: [{ id: "e1", text: "食べます。", translation: "I eat.", credits: [{ text: "CK", href: "https://tatoeba.org/sentences/show/1" }] }],
  related: [{ summary: summary(), note: "the negative" }],
  credits: [],
  ...over,
});

const page = (over: Partial<ItemPage> = {}) => inRouter(<ItemView page={point(over)} />);
const zone = (html: string, name: "sky" | "seabed") => html.match(new RegExp(`<div data-tide="${name}">(.*?)</div></div>(?:<div class="tide-seabed"|$|<div class="tide-surface)`, "s"))?.[1] ?? "";

describe("the item page's place on the sea", () => {
  it("holds still water at one fixed tide", () => {
    expect(page()).toContain("--tide-low:0.2");
    expect(page()).toContain("--tide-high:0.2");
  });

  it("reads in the sky and acts in the seabed", () => {
    const html = page();
    expect(zone(html, "sky")).toContain(">〜ます</h1>");
    expect(zone(html, "sky")).not.toContain("Learn now");
    expect(zone(html, "seabed")).toContain(">Learn now</a>");
  });
});

describe("ItemView", () => {
  it("links back to the Library", () => {
    expect(page()).toContain('<a href="/browse" data-discover="true">Library</a>');
  });

  it("heads the page with the pattern and tags it with its level and Mastery as plain pills", () => {
    const html = page({ mastery: "young" });
    expect(html).toContain('<h1 id="item-title" lang="ja">〜ます</h1>');
    expect(html).toContain('<span class="pill">N5</span>');
    expect(html).toContain('<span class="pill">Young</span>');
  });

  it("says Unlevelled for a point with no level, with no estimate marker", () => {
    expect(page({ level: null })).toContain('<span class="pill">Unlevelled</span>');
  });

  it("shows the meaning, forms with their register, formation and register", () => {
    const html = page();
    expect(html).toContain("polite verb ending");
    expect(html).toContain("ます (polite)、る (casual)");
    expect(html).toContain("V-stem; ます");
    expect(html).toContain("<dd>polite</dd>");
  });

  it("sets the Japanese Explanation and notes in paragraphs, and leaves none when it has neither", () => {
    const full = page();
    expect(full).toContain('<p lang="ja">ていねいな言い方。</p>');
    expect(full).toContain("<p>Use with strangers.</p>");
    const none = page({ detail: { ...point().detail, japaneseExplanation: null, notes: null } });
    expect(none).not.toContain('<p lang="ja">');
    expect(none).not.toContain("<p></p>");
    expect(none).not.toContain("Use with strangers.");
  });

  it("links the related Grammar Points with how they compare", () => {
    const html = page();
    expect(html).toContain("<h2>Related grammar</h2>");
    expect(html).toContain(`href="/browse/items/${id(1)}"`);
    expect(html).toMatch(/<small> (<!-- -->)?the negative<\/small>/);
    expect(page({ related: [{ summary: summary(), note: null }], examples: [] })).not.toContain("<small");
  });

  it("leaves out the related part when there is none", () => {
    expect(page({ related: [] })).not.toContain("Related grammar");
  });

  it("shows the Examples with their translation and credit, and no Examples part when there are none", () => {
    const html = page();
    expect(html).toContain("<h2>Examples</h2>");
    expect(html).toContain("食べます。");
    expect(html).toMatch(/<small> (<!-- -->)?I eat\.<\/small>/);
    expect(html).toContain('href="https://tatoeba.org/sentences/show/1"');
    const none = page({ examples: [], related: [] });
    expect(none).not.toContain("Examples");
    expect(page({ related: [], examples: [{ id: "e2", text: "食べる。", translation: null, credits: [] }] })).not.toContain("<small");
  });

  it("shows the page's own credit", () => {
    expect(page({ credits: [{ text: "Wiktionary", href: "https://ja.wiktionary.org" }] })).toContain('href="https://ja.wiktionary.org"');
  });

  it("sets the details, related Grammar Points and Examples apart as parts", () => {
    const html = page();
    expect(html.match(/<section class="item-part">/g)).toHaveLength(3);
    expect(html).toContain('<article aria-labelledby="item-title" class="item">');
  });

  it("shows no position number", () => {
    expect(page({ locked: true })).not.toMatch(/position|#\d|\bnumber\b|rank/i);
  });
});

describe("Locked, Learn now and Cram this", () => {
  it("shows a Locked badge as the ink pill, and only for a locked point", () => {
    expect(page({ locked: true })).toContain('<span class="pill pill--ink">Locked</span>');
    expect(page({ locked: false })).not.toContain("Locked");
  });

  it("offers Learn now, linking to Learn, until the point is introduced, locked or not", () => {
    expect(learnNowHref(id(2))).toBe(`/learn?now=${id(2)}`);
    for (const locked of [true, false]) {
      const html = page({ locked, introduced: false });
      expect(html).toContain(`href="${learnNowHref(id(2))}"`);
      expect(html).toContain(">Learn now</a>");
    }
  });

  it("offers no Learn now once the point is introduced", () => {
    expect(page({ introduced: true })).not.toContain("Learn now");
  });

  it("offers Cram this for any point, introduced or not", () => {
    expect(cramHref(id(2))).toBe(`/cram?items=${id(2)}`);
    for (const introduced of [true, false]) {
      const html = page({ introduced });
      expect(html).toContain(`href="${cramHref(id(2))}"`);
      expect(html).toContain(">Cram this</a>");
    }
  });

  it("makes Learn now the one primary action while it is offered, and Cram this the primary one after", () => {
    const before = page({ introduced: false });
    expect(before).toMatch(/btn--primary[^>]*href="\/learn\?now=/);
    expect(before).not.toMatch(/btn--primary[^>]*href="\/cram/);
    expect(page({ introduced: true })).toMatch(/btn--primary[^>]*href="\/cram\?items=/);
  });
});
