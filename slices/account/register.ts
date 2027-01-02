import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "account",
  nav: { label: "Settings", path: "/settings", place: "account", blurb: "Appearance, email, password, Active Levels, furigana and where you are logged in.", ja: { label: "設定", blurb: "見た目、言語、メール、パスワード、学習するレベル、ふりがな、ログイン中の端末。" }, glyph: "設" },
  server: async (ctx) => (await import("./server/index.ts")).createServerPart(ctx),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
