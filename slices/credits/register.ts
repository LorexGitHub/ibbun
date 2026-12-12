import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "credits",
  server: () => import("./server/credits-server.ts"),
  web: () => import("./web/index.ts"),
});
