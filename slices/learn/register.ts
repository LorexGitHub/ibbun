import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "learn",
  nav: { label: "Learn", path: "/learn", place: "study", rank: 2, blurb: "Meet new grammar points, then read them in a story.", ja: { label: "習う", blurb: "新しい文法項目を習い、物語の中で読みます。" }, glyph: "新", session: ["/learn/batch"] },
  server: async (ctx) => (await import("./server/learn-server.ts")).createServerPart(ctx),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
