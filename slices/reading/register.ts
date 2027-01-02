import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "reading",
  nav: { label: "Reading", path: "/reading", place: "practice", blurb: "Short texts built from what you already know.", ja: { label: "読む", blurb: "知っている文法で書かれた短い物語や文章。" }, glyph: "読", session: ["/reading/texts/:id", "/reading/passages/:id", "/reading/practice/:id"] },
  server: () => import("./server/index.ts"),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
