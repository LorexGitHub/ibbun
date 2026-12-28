import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "learn",
  nav: { label: "Learn", path: "/learn", place: "study", rank: 2, blurb: "Meet new grammar points, then read them in a story.", glyph: "新", session: ["/learn/batch"], look: "karuta" },
  server: async (ctx) => (await import("./server/learn-server.ts")).createServerPart(ctx),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
