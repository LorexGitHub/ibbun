import { describe, expect, it } from "vitest";
import { SNAPSHOT, readKanjiLevels, tanosSource } from "./index.ts";

const lists = { N5: "日一", N4: "会", N3: "政", N2: "堤", N1: "𠮟" };

describe("readKanjiLevels", () => {
  it("gives each listed Kanji its level, easiest list first, also outside the BMP", () => {
    expect(readKanjiLevels(lists)).toEqual([
      { key: "日", level: "N5" },
      { key: "一", level: "N5" },
      { key: "会", level: "N4" },
      { key: "政", level: "N3" },
      { key: "堤", level: "N2" },
      { key: "𠮟", level: "N1" },
    ]);
  });

  it("refuses a Kanji on two lists", () => {
    expect(() => readKanjiLevels({ ...lists, N1: "日" })).toThrow("must not repeat a Kanji");
  });

  it("refuses an empty list, a missing list and anything that is not a Kanji", () => {
    expect(() => readKanjiLevels({ ...lists, N4: "" })).toThrow("must hold only Kanji");
    expect(() => readKanjiLevels({ ...lists, N4: "会 う" })).toThrow("must hold only Kanji");
    expect(() => readKanjiLevels({ ...lists, N4: undefined })).toThrow("kanji-levels.json");
  });
});

describe("tanosSource", () => {
  it("holds the whole list of the one archive snapshot", async () => {
    const source = tanosSource();
    expect(source.dataset).toBe("tanos");
    expect(await source.latest()).toBe(SNAPSHOT);
    const records = await source.parse(await source.download(SNAPSHOT));
    const count = (level: string) => records.filter((r) => r.level === level).length;
    expect(["N5", "N4", "N3", "N2", "N1"].map(count)).toEqual([79, 166, 367, 367, 1232]);
    expect(records).toContainEqual({ key: "食", level: "N5" });
    expect(records).toContainEqual({ key: "会", level: "N4" });
  });

  it("keeps the list it holds as the raw file", async () => {
    const [file, ...others] = await tanosSource().download(SNAPSHOT);
    expect(others).toEqual([]);
    expect(readKanjiLevels(JSON.parse(new TextDecoder().decode(file!.bytes)))).toHaveLength(2211);
  });

  it("reads the same list when the kept raw files are the archive's old pages", async () => {
    const records = await tanosSource().parse([{ name: "n5.html", bytes: new TextEncoder().encode("<html></html>") }]);
    expect(records).toHaveLength(2211);
  });
});
