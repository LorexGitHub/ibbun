import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "placement",
  nav: { label: "Placement", path: "/placement", place: "study", rank: 3, blurb: "Mark what you already know at a JLPT level, so it skips the queue.", ja: { label: "既習チェック", blurb: "JLPTのレベルごとに、もう知っている項目に印を付けて飛ばします。" }, glyph: "測" },
  server: async (ctx) => (await import("./server/index.ts")).createServerPart(ctx),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
