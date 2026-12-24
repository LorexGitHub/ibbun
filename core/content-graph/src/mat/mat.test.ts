import { describe, expect, it } from "vitest";
import type { StudyItemId } from "@ibbun/shared";
import { createFakeContentGraph, n5Fixture } from "../testing.ts";
import { askedOf, createDealer, dealt, MAT_SIZE, type Asked, type Asking, type GrabCard } from "./index.ts";

const card = (pattern: string, meaning = pattern): GrabCard => ({ studyItemId: `id-${pattern}` as StudyItemId, pattern, meaning });
const asked = (over: Partial<Asked> = {}): Asked => ({ target: card("より", "more than"), answers: ["より"], linked: [], ...over });
const deal = (over: Partial<Asked>, others: GrabCard[], met: GrabCard[] = [], seed = "seed") =>
  dealt(asked(over), others, new Set(met.map((c) => c.studyItemId)), seed);
const patterns = (cards: GrabCard[]) => cards.map((c) => c.pattern);
const others = [..."かきくけこさしすせそ"].map((kana) => card(`${kana}${kana}`));

describe("dealt", () => {
  it("lays the target among other cards, eight at most, each once", () => {
    const cards = deal({}, others);
    expect(cards).toHaveLength(MAT_SIZE);
    expect(patterns(cards)).toContain("より");
    expect(new Set(patterns(cards)).size).toBe(MAT_SIZE);
  });

  it("lays only the target when there is nothing else to lay", () => expect(patterns(deal({}, []))).toEqual(["より"]));

  it("never lays the target twice", () => expect(patterns(deal({}, [card("より", "more than")]))).toEqual(["より"]));

  it("lays the same mat again for the same seed, and another for another", () => {
    expect(deal({}, others, [], "a")).toEqual(deal({}, [...others].reverse(), [], "a"));
    expect(patterns(deal({}, others, [], "a"))).not.toEqual(patterns(deal({}, others, [], "b")));
  });

  it("keeps to the order it has always dealt for a seed", () => expect(patterns(deal({}, others, [], "a"))).toEqual([..."きよしくすけかせ"].map((kana) => (kana === "よ" ? "より" : `${kana}${kana}`))));

  it("moves the target around, so its place gives nothing away", () => {
    const places = new Set(Array.from({ length: 40 }, (_, i) => patterns(deal({}, others, [], `seed ${i}`)).indexOf("より")));
    expect(places.size).toBeGreaterThan(5);
  });

  it("prefers Grammar Points the Learner has met", () => {
    const met = others.slice(3, 10);
    expect(patterns(deal({}, others, met)).sort()).toEqual([...patterns(met), "より"].sort());
  });

  it("tops up with others when few have been met", () => {
    const met = others.slice(0, 2);
    const cards = patterns(deal({}, others, met));
    expect(cards).toHaveLength(MAT_SIZE);
    expect(cards).toEqual(expect.arrayContaining(patterns(met)));
  });

  it.each<[string, Partial<Asked>, GrabCard]>([
    ["is the answer", { answers: ["高いから"], target: card("からです") }, card("高いから")],
    ["is part of the answer", { answers: ["高いですから"], target: card("んです") }, card("から")],
    ["has all its parts in the answer, in order", { answers: ["行けば行くほど"], target: card("につれて") }, card("ば〜ほど")],
    ["is part of the target", { target: card("からです") }, card("から")],
    ["contains the target", { target: card("から") }, card("からです")],
    ["is linked to the target", { linked: ["id-ので" as StudyItemId] }, card("ので")],
    ["means the same", { target: card("ので", "because; since") }, card("から", "Express the reason; 'because'")],
  ])("leaves out a card that %s", (_, over, other) => expect(patterns(deal(over, [other]))).not.toContain(other.pattern));

  it.each<[string, Partial<Asked>, GrabCard]>([
    ["has its parts in the answer in another order", { answers: ["ほど行けば"], target: card("につれて") }, card("ば〜ほど")],
    ["is only half in the answer", { answers: ["たりする"], target: card("につれて") }, card("たり〜たりする")],
    ["shares only words every meaning has", { target: card("まで", "Expresses the end, used with a noun") }, card("ながら", "Expresses an action used with a verb")],
  ])("lays a card that %s", (_, over, other) => expect(patterns(deal(over, [other]))).toContain(other.pattern));

  it("lays one card when two Grammar Points print the same", () => {
    const twin = { ...card("ところ"), studyItemId: "id-other" as StudyItemId };
    expect(patterns(deal({}, [card("ところ"), twin])).filter((p) => p === "ところ")).toHaveLength(1);
  });
});

describe("askedOf", () => {
  it("reads the target, every way to write the answer and the linked points off the page", () => {
    const asking = {
      page: { item: { id: "id-g", title: "〜より (than)", meaning: "more than" }, links: [{ grammarPoint: { id: "id-hodo" } }] },
      example: {
        sentence: { text: "犬より猫" },
        target: { start: 1, end: 3 },
        accepted: [{ written: "より", reading: null }, { written: "寄り", reading: "よりも" }],
        alternates: [{ written: "と比べて" }],
      },
    } as unknown as Asking;
    expect(askedOf(asking)).toEqual({
      target: { studyItemId: "id-g", pattern: "より", meaning: "more than" },
      answers: ["より", "より", "寄り", "よりも", "と比べて"],
      linked: ["id-hodo"],
    });
  });
});

describe("createDealer", () => {
  const setup = async () => {
    const graph = createFakeContentGraph(n5Fixture().graph);
    const points = await graph.levelList("N5", "grammar_point");
    const pages = (await Promise.all(points.map((p) => graph.studyItem(p.id)))).filter((page) => page !== null && page.examples.length > 0);
    return { graph, asking: pages.map((page) => ({ page: page!, example: page!.examples[0]! })) };
  };

  it("deals each question its own mat from the points of its level", async () => {
    const { graph, asking } = await setup();
    const mats = await createDealer(graph)(asking.slice(0, 2), new Set(), "2026-12-24");
    expect(mats).toHaveLength(2);
    mats.forEach((mat, i) => expect(mat.map((c) => c.studyItemId)).toContain(asking[i]!.page.item.id));
    expect(mats[0]!.length).toBeGreaterThan(1);
  });

  it("deals the same mat all day and another the next", async () => {
    const { graph, asking } = await setup();
    const deal = (day: string) => createDealer(graph)(asking, new Set(), day);
    expect(await deal("2026-12-24")).toEqual(await deal("2026-12-24"));
    expect(await deal("2026-12-24")).not.toEqual(await deal("2026-12-25"));
  });

  it("deals a point without a level among the easiest", async () => {
    const { graph, asking } = await setup();
    const [first] = asking;
    const unlevelled = { ...first!, page: { ...first!.page, item: { ...first!.page.item, level: null } } };
    expect(await createDealer(graph)([unlevelled], new Set(), "d")).toEqual(await createDealer(graph)([first!], new Set(), "d"));
  });

  it("prints a point's pattern, and no meaning when it has none", async () => {
    const { asking } = await setup();
    const levelList = async () => [{ id: "id-zu" as StudyItemId, type: "grammar_point" as const, level: "N5" as const, label: "〜ずじまい", meaning: null }];
    const [mat] = await createDealer({ levelList } as unknown as Parameters<typeof createDealer>[0])(asking.slice(0, 1), new Set(), "d");
    expect(mat).toContainEqual({ studyItemId: "id-zu", pattern: "ずじまい", meaning: "" });
  });

  it("asks for nothing when there is nothing to deal", async () => expect(await createDealer((await setup()).graph)([], new Set(), "d")).toEqual([]));
});
