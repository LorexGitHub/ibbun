import { ahead, gate } from "./sign-bodies.ts";
import "@ibbun/ui/styles.css";
import "./index.css";
import "./shell.css";
import { applyLanguage, applyTheme } from "@ibbun/ui";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App.tsx";
import { parseShowcase } from "./showcase-flag.ts";
import { buildShell, discoverSlices } from "./slices.ts";

const modules = import.meta.glob<{ default: import("@ibbun/slice").Slice }>("../../../slices/*/register.ts", {
  eager: true,
});

applyTheme();
applyLanguage();
const showcase = parseShowcase(import.meta.env.VITE_SHOWCASE);
const slices = discoverSlices(modules, showcase);
const shell = await buildShell(slices);
const trial = {
  open: async () => gate.open(await (await import("./trial/server.ts")).createTrialServer(slices)),
  leave: (path: string) => location.replace(path),
};
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App shell={shell} showcase={showcase} trial={trial} readAhead={ahead.start} />
  </BrowserRouter>,
);
