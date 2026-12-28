import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "cram",
  nav: { label: "Cram", path: "/cram", place: "study", rank: 4, blurb: "Practise Grammar Points you pick. Your Mastery stays as it is.", glyph: "詰", session: ["/cram/practice"], look: "karuta" },
  server: async (ctx) => (await import("./server/index.ts")).createServerPart(ctx),
  trial: async (ctx) => (await import("./trial/index.ts")).createTrialPart(ctx),
  web: () => import("./web/index.ts"),
});
