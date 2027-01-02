import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { checkSlices, defineSlice, loadServerParts, loadTrialParts, parseWebPart, type ServerContext, type Slice, type TrialContext } from "./slice.ts";

const ctx = {} as ServerContext;
const nav = { label: "Learn", path: "/learn", place: "study", blurb: "Study a lesson." } as const;
const component = () => null;

describe("slices", () => {
  it("sorts slices by name", () => {
    const sorted = checkSlices([defineSlice({ name: "reviews" }), defineSlice({ name: "learn" })]);
    expect(sorted.map((s) => s.name)).toEqual(["learn", "reviews"]);
  });

  it("rejects two slices with one name", () => {
    expect(() => checkSlices([{ name: "learn" }, { name: "learn" }])).toThrow(/two slices are called "learn"/);
  });

  it("rejects a name that cannot be a URL segment", () => {
    expect(() => defineSlice({ name: "Learn Now" })).toThrow(/lower-case/);
  });

  it("rejects a name over 64 characters", () => {
    expect(() => defineSlice({ name: "a".repeat(65) })).toThrow(/invalid slice registration/);
  });

  it("rejects an unknown key on a slice", () => {
    expect(() => defineSlice({ name: "learn", extra: 1 } as Slice)).toThrow(/Unrecognized key/);
  });

  it("rejects a malformed registration when slices are checked", () => {
    expect(() => checkSlices([{ name: "learn", server: "nope" } as unknown as Slice])).toThrow(/must be a function/);
  });

  it("accepts a complete nav entry", () => {
    expect(defineSlice({ name: "learn", nav: { ...nav, rank: 1, glyph: "学", session: true } }).nav?.rank).toBe(1);
  });

  it("lets a slice name which of its screens are a session", () => {
    const session = ["/learn/texts/:id"];
    expect(defineSlice({ name: "learn", nav: { ...nav, session } }).nav?.session).toEqual(session);
  });

  it.each([
    ["no session screen in its list", { ...nav, session: [] }],
    ["a relative session screen", { ...nav, session: ["texts/:id"] }],
    ["an unknown place", { ...nav, place: "moon" }],
    ["an unknown key", { ...nav, icon: "x" }],
    ["a whitespace-only label", { ...nav, label: "   " }],
    ["a padded label", { ...nav, label: " Learn" }],
    ["an empty blurb", { ...nav, blurb: "" }],
    ["an empty label", { ...nav, label: "" }],
    ["a relative path", { ...nav, path: "learn" }],
    ["a fractional rank", { ...nav, rank: 1.5 }],
    ["an oversized label", { ...nav, label: "x".repeat(41) }],
  ])("rejects a nav entry with %s", (_, entry) => {
    expect(() => defineSlice({ name: "learn", nav: entry } as unknown as Slice)).toThrow(/invalid slice registration/);
  });

  it("loads the server part, and treats a slice without one as empty", async () => {
    const parts = await loadServerParts([
      { name: "a", server: async () => ({ jobs: [] }) },
      { name: "b" },
    ], ctx);
    expect(parts.map((p) => p.part)).toEqual([{ jobs: [] }, {}]);
  });

  it("allows the other exports of a server module", async () => {
    const parts = await loadServerParts([{ name: "a", server: async () => ({ jobs: [], liveGraph: () => 1 }) as never }], ctx);
    expect(parts[0]!.part.jobs).toEqual([]);
  });

  it("rejects a bad job or a bad api", async () => {
    await expect(loadServerParts([{ name: "a", server: async () => ({ jobs: [{}] }) as never }], ctx)).rejects.toThrow(/job handler/);
    await expect(loadServerParts([{ name: "a", server: async () => ({ api: {} }) as never }], ctx)).rejects.toThrow(/Hono/);
  });

  it("rejects a server part that is not an object", async () => {
    await expect(loadServerParts([{ name: "a", server: async () => null as never }], ctx)).rejects.toThrow(/server part/);
  });
});

describe("web parts", () => {
  const slice = { name: "learn" };

  it("accepts routes and widgets", () => {
    const part = { routes: [{ path: "/learn/:id", component }], widgets: [{ slot: "dashboard", component }] };
    expect(parseWebPart(slice, part)).toEqual(part);
  });

  it("lets a route and a widget name the reads they open with", () => {
    const reads = () => ["/api/learn/state"];
    const part = { routes: [{ path: "/learn", component, reads }], widgets: [{ slot: "home", component, reads }] };
    expect(parseWebPart(slice, part)).toEqual(part);
  });

  it("allows the other exports of a web module", () => {
    const part = { routes: [{ path: "/x", component }], QueueScreen: component };
    expect(parseWebPart(slice, part).routes).toHaveLength(1);
  });

  it("refuses a route with a key it does not know", () => {
    expect(() => parseWebPart(slice, { routes: [{ path: "/x", component, look: "karuta" }] })).toThrow(/slice "learn" web part/);
  });

  it("accepts a wrapped component such as a memo", () => {
    const memo = { $$typeof: Symbol.for("react.memo") };
    expect(parseWebPart(slice, { routes: [{ path: "/x", component: memo }] }).routes).toHaveLength(1);
  });

  it.each([
    ["a route without a component", { routes: [{ path: "/x", component: 1 }] }],
    ["a route whose component is null", { routes: [{ path: "/x", component: null }] }],
    ["a route whose component is a plain object", { routes: [{ path: "/x", component: {} }] }],
    ["a relative route path", { routes: [{ path: "x", component }] }],
    ["a route with an unknown key", { routes: [{ path: "/x", component, exact: true }] }],
    ["a route whose reads are a list", { routes: [{ path: "/x", component, reads: ["/api/x"] }] }],
    ["a blank widget slot", { widgets: [{ slot: " ", component }] }],
    ["too many routes", { routes: Array.from({ length: 101 }, () => ({ path: "/x", component })) }],
  ])("rejects %s", (_, part) => {
    expect(() => parseWebPart(slice, part)).toThrow(/slice "learn" web part/);
  });
});

describe("trial parts", () => {
  const trialCtx = {} as TrialContext;

  it("loads them with the trial's context and leaves out slices without one", async () => {
    const api = new Hono();
    const seen: TrialContext[] = [];
    const slice: Slice = { name: "a", trial: async (ctx) => (seen.push(ctx), { api }) };
    expect(await loadTrialParts([slice, { name: "b" }], trialCtx)).toEqual([{ slice, part: { api } }]);
    expect(seen).toEqual([trialCtx]);
  });

  it.each([
    ["no api", {}],
    ["an api that is not a Hono app", { api: {} }],
    ["an unknown key", { api: new Hono(), jobs: [] }],
  ])("rejects a trial part with %s", async (_, part) => {
    await expect(loadTrialParts([{ name: "a", trial: async () => part as never }], trialCtx)).rejects.toThrow(/slice "a" trial part/);
  });

  it("rejects a trial that is not a function", () => {
    expect(() => defineSlice({ name: "a", trial: "nope" } as unknown as Slice)).toThrow(/must be a function/);
  });
});
