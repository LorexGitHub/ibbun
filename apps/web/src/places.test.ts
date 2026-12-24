import type { NavEntry } from "@ibbun/slice";
import { describe, expect, it } from "vitest";
import { dockEntries, doorPath, entryAt, groups, levelAt, levelPath, LEVELS, sessionAt, takesLevel, visibleTo, welcomeEntries, type Who } from "./places.ts";

const entry = (label: string, place: NavEntry["place"], extra: Partial<NavEntry> = {}): NavEntry => ({
  label,
  path: `/${label.toLowerCase()}`,
  place,
  blurb: label,
  ...extra,
});

const nav = [
  entry("Approval", "supervisor"),
  entry("Cram", "study", { rank: 4, session: true, glyph: "詰" }),
  entry("Library", "library", { glyph: "辞" }),
  entry("Listening", "practice", { glyph: "聞" }),
  entry("Reviews", "study", { rank: 1, session: true, glyph: "復" }),
  entry("Settings", "account", { glyph: "設" }),
  { ...entry("Today", "home", { glyph: "今" }), path: "/" },
];

const learner: Who = { state: "in", learner: { learnerId: "l", email: "l@x.test", role: "learner" } };
const supervisor: Who = { state: "in", learner: { learnerId: "s", email: "s@x.test", role: "supervisor" } };
const labels = (entries: NavEntry[]) => entries.map((e) => e.label);

describe("the app's map", () => {
  it("shows Supervisor screens only to a Supervisor", () => {
    expect(labels(visibleTo(nav, learner))).not.toContain("Approval");
    expect(labels(visibleTo(nav, { state: "out" }))).not.toContain("Approval");
    expect(labels(visibleTo(nav, supervisor))).toContain("Approval");
  });

  it("orders by place, then by rank, so Reviews leads Study", () => {
    expect(labels(visibleTo(nav, supervisor))).toEqual(["Today", "Reviews", "Cram", "Listening", "Library", "Settings", "Approval"]);
  });

  it("puts a place ranked 0 ahead of one ranked 1", () => {
    const first = entry("Placement", "study", { rank: 0 });
    expect(labels(visibleTo([...nav, first], supervisor)).slice(1, 3)).toEqual(["Placement", "Reviews"]);
  });

  it("puts the places the kit's dock holds in the dock, Settings last, and leaves Listening and the Supervisor screens out", () => {
    expect(labels(dockEntries(visibleTo(nav, supervisor)))).toEqual(["Today", "Reviews", "Cram", "Library", "Settings"]);
  });

  it("shows a visitor study, practice and the Library, but not Today or the account", () => {
    expect(labels(welcomeEntries(visibleTo(nav, { state: "out" })))).toEqual(["Reviews", "Cram", "Listening", "Library"]);
  });

  it("groups entries under their place's heading and leaves out empty places", () => {
    expect(groups(visibleTo(nav, learner)).map((g) => g.heading)).toEqual(["Today", "Study", "Practice", "Library", "Account"]);
  });

  it("knows a session by its path and the paths below it", () => {
    expect(sessionAt(nav, "/reviews")?.label).toBe("Reviews");
    expect(sessionAt(nav, "/reviews/42")?.label).toBe("Reviews");
    expect(sessionAt(nav, "/reviewsish")).toBeUndefined();
    expect(sessionAt(nav, "/listening")).toBeUndefined();
  });

  it("knows a session by the screens an entry names, and leaves its other screens out", () => {
    const reading = entry("Reading", "practice", { session: ["/reading/texts/:id", "/reading/practice/:id"] });
    expect(sessionAt([...nav, reading], "/reading/texts/42")?.label).toBe("Reading");
    expect(sessionAt([...nav, reading], "/reading/practice/42")?.label).toBe("Reading");
    expect(sessionAt([...nav, reading], "/reading")).toBeUndefined();
    expect(sessionAt([...nav, reading], "/reading/practice")).toBeUndefined();
  });

  it("finds the entry a screen belongs to, a session or not", () => {
    expect(entryAt(nav, "/listening/7")?.label).toBe("Listening");
    expect(entryAt(nav, "/")?.label).toBe("Today");
    expect(entryAt(nav, "/nowhere")).toBeUndefined();
  });

  it("gives each of the five levels its own address, easiest first", () => {
    expect(LEVELS.map(levelPath)).toEqual(["/level/n5", "/level/n4", "/level/n3", "/level/n2", "/level/n1"]);
    expect(levelAt("/level/n3")?.name).toBe("N3");
    expect(levelAt("/level/n3/kanji")?.name).toBe("N3");
    expect(levelAt("/level/n30")).toBeUndefined();
    expect(levelAt("/reviews")).toBeUndefined();
  });

  it("takes a level on a study or practice door and the paths below it, and nowhere else", () => {
    expect(takesLevel(nav, "/reviews")).toBe(true);
    expect(takesLevel(nav, "/listening/7")).toBe(true);
    expect(takesLevel(nav, "/library")).toBe(false);
    expect(takesLevel(nav, "/")).toBe(false);
    expect(takesLevel([{ ...entry("Odd", "study"), path: "/" }], "/")).toBe(false);
    expect(takesLevel(nav, "/nowhere")).toBe(false);
  });

  it("opens a study or practice door for one level, and leaves every other door as it is", () => {
    const n3 = LEVELS[2];
    expect(doorPath(entry("Reviews", "study"), n3)).toBe("/reviews?level=n3");
    expect(doorPath(entry("Listening", "practice"), n3)).toBe("/listening?level=n3");
    expect(doorPath(entry("Reviews", "study"))).toBe("/reviews");
    expect(doorPath(entry("Library", "library"), n3)).toBe("/library");
    expect(doorPath(entry("Settings", "account"), n3)).toBe("/settings");
    expect(doorPath(entry("Approval", "supervisor"), n3)).toBe("/approval");
    expect(doorPath({ ...entry("Today", "home"), path: "/" }, n3)).toBe("/");
  });
});

describe("showcase mode", () => {
  it("leaves out the Supervisor slices and Credits", async () => {
    const { discoverSlices } = await import("./slices.ts");
    const modules = Object.fromEntries(["learn", "credits", "import", "content-approval", "content-generation"].map((name) => [name, { default: { name } }]));
    expect(discoverSlices(modules, true).map((s) => s.name)).toEqual(["learn"]);
    expect(discoverSlices(modules)).toHaveLength(5);
  });
});
