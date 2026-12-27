import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "browse",
  nav: { label: "Cards", path: "/browse", place: "library", blurb: "Look up any Grammar Point.", glyph: "辞", look: "karuta" },
  server: async (ctx) => (await import("./server/index.ts")).createServerPart(ctx),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
