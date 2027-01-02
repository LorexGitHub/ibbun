import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "cram",
  nav: { label: "Cram", path: "/cram", place: "study", rank: 4, blurb: "Practise Grammar Points you pick. Your Mastery stays as it is.", ja: { label: "集中練習", blurb: "選んだ文法項目を練習します。習熟度は変わりません。" }, glyph: "詰", session: ["/cram/practice"] },
  server: async (ctx) => (await import("./server/index.ts")).createServerPart(ctx),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
