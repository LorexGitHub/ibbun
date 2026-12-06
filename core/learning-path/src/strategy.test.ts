import { describe, expect, it } from "vitest";
import type { PathItem } from "@ibbun/content-graph";
import type { StudyItemId } from "@ibbun/shared";
import { ACTIVE_LEVELS } from "./level.ts";
import { grammarV2, tieBreak } from "./strategy.ts";
import { pathItem } from "./tests/items.ts";

const plan = (items: PathItem[], { seed = "seed", introduced = [] as string[] } = {}) => grammarV2({ items, seed, introduced: new Set(introduced) });
const ids = (items: PathItem[]) => items.map((i) => i.id);
const all = (items: PathItem[], seed = "seed") => plan(items, { seed }).next([...ACTIVE_LEVELS], items.length);

describe("order within a level", () => {
  it("orders Grammar Points by how many other same-level Grammar Points their Examples demonstrate", () => {
    const n4 = pathItem("grammar_point", "N4");
    const suspended = pathItem("grammar_point", "N5", { suspended: true });
    const plain = pathItem("grammar_point", "N5");
    const one = pathItem("grammar_point", "N5", { demonstrates: [plain.id, n4.id, suspended.id, "missing" as StudyItemId] });
    const two = pathItem("grammar_point", "N5", { demonstrates: [plain.id, one.id] });
    expect(plan([two, one, plain, n4, suspended]).next(["N5"], 9)).toEqual(ids([plain, one, two]));
  });

  it("breaks ties with hash(seed, id), so Learners differ and a new item never reshuffles the others", () => {
    const points = Array.from({ length: 8 }, () => pathItem("grammar_point", "N5"));
    const byHash = (seed: string) => [...points].sort((a, b) => tieBreak(seed, a.id).localeCompare(tieBreak(seed, b.id))).map((c) => c.id);
    expect(all(points, "alice")).toEqual(byHash("alice"));
    expect(all(points, "bob")).not.toEqual(all(points, "alice"));
    const added = pathItem("grammar_point", "N5");
    expect(all([...points, added], "alice").filter((id) => id !== added.id)).toEqual(all(points, "alice"));
  });

  it("puts a Grammar Point with no JLPT Level in Unlevelled", () => {
    const unlevelled = pathItem("grammar_point", null);
    expect(plan([unlevelled]).next(["unlevelled"], 5)).toEqual([unlevelled.id]);
  });
});

describe("next", () => {
  it("goes round the Active Levels easiest first, one Grammar Point each, and drops empty levels", () => {
    const n4 = [pathItem("grammar_point", "N4"), pathItem("grammar_point", "N4"), pathItem("grammar_point", "N4")];
    const n5 = pathItem("grammar_point", "N5");
    const n3 = pathItem("grammar_point", "N3");
    const p = plan([...n4, n5, n3]);
    const first = p.next(["N5", "N4", "N3"], 5);
    expect(first).toEqual([n5.id, first[1], n3.id, first[3], first[4]]);
    expect(new Set(first.slice(1))).toEqual(new Set([...ids(n4), n3.id].filter((id) => id !== n5.id)));
    expect(p.next(["N3", "N5", "N4", "N5"], 2)).toEqual(p.next(["N5", "N4", "N3"], 2));
    expect(p.next(["N5", "N4", "N3"], 0)).toEqual([]);
  });

  it("offers only Active Levels, so Unlevelled only when made active", () => {
    const unlevelled = pathItem("grammar_point", null);
    const n5 = pathItem("grammar_point", "N5");
    expect(plan([unlevelled, n5]).next(["N5"], 5)).toEqual([n5.id]);
    expect(plan([unlevelled, n5]).next(["unlevelled"], 5)).toEqual([unlevelled.id]);
  });

  it("offers nothing but Grammar Points", () => {
    const items = [pathItem("kanji", "N5", { frequency: 1 }), pathItem("word", "N5"), pathItem("listening_clip", "N5")];
    expect(plan(items).next([...ACTIVE_LEVELS], 9)).toEqual([]);
  });

  it("skips introduced and Suspended items, and Retired ones never block because they are not there", () => {
    const [a, b, c] = [1, 2, 3].map(() => pathItem("grammar_point", "N5"));
    const order = all([a!, { ...b!, suspended: true }, c!]);
    const other = order[0] === a!.id ? c! : a!;
    expect(plan([a!, { ...b!, suspended: true }, c!], { introduced: [order[0]!] }).next(["N5"], 5)).toEqual([other.id]);
  });

  it("offers a Suspended item next once it has an approved Example, because it sits earlier", () => {
    const [a, b] = [pathItem("grammar_point", "N5"), pathItem("grammar_point", "N5", { demonstrates: [] })];
    const gated = { ...a!, suspended: true };
    expect(plan([gated, b!]).next(["N5"], 5)).toEqual([b!.id]);
    expect(plan([a!, b!], { introduced: [b!.id] }).next(["N5"], 1)).toEqual([a!.id]);
  });

  it("moves a re-levelled Grammar Point to its new level", () => {
    const point = pathItem("grammar_point", "N3");
    expect(plan([point]).next(["N5"], 5)).toEqual([]);
    expect(plan([{ ...point, level: "N5" }]).next(["N5"], 5)).toEqual([point.id]);
  });

  it("pulls in no dependencies", () => {
    const base = pathItem("grammar_point", "N5");
    const dependent = pathItem("grammar_point", "N5", { dependsOn: [base.id], demonstrates: [base.id] });
    expect(plan([dependent, base]).next(["N5"], 1)).toEqual([base.id]);
    expect(plan([dependent]).next(["N5"], 1)).toEqual([dependent.id]);
  });
});

describe("forItem and isLocked", () => {
  const first = pathItem("grammar_point", "N5");
  const second = pathItem("grammar_point", "N5", { demonstrates: [first.id] });
  const items = [first, second];

  it("returns the Grammar Point alone for Learn now, and nothing for an item not on the path", () => {
    expect(plan(items).forItem(second.id)).toEqual([second.id]);
    expect(plan(items, { introduced: [first.id] }).forItem(second.id)).toEqual([second.id]);
    expect(plan(items).forItem("missing")).toEqual([]);
    const word = pathItem("word", "N5");
    expect(plan([word]).forItem(word.id)).toEqual([]);
  });

  it("unlocks only the next Grammar Point of each level and every introduced one", () => {
    const n4 = pathItem("grammar_point", "N4");
    expect(plan([...items, n4]).isLocked(first.id)).toBe(false);
    expect(plan([...items, n4]).isLocked(n4.id)).toBe(false);
    expect(plan(items).isLocked(second.id)).toBe(true);
    expect(plan(items, { introduced: [first.id] }).isLocked(first.id)).toBe(false);
    expect(plan(items, { introduced: [first.id] }).isLocked(second.id)).toBe(false);
    expect(plan([{ ...first, suspended: true }]).isLocked(first.id)).toBe(true);
    expect(plan(items).isLocked("missing")).toBe(true);
  });

  it("locks an item that is not a Grammar Point unless it was introduced", () => {
    const kanji = pathItem("kanji", "N5", { frequency: 1 });
    expect(plan([kanji]).isLocked(kanji.id)).toBe(true);
    expect(plan([kanji], { introduced: [kanji.id] }).isLocked(kanji.id)).toBe(false);
  });
});
