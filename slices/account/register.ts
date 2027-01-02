import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "account",
  nav: { label: "Settings", path: "/settings", place: "account", blurb: "Appearance, Active Levels, furigana and how you study.", glyph: "設" },
  server: async (ctx) => (await import("./server/index.ts")).createServerPart(ctx),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
