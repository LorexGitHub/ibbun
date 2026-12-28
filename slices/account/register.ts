import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "account",
  nav: { label: "Settings", path: "/settings", place: "account", blurb: "Appearance, email, password, Active Levels, furigana and where you are logged in.", glyph: "設", look: "karuta" },
  server: async (ctx) => (await import("./server/index.ts")).createServerPart(ctx),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
