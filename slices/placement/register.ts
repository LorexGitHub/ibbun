import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "placement",
  nav: { label: "Placement", path: "/placement", place: "study", rank: 3, blurb: "Mark what you already know at a JLPT level, so it skips the queue.", glyph: "測", look: "karuta" },
  server: async (ctx) => (await import("./server/index.ts")).createServerPart(ctx),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
