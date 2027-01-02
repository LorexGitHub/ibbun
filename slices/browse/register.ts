import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "browse",
  nav: { label: "Cards", path: "/browse", place: "library", blurb: "Look up any Grammar Point.", ja: { label: "札箱", blurb: "どの文法項目でも調べられます。" }, glyph: "辞" },
  server: async (ctx) => (await import("./server/index.ts")).createServerPart(ctx),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
