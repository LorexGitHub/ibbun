import { describe, expect, it } from "vitest";
import type { StudyItemId } from "@ibbun/shared";
import type { GrabCard } from "../contract.ts";
import { dealt, MAT_SIZE, type Asked } from "./mat.ts";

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
    ["shares only words every meaning has", { target: card("まで", "Expresses the end, used with a noun") }, card("ながら", "Expresses an action used with a verb")],
  ])("lays a card that %s", (_, over, other) => expect(patterns(deal(over, [other]))).toContain(other.pattern));

  it("lays one card when two Grammar Points print the same", () => {
    const twin = { ...card("ところ"), studyItemId: "id-other" as StudyItemId };
    expect(patterns(deal({}, [card("ところ"), twin])).filter((p) => p === "ところ")).toHaveLength(1);
  });
});
