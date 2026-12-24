import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "credits",
  server: () => import("./server/credits-server.ts"),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
