import { defineSlice } from "@ibbun/slice";

export default defineSlice({
  name: "content-approval",
  nav: { label: "Approval", path: "/admin/content-approval", place: "supervisor", blurb: "Check drafts before Learners see them.", ja: { label: "承認", blurb: "学習者に見せる前の下書きを確認します。" } },
  server: () => import("./server/index.ts"),
  web: () => import("./web.tsx"),
});
