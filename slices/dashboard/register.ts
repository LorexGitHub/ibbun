import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "dashboard",
  nav: { label: "Today", path: "/", place: "home", blurb: "What's due, your streak and your way up.", ja: { label: "今日", blurb: "今日の復習、連続日数、これまでの歩み。" }, glyph: "今" },
  server: async (ctx) => (await import("./server/index.ts")).createServerPart(ctx),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
